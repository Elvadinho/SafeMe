<?php

namespace Modules\Children\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** A child profile in a parent's account. Children do not log in. */
#[Fillable(['name', 'birth_date', 'gender', 'description'])]
#[Hidden(['id', 'user_id', 'photo_path', 'deleted_at'])]
class Child extends Model
{
    use HasUuids, SoftDeletes;

    protected $table = 'children';

    protected $appends = ['age', 'has_photo'];

    protected function casts(): array
    {
        return [
            'user_id'    => 'integer',
            'birth_date' => 'date:Y-m-d',
        ];
    }

    public function uniqueIds(): array
    {
        return ['public_id'];
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function devices(): HasMany
    {
        return $this->hasMany(TrackerDevice::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(MissingReport::class);
    }

    protected function age(): Attribute
    {
        return Attribute::get(fn () => $this->birth_date?->age);
    }

    protected function hasPhoto(): Attribute
    {
        return Attribute::get(fn () => $this->photo_path !== null);
    }
}
