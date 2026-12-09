<?php

namespace Modules\Children\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A PUBLIC comment under an alert. Useful info goes as a private tip (Sighting) instead. */
#[Fillable(['body'])]
#[Hidden(['missing_report_id', 'user_id', 'updated_at'])]
class ReportComment extends Model
{
    public const VISIBLE = 'visible';
    public const HIDDEN = 'hidden';

    protected function casts(): array
    {
        return [
            'missing_report_id' => 'integer',
            'user_id'           => 'integer',
            'flags'             => 'integer',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(MissingReport::class, 'missing_report_id');
    }
}
