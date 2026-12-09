<?php

namespace Modules\Children\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

/** One GPS point sent by the device. */
#[Fillable(['lat', 'lng', 'battery', 'is_sos', 'recorded_at'])]
#[Hidden(['id', 'tracker_device_id', 'created_at', 'updated_at'])]
class TrackerLocation extends Model
{
    protected function casts(): array
    {
        return [
            'lat'         => 'float',
            'lng'         => 'float',
            'battery'     => 'integer',
            'is_sos'      => 'boolean',
            'recorded_at' => 'datetime',
        ];
    }
}
