<?php

namespace Modules\Children\Http\Requests;

use App\Support\Geo;
use Illuminate\Foundation\Http\FormRequest;

/** A circle where the child is expected to be (home, school). */
class StoreSafeZoneRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // ownership is checked by TrackerService::ensureOwner()
    }

    public function rules(): array
    {
        return [
            'name'     => ['required', 'string', 'max:80'],
            'lat'      => Geo::latRules(),
            'lng'      => Geo::lngRules(),
            'radius_m' => ['required', 'integer', 'between:50,5000'], // 50 m to 5 km
        ];
    }
}
