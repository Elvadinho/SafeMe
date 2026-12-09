<?php

namespace Modules\Children\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Children\Models\MissingReport;
use Modules\Children\Models\ReportComment;
use Modules\Children\Services\CommentService;

/** Public comments under an alert. Reading is public; writing needs an account. */
class CommentController extends Controller
{
    public function __construct(private CommentService $comments) {}

    /** GET /api/v1/alerts/{report}/comments?cursor=... */
    public function index(MissingReport $report): JsonResponse
    {
        return response()->json($this->comments->list($report));
    }

    /** POST /api/v1/alerts/{report}/comments {body} */
    public function store(Request $request, MissingReport $report): JsonResponse
    {
        $data = $request->validate(['body' => ['required', 'string', 'min:2', 'max:500']]);

        return response()->json(['comment' => $this->comments->create($report, $request->user(), $data['body'])], 201);
    }

    /** DELETE /api/v1/comments/{comment} (own comment) */
    public function destroy(Request $request, ReportComment $comment): JsonResponse
    {
        $this->comments->delete($comment, $request->user());

        return response()->json(['message' => __('Comment deleted.')]);
    }

    /** POST /api/v1/comments/{comment}/flag */
    public function flag(Request $request, ReportComment $comment): JsonResponse
    {
        $this->comments->flag($comment, $request->user());

        return response()->json(['message' => __('Thank you. A moderator will check this comment.')]);
    }
}
