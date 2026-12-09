<?php

namespace Modules\Children\Http\Requests;

use App\Support\Text;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\File;

/** Create or update a child profile (photo optional on update). */
class StoreChildRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the controller only touches the children of the logged-in parent
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name')) {
            $this->merge(['name' => Text::clean($this->input('name'))]);
        }
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post') && ! $this->route('child');

        return [
            'name'        => [$creating ? 'required' : 'sometimes', 'string', 'min:2', 'max:120'],
            'birth_date'  => ['nullable', 'date', 'before_or_equal:today', 'after:' . now()->subYears(18)->toDateString()],
            'gender'      => ['nullable', Rule::in(['male', 'female'])],
            'description' => ['nullable', 'string', 'max:2000'],
            'photo'       => ['nullable', File::image()->types(['jpg', 'jpeg', 'png', 'webp'])->max(config('safeme.uploads.max_photo_kb'))],
        ];
    }
}
