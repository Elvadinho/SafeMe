<?php

namespace Modules\Children\Http\Requests;

use App\Support\Geo;
use Illuminate\Foundation\Http\FormRequest;

/** One GPS point sent by the device (ESP32, phone app, or the demo simulator). */
class StoreTrackerLocationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the device token is checked in the controller
    }

    public function rules(): array
    {
        return [
            'lat'         => Geo::latRules(),
            'lng'         => Geo::lngRules(),
            'battery'     => ['nullable', 'integer', 'between:0,100'],
            'sos'         => ['nullable', 'boolean'],
            // A device can send points it saved while offline. Not in the future, not older than 1 day.
            'recorded_at' => ['nullable', 'date', 'before_or_equal:now', 'after:-1 day'],
        ];
    }
}
