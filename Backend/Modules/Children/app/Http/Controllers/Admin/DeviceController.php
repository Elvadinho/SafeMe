<?php

namespace Modules\Children\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Children\Models\TrackerDevice;
use Modules\Children\Services\DeviceService;
use Modules\Children\Services\TrackerService;

/** Admin: the device fleet (factory stock, claimed devices, locks). */
class DeviceController extends Controller
{
    public function __construct(
        private DeviceService $devices,
        private TrackerService $trackers,
        private AuditService $audit,
    ) {}

    /** GET /admin/devices?search=SM-7F&state=stock|claimed|locked */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:20'],
            'state'  => ['nullable', 'in:stock,claimed,locked'],
        ]);

        return response()->json([
            'devices' => $this->devices->adminList($data['search'] ?? null, $data['state'] ?? null),
            'stats'   => $this->devices->stats(),
        ]);
    }

    /** POST /admin/devices/batch {count}: super admin only. Secrets are returned ONCE. */
    public function batch(Request $request): JsonResponse
    {
        $data = $request->validate(['count' => ['required', 'integer', 'between:1,' . config('safeme.tracker.batch_max')]]);

        return response()->json([
            'devices' => $this->devices->generateBatch($request->user(), $data['count']),
            'message' => 'Save this file now: the device secrets and claim codes will never be shown again.',
        ], 201);
    }

    /** GET /admin/devices/{device}: live data of one device, for an investigation. AUDITED. */
    public function show(Request $request, TrackerDevice $device): JsonResponse
    {
        $this->audit->log($request->user(), 'tracker.viewed_by_admin', $device);

        return response()->json([
            ...$this->trackers->dashboard($device),
            'owner' => $device->user?->only(['name', 'email', 'phone']),
        ]);
    }

    /** GET /admin/devices/{device}/history: an investigation. AUDITED like the live view. */
    public function history(Request $request, TrackerDevice $device): JsonResponse
    {
        [$from, $to] = \Modules\Children\Http\Controllers\TrackerController::period($request);
        $this->audit->log($request->user(), 'tracker.history_viewed_by_admin', $device, [
            'from' => $from?->toIso8601String(), 'to' => $to?->toIso8601String(),
        ]);

        return response()->json($this->trackers->history($device, $from, $to));
    }

    public function lock(Request $request, TrackerDevice $device): JsonResponse
    {
        return response()->json(['tracker' => $this->devices->setLocked($device, true, $request->user())]);
    }

    public function unlock(Request $request, TrackerDevice $device): JsonResponse
    {
        return response()->json(['tracker' => $this->devices->setLocked($device, false, $request->user())]);
    }

    public function resetClaim(Request $request, TrackerDevice $device): JsonResponse
    {
        return response()->json(['tracker' => $this->devices->resetClaimFailures($device, $request->user())]);
    }

    /** Force-unpair (stolen device, parent account closed...). */
    public function unpair(Request $request, TrackerDevice $device): JsonResponse
    {
        abort_if($device->user_id === null, 409, 'This device is not paired.');
        $this->devices->unpair($device, $request->user());

        return response()->json(['message' => 'Device unpaired.']);
    }
}
