<?php

namespace Modules\Children\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

/** One GPS point sent by the device. */
#[Fillable(['lat', 'lng', 'battery', 'is_sos', 'recorded_at', 'speed_kmh', 'heading', 'altitude_m', 'satellites', 'hdop'])]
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
            'speed_kmh'   => 'float',
            'heading'     => 'integer',
            'altitude_m'  => 'float',
            'satellites'  => 'integer',
            'hdop'        => 'float',
        ];
    }

    protected $appends = ['fix_quality'];

    /**
     * How much to trust this position, in words a parent understands.
     * HDOP = how well the satellites are spread in the sky (lower is better).
     */
    protected function fixQuality(): \Illuminate\Database\Eloquent\Casts\Attribute
    {
        return \Illuminate\Database\Eloquent\Casts\Attribute::get(fn () => self::quality($this->satellites, $this->hdop));
    }

    /** excellent | good | moderate | poor | null (unknown: older devices do not send it) */
    public static function quality(?int $satellites, ?float $hdop): ?string
    {
        if ($satellites === null && $hdop === null) {
            return null;
        }
        if ($satellites !== null && $satellites < 4) {
            return 'poor'; // fewer than 4 satellites: no reliable 3D position
        }

        return match (true) {
            $hdop === null => 'good',
            $hdop <= 2.0   => 'excellent',
            $hdop <= 5.0   => 'good',
            $hdop <= 10.0  => 'moderate',
            default        => 'poor',
        };
    }
}
