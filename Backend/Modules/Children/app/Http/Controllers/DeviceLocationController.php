<?php

namespace Modules\Children\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Modules\Children\Http\Requests\StoreTrackerLocationRequest;
use Modules\Children\Models\TrackerDevice;
use Modules\Children\Services\DeviceService;
use Modules\Children\Services\TrackerService;

/**
 * POST /api/v1/tracker/locations, called by the GPS device itself (no user account).
 * The device proves who it is with two headers:
 *   X-Device-Serial  its public serial (SM-7F3K-92QD)
 *   X-Device-Token   its secret, flashed at the factory (only the SHA-256 is in the database)
 * Unknown serial or wrong secret = 401. Not claimed by a parent yet, or locked = 403.
 */
class DeviceLocationController extends Controller
{
    public function __construct(
        private TrackerService $trackers,
        private DeviceService $devices,
    ) {}

    private function device(Request $request): TrackerDevice
    {
        $device = $this->devices->authenticate($request->header('X-Device-Serial'), $request->header('X-Device-Token'));
        abort_if($device === null, 401, 'Unknown device.');

        return $device;
    }

    public function store(StoreTrackerLocationRequest $request): JsonResponse
    {
        $device = $this->device($request);

        $alerts = $this->trackers->record(
            $device,
            (float) $request->validated('lat'),
            (float) $request->validated('lng'),
            $request->validated('battery'),
            $request->boolean('sos'),
            $request->filled('recorded_at') ? Carbon::parse($request->validated('recorded_at')) : null,
            $request->safe()->only(['speed_kmh', 'heading', 'altitude_m', 'satellites', 'hdop']),
        );

        // Short answer: a small device on a slow 2G network does not need more.
        return response()->json(['ok' => true, 'alerts' => count($alerts)], 201);
    }

    /**
     * POST /api/v1/tracker/photos: the raw JPEG is the request body (Content-Type: image/jpeg).
     * Raw body instead of multipart: much simpler for the ESP32. Add ?sos=1 for an SOS photo.
     */
    public function storePhoto(Request $request): JsonResponse
    {
        $device = $this->device($request);

        $jpeg = $request->getContent();
        abort_if(strlen($jpeg) === 0 || strlen($jpeg) > config("safeme.tracker.photo_max_kb") * 1024, 422, "Empty or too large photo.");
        $info = @getimagesizefromstring($jpeg);
        abort_if($info === false || $info[2] !== IMAGETYPE_JPEG, 422, "The body must be a JPEG image.");
        abort_if($info[0] > 2048 || $info[1] > 2048, 422, "Photo too large."); // decompression bomb guard

        $photo = $this->trackers->storePhoto($device, $jpeg, $request->boolean("sos"));

        return response()->json(["ok" => true, "id" => $photo->id], 201);
    }
}
