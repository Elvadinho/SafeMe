<?php

namespace Modules\Children\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\Children\Http\Requests\StoreChildAlertRequest;
use Modules\Children\Models\MissingReport;
use Modules\Children\Models\Sighting;
use Modules\Children\Services\ChildService;
use Modules\Children\Services\MissingReportService;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * /api/v1/my/alerts: the alerts of the logged-in parent.
 * Only the parent who created an alert sees its private tips or closes it (404 for anyone else).
 */
class MyAlertController extends Controller
{
    public function __construct(
        private MissingReportService $reports,
        private ChildService $children,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->reports->listFor($request->user())]);
    }

    /** POST /api/v1/my/children/{child}/alerts */
    public function store(StoreChildAlertRequest $request, string $child): JsonResponse
    {
        $model = $this->children->findOwn($request->user(), $child);
        $report = $this->reports->submitForChild($request->user(), $model, $request->validated());

        return response()->json([
            'report'  => $report,
            'message' => __('Alert received. An officer will check it before it is published.'),
        ], 201);
    }

    /** GET /api/v1/my/alerts/{report}: the case + every tip (even unconfirmed). */
    public function show(Request $request, MissingReport $report): JsonResponse
    {
        $this->reports->ensureOwner($report, $request->user());

        return response()->json($this->reports->reporterView($report));
    }

    /** POST /api/v1/my/alerts/{report}/found: the child is safe, the alert leaves the feed. */
    public function found(Request $request, MissingReport $report): JsonResponse
    {
        $this->reports->ensureOwner($report, $request->user());

        return response()->json(['report' => $this->reports->markFound($report)->makeHidden(['reporter_name', 'reporter_phone'])]);
    }

    /** POST /api/v1/my/alerts/{report}/close: cancel the alert. */
    public function close(Request $request, MissingReport $report): JsonResponse
    {
        $this->reports->ensureOwner($report, $request->user());

        return response()->json(['report' => $this->reports->close($report)->makeHidden(['reporter_name', 'reporter_phone'])]);
    }

    /** GET /api/v1/my/alerts/{report}/tips/{sighting}/photo */
    public function tipPhoto(Request $request, MissingReport $report, Sighting $sighting): StreamedResponse
    {
        $this->reports->ensureOwner($report, $request->user());
        abort_unless((int) $sighting->missing_report_id === $report->id && $sighting->photo_path, 404);

        return Storage::disk(config('safeme.disk'))->response($sighting->photo_path, null, [
            'Cache-Control'          => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
