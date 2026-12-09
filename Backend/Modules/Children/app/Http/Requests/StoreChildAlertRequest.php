<?php

namespace Modules\Children\Http\Requests;

use App\Support\Geo;
use App\Support\Phone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Children\Enums\Relationship;

/** A logged-in parent raises an alert from a child profile (name, photo, age come from the profile). */
class StoreChildAlertRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the service checks the child belongs to this parent
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'reporter_phone' => Phone::normalize($this->input('reporter_phone')) ?? $this->input('reporter_phone'),
        ]);
    }

    public function rules(): array
    {
        return [
            'last_seen_at'    => ['required', 'date', 'before_or_equal:now', 'after:' . now()->subDays(90)->toDateString()],
            'last_seen_lat'   => Geo::latRules(),
            'last_seen_lng'   => Geo::lngRules(),
            'last_seen_place' => ['nullable', 'string', 'max:160'],
            'description'     => ['nullable', 'string', 'max:2000'],
            'child_age'       => ['nullable', 'integer', 'between:0,17'], // only when the profile has no birth date
            'reporter_phone'  => ['required', 'string', 'regex:' . Phone::PATTERN], // the police call this number
            'relationship'    => ['required', Rule::enum(Relationship::class)],
            'declaration'     => ['accepted'],
        ];
    }
}
