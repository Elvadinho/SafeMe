<?php

namespace Modules\Children\Demo;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Children\Models\TrackerDevice;

/**
 * The "Demo" page of the app: the browser plays a scenario one GPS point at a time.
 *   1. POST /my/demo/{scenario}/start                         → reset the demo tracker
 *   2. POST /my/trackers/{tracker}/demo/{scenario}/steps/{i}  → every 2 s, point i
 * Turn it off in production with TRACKER_DEMO=false.
 */
class TrackerDemoController extends Controller
{
    public function __construct(private TrackerDemoService $demo) {}

    public function start(Request $request, string $scenario): JsonResponse
    {
        abort_unless(config('safeme.tracker.demo_enabled'), 404);

        $tracker = $this->demo->prepare($request->user());

        return response()->json([
            'tracker_id' => $tracker->public_id,
            'scenario'   => $scenario,
            'steps'      => count($this->demo->route($scenario)),
        ], 201);
    }

    public function step(Request $request, TrackerDevice $tracker, string $scenario, int $index): JsonResponse
    {
        abort_unless(config('safeme.tracker.demo_enabled'), 404);

        // Only YOUR demo tracker: a real child's tracker can never receive fake points.
        abort_unless($tracker->isOwnedBy($request->user()) && $this->demo->isDemoTracker($tracker), 404);

        $steps = count($this->demo->route($scenario));
        abort_unless($index < $steps, 404);

        $alerts = $this->demo->playStep($tracker, $scenario, $index);

        return response()->json(['step' => $index + 1, 'steps' => $steps, 'alerts' => count($alerts)], 201);
    }
}
