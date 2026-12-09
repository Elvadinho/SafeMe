<?php

namespace Modules\Children\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Children\Enums\ReportStatus;
use Modules\Children\Enums\SightingStatus;
use Modules\Children\Models\MissingReport;
use Modules\Children\Models\ReportComment;
use Modules\Children\Models\Sighting;
use Modules\Children\Services\DeviceService;

/** Admin home: the numbers that need attention, and the audit trail. */
class DashboardController extends Controller
{
    public function __construct(private DeviceService $devices) {}

    /** GET /admin/stats */
    public function stats(): JsonResponse
    {
        return response()->json([
            'alerts' => [
                'pending'     => MissingReport::where('status', ReportStatus::Pending)->count(),
                'active'      => MissingReport::where('status', ReportStatus::Approved)->count(),
                'found_month' => MissingReport::where('status', ReportStatus::Found)->where('resolved_at', '>', now()->subMonth())->count(),
            ],
            'tips_pending'     => Sighting::where('status', SightingStatus::Pending)->count(),
            'comments_flagged' => ReportComment::where('flags', '>', 0)->where('status', ReportComment::VISIBLE)->count(),
            'devices'          => $this->devices->stats(),
        ]);
    }

    /** GET /admin/audit-logs?action=device.  (super admin) */
    public function audit(Request $request): JsonResponse
    {
        $action = $request->query('action');

        return response()->json(
            AuditLog::with('user:id,name,email')
                ->when(is_string($action) && $action !== '', fn ($q) => $q->where('action', 'like', $action . '%'))
                ->latest('id')
                ->paginate(50)
        );
    }
}
