<?php

namespace Modules\Children\Services;

use App\Models\User;
use App\Support\Text;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Modules\Children\Enums\ReportStatus;
use Modules\Children\Models\MissingReport;
use Modules\Children\Models\ReportComment;

/**
 * PUBLIC comments under an alert (support, sharing). Logged-in users only.
 * Real information (where the child was seen) must go as a PRIVATE tip instead:
 * a kidnapper can read public comments too.
 */
class CommentService
{
    /** Hidden automatically after this many abuse reports, until an admin decides. */
    public const AUTO_HIDE_FLAGS = 3;

    public function list(MissingReport $report): CursorPaginator
    {
        $this->ensureCommentable($report, allowFound: true);

        return $report->comments()
            ->where('status', ReportComment::VISIBLE)
            ->with('author:id,name')
            ->orderByDesc('id')
            ->cursorPaginate(20)
            ->through(fn (ReportComment $c) => $this->present($c));
    }

    public function create(MissingReport $report, User $user, string $body): array
    {
        $this->ensureCommentable($report);

        $comment = new ReportComment(['body' => Text::clean($body)]);
        $comment->forceFill(['missing_report_id' => $report->id, 'user_id' => $user->id])->save();

        return $this->present($comment->load('author:id,name'));
    }

    /** The author deletes their own comment; moderators can delete any. */
    public function delete(ReportComment $comment, User $user): void
    {
        abort_unless($comment->user_id === (int) $user->id || $user->canModerate(), 404);
        $comment->delete();
    }

    /** Report abuse: one flag per user; enough flags hide the comment until review. */
    public function flag(ReportComment $comment, User $user): void
    {
        DB::transaction(function () use ($comment, $user) {
            $inserted = DB::table('comment_flags')->insertOrIgnore([
                'report_comment_id' => $comment->id, 'user_id' => $user->id, 'created_at' => now(),
            ]);
            if ($inserted === 0) {
                return; // already flagged by this user
            }
            $comment->increment('flags');
            if ($comment->flags >= self::AUTO_HIDE_FLAGS) {
                $comment->forceFill(['status' => ReportComment::HIDDEN])->save();
            }
        });
    }

    // ── Admin ──────────────────────────────────────────

    public function moderationQueue(string $filter): LengthAwarePaginator
    {
        return ReportComment::query()
            ->with(['author:id,name,email', 'report:id,public_id,child_name'])
            ->when($filter === 'hidden', fn ($q) => $q->where('status', ReportComment::HIDDEN))
            ->when($filter !== 'hidden', fn ($q) => $q->where('flags', '>', 0)->where('status', ReportComment::VISIBLE))
            ->orderByDesc('flags')->orderByDesc('id')
            ->paginate(25)
            ->through(fn (ReportComment $c) => [
                ...$this->present($c),
                'status'       => $c->status,
                'flags'        => $c->flags,
                'alert'        => ['public_id' => $c->report?->public_id, 'child_name' => $c->report?->child_name],
                'author_email' => $c->author?->email,
            ]);
    }

    public function setHidden(ReportComment $comment, bool $hidden): ReportComment
    {
        $comment->forceFill([
            'status' => $hidden ? ReportComment::HIDDEN : ReportComment::VISIBLE,
            'flags'  => $hidden ? $comment->flags : 0,
        ])->save();

        return $comment;
    }

    private function ensureCommentable(MissingReport $report, bool $allowFound = false): void
    {
        $ok = $report->status === ReportStatus::Approved
            || ($allowFound && $report->status === ReportStatus::Found);
        abort_unless($ok, 404);
    }

    /** Only the first name of the author is public (privacy). */
    private function present(ReportComment $c): array
    {
        $viewer = auth('sanctum')->id();

        return [
            'id'         => $c->id,
            'body'       => $c->body,
            'author'     => strtok((string) $c->author?->name, ' ') ?: '?',
            'created_at' => $c->created_at?->toIso8601String(),
            'is_mine'    => $viewer !== null && (int) $viewer === $c->user_id,
        ];
    }
}
