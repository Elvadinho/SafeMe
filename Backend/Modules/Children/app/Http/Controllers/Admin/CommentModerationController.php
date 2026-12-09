<?php

namespace Modules\Children\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Children\Models\ReportComment;
use Modules\Children\Services\CommentService;

/** Admin: flagged / hidden public comments. */
class CommentModerationController extends Controller
{
    public function __construct(
        private CommentService $comments,
        private AuditService $audit,
    ) {}

    /** GET /admin/comments?filter=flagged|hidden */
    public function index(Request $request): JsonResponse
    {
        return response()->json($this->comments->moderationQueue((string) $request->query('filter', 'flagged')));
    }

    public function hide(Request $request, ReportComment $comment): JsonResponse
    {
        $this->audit->log($request->user(), 'comment.hidden', $comment);

        return response()->json(['comment' => $this->comments->setHidden($comment, true)]);
    }

    public function restore(Request $request, ReportComment $comment): JsonResponse
    {
        $this->audit->log($request->user(), 'comment.restored', $comment);

        return response()->json(['comment' => $this->comments->setHidden($comment, false)]);
    }
}
