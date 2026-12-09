<?php

namespace Modules\Children\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Modules\Children\Enums\TrackerAlertType;

/** A warning for the parent: left the safe zone, came back, SOS. */
#[Fillable(['type', 'zone_name', 'lat', 'lng'])]
#[Hidden(['tracker_device_id', 'updated_at'])]
class TrackerAlert extends Model
{
    protected function casts(): array
    {
        return [
            'type'    => TrackerAlertType::class,
            'lat'     => 'float',
            'lng'     => 'float',
            'read_at' => 'datetime',
        ];
    }
}
