<?php

namespace Modules\Children\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

/** One picture from the tracker's camera. The file itself is on the private disk. */
#[Fillable(['path', 'lat', 'lng', 'is_sos'])]
#[Hidden(['tracker_device_id', 'path', 'updated_at'])]
class TrackerPhoto extends Model
{
    protected function casts(): array
    {
        return [
            'tracker_device_id' => 'integer',
            'lat'    => 'float',
            'lng'    => 'float',
            'is_sos' => 'boolean',
        ];
    }
}
