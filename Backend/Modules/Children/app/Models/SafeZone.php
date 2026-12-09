<?php

namespace Modules\Children\Models;

use App\Support\Geo;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

/** A circle on the map where the child is expected to be (home, school). */
#[Fillable(['name', 'lat', 'lng', 'radius_m'])]
#[Hidden(['tracker_device_id'])]
class SafeZone extends Model
{
    protected function casts(): array
    {
        return [
            'lat'      => 'float',
            'lng'      => 'float',
            'radius_m' => 'integer',
        ];
    }

    public function contains(float $lat, float $lng): bool
    {
        return Geo::distanceKm($this->lat, $this->lng, $lat, $lng) * 1000 <= $this->radius_m;
    }
}
