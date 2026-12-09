<?php

namespace Modules\Children\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Owner, child, secrets and state are NOT fillable: only TrackerService / DeviceService change them.
#[Fillable(['child_name'])]
#[Hidden(['id', 'user_id', 'child_id', 'token_hash', 'claim_code_hash', 'claim_failures'])]
class TrackerDevice extends Model
{
    use HasUuids;

    protected function casts(): array
    {
        return [
            'last_seen_at' => 'datetime',
            'last_lat'     => 'float',
            'last_lng'     => 'float',
            'battery'      => 'integer',
            'is_inside'    => 'boolean',
            'is_demo'      => 'boolean',
            'user_id'      => 'integer',
            'child_id'     => 'integer',
            'claimed_at'   => 'datetime',
            'locked_at'    => 'datetime',
        ];
    }

    /** HasUuids fills public_id (not the id column). */
    public function uniqueIds(): array
    {
        return ['public_id'];
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function child(): BelongsTo
    {
        return $this->belongsTo(Child::class);
    }

    public function isOwnedBy(?User $user): bool
    {
        return $user !== null && $this->user_id !== null && $this->user_id === (int) $user->id;
    }

    public function zones(): HasMany
    {
        return $this->hasMany(SafeZone::class);
    }

    public function locations(): HasMany
    {
        return $this->hasMany(TrackerLocation::class);
    }

    public function alerts(): HasMany
    {
        return $this->hasMany(TrackerAlert::class);
    }

    public function photos(): HasMany
    {
        return $this->hasMany(TrackerPhoto::class);
    }

    /** No GPS point for a while = battery dead, device removed or out of network. */
    public function isOnline(): bool
    {
        return $this->last_seen_at !== null
            && $this->last_seen_at->gt(now()->subSeconds(config('safeme.tracker.offline_after_seconds')));
    }
}
