<?php

namespace Modules\Children\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\Children\Http\Requests\StoreChildRequest;
use Modules\Children\Services\ChildService;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** /api/v1/my/children: the child profiles of the logged-in parent. */
class ChildController extends Controller
{
    public function __construct(private ChildService $children) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->children->listFor($request->user())]);
    }

    public function store(StoreChildRequest $request): JsonResponse
    {
        return response()->json(['child' => $this->children->create($request->user(), $request->validated())], 201);
    }

    public function show(Request $request, string $child): JsonResponse
    {
        return response()->json(['child' => $this->children->findOwn($request->user(), $child)]);
    }

    /** POST with _method=PATCH from the browser (multipart forms cannot send PATCH files). */
    public function update(StoreChildRequest $request, string $child): JsonResponse
    {
        $model = $this->children->findOwn($request->user(), $child);

        return response()->json(['child' => $this->children->update($model, $request->validated())]);
    }

    public function destroy(Request $request, string $child): JsonResponse
    {
        $this->children->delete($this->children->findOwn($request->user(), $child));

        return response()->json(['message' => __('Child profile deleted.')]);
    }

    public function photo(Request $request, string $child): StreamedResponse
    {
        $model = $this->children->findOwn($request->user(), $child);
        abort_if($model->photo_path === null, 404);

        return Storage::disk(config('safeme.disk'))->response($model->photo_path, null, [
            'Cache-Control'          => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
