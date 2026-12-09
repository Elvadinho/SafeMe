<?php

namespace Modules\Children\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\Children\Http\Requests\StoreSafeZoneRequest;
use Modules\Children\Models\Child;
use Modules\Children\Models\SafeZone;
use Modules\Children\Models\TrackerDevice;
use Modules\Children\Models\TrackerPhoto;
use Modules\Children\Services\DeviceService;
use Modules\Children\Services\TrackerService;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The parent's side of the tracker: claim a device, see the live map, manage safe zones.
 * EVERY method starts with ensureOwner(): another parent's device answers 404 (as if it did not exist).
 */
class TrackerController extends Controller
{
    public function __construct(
        private TrackerService $trackers,
        private DeviceService $devices,
    ) {}

    /** GET /api/v1/my/trackers */
    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->trackers->listFor($request->user())]);
    }

    /** POST /api/v1/my/trackers/claim {serial, claim_code, child_id}: link a new device. */
    public function claim(Request $request): JsonResponse
    {
        $data = $request->validate([
            'serial'     => ['required', 'string', 'max:20'],
            'claim_code' => ['required', 'string', 'max:20'],
            'child_id'   => ['required', 'uuid'],
        ]);

        $child = $this->ownChild($request, $data['child_id']);
        $tracker = $this->devices->claim($request->user(), $data['serial'], $data['claim_code'], $child);

        return response()->json(['tracker' => $tracker], 201);
    }

    /** GET /api/v1/my/trackers/{tracker}: the live map data. */
    public function show(Request $request, TrackerDevice $tracker): JsonResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());

        return response()->json($this->trackers->dashboard($tracker));
    }

    /** PATCH /api/v1/my/trackers/{tracker} {child_id}: give the device to another of MY children. */
    public function update(Request $request, TrackerDevice $tracker): JsonResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());
        $data = $request->validate(['child_id' => ['required', 'uuid']]);

        return response()->json(['tracker' => $this->devices->assignChild($tracker, $this->ownChild($request, $data['child_id']))]);
    }

    /** DELETE /api/v1/my/trackers/{tracker}: unpair (history, photos and zones are deleted). */
    public function destroy(Request $request, TrackerDevice $tracker): JsonResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());
        abort_if($tracker->is_demo, 422, 'The demo tracker cannot be unpaired.');
        $this->devices->unpair($tracker, $request->user());

        return response()->json(['message' => __('Device unpaired. All its data was deleted.')]);
    }

    /** POST /api/v1/my/trackers/{tracker}/rotate-token: new device secret (shown ONCE). */
    public function rotateToken(Request $request, TrackerDevice $tracker): JsonResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());

        return response()->json([
            'device_secret' => $this->devices->rotateSecret($tracker, $request->user()),
            'message'       => __('Flash this new secret into the device now: it will never be shown again.'),
        ]);
    }

    /** POST /api/v1/my/trackers/{tracker}/zones */
    public function storeZone(StoreSafeZoneRequest $request, TrackerDevice $tracker): JsonResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());

        return response()->json(['zone' => $this->trackers->addZone($tracker, $request->validated())], 201);
    }

    /** PUT /api/v1/my/trackers/{tracker}/zones/{zone} */
    public function updateZone(StoreSafeZoneRequest $request, TrackerDevice $tracker, SafeZone $zone): JsonResponse
    {
        $this->ensureZone($request, $tracker, $zone);

        return response()->json(['zone' => $this->trackers->updateZone($zone, $request->validated())]);
    }

    /** DELETE /api/v1/my/trackers/{tracker}/zones/{zone} */
    public function destroyZone(Request $request, TrackerDevice $tracker, SafeZone $zone): JsonResponse
    {
        $this->ensureZone($request, $tracker, $zone);
        $this->trackers->deleteZone($zone);

        return response()->json(['message' => __('Safe zone deleted.')]);
    }

    /** GET /api/v1/my/trackers/{tracker}/history?from=...&to=...&page=... */
    public function history(Request $request, TrackerDevice $tracker): JsonResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());

        return response()->json($this->trackers->history($tracker, ...$this->period($request)));
    }

    /** from / to as dates, at most 31 days apart (a bigger range is a scraping attempt, not a parent). */
    public static function period(Request $request): array
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to'   => ['nullable', 'date', 'after_or_equal:from'],
        ]);
        $from = isset($data['from']) ? \Illuminate\Support\Carbon::parse($data['from']) : null;
        $to = isset($data['to']) ? \Illuminate\Support\Carbon::parse($data['to']) : null;
        abort_if($from && $to && $from->diffInDays($to) > 31, 422, __('Choose a period of 31 days or less.'));

        return [$from, $to];
    }

    /** POST /api/v1/my/trackers/{tracker}/alerts/read */
    public function readAlerts(Request $request, TrackerDevice $tracker): JsonResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());
        $this->trackers->markAlertsRead($tracker);

        return response()->json(['message' => 'Alerts marked as read.']);
    }

    /** GET /api/v1/my/trackers/{tracker}/photos/{photo}: one camera picture (private file). */
    public function photo(Request $request, TrackerDevice $tracker, TrackerPhoto $photo): StreamedResponse
    {
        $this->trackers->ensureOwner($tracker, $request->user());
        abort_unless($photo->tracker_device_id === $tracker->id, 404);

        return Storage::disk(config('safeme.disk'))->response($photo->path, null, [
            'Content-Type'           => 'image/jpeg',
            'Cache-Control'          => 'private, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    // ── Helpers ────────────────────────────────────────

    /** One of MY children, or 404. */
    private function ownChild(Request $request, string $publicId): Child
    {
        return Child::where('public_id', $publicId)->where('user_id', $request->user()->id)->firstOrFail();
    }

    private function ensureZone(Request $request, TrackerDevice $tracker, SafeZone $zone): void
    {
        $this->trackers->ensureOwner($tracker, $request->user());
        abort_unless((int) $zone->tracker_device_id === $tracker->id, 404);
    }
}
