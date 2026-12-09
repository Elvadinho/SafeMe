<?php

namespace Modules\Children\Services;

use App\Models\User;
use App\Services\FileService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Modules\Children\Models\Child;
use Modules\Children\Models\TrackerDevice;

/** Child profiles of a parent account. Every query is scoped to the parent. */
class ChildService
{
    public function __construct(
        private FileService $files,
        private TrackerService $trackers,
    ) {}

    /** All children of this parent, each with its devices and live status. */
    public function listFor(User $parent): Collection
    {
        return Child::where('user_id', $parent->id)
            ->with('devices.zones')
            ->oldest()
            ->get()
            ->map(fn (Child $child) => [
                'child'   => $child,
                'devices' => $child->devices->map(fn (TrackerDevice $d) => [
                    'tracker'       => $d,
                    'status'        => $this->trackers->status($d),
                    'is_online'     => $d->isOnline(),
                    'unread_alerts' => $d->alerts()->whereNull('read_at')->count(),
                ])->values(),
                'active_alert' => $child->reports()->whereIn('status', ['pending', 'approved'])->latest()->first(),
            ]);
    }

    /** One of MY children, or 404 (never 403: we do not confirm it exists). */
    public function findOwn(User $parent, string $publicId): Child
    {
        return Child::where('public_id', $publicId)->where('user_id', $parent->id)->firstOrFail();
    }

    public function create(User $parent, array $data): Child
    {
        $child = new Child($data);
        $child->user_id = $parent->id;
        $this->savePhoto($child, $data['photo'] ?? null);
        $child->save();

        return $child;
    }

    public function update(Child $child, array $data): Child
    {
        $child->fill($data);
        $this->savePhoto($child, $data['photo'] ?? null);
        $child->save();

        // Devices show the child name on the map.
        $child->devices()->update(['child_name' => $child->name]);

        return $child;
    }

    public function delete(Child $child): void
    {
        abort_if($child->devices()->exists(), 409, __('Unpair the devices of this child first.'));
        $child->delete(); // soft delete: alerts that point to it keep working
    }

    private function savePhoto(Child $child, ?UploadedFile $photo): void
    {
        if ($photo === null) {
            return;
        }
        $old = $child->photo_path;
        $child->photo_path = $this->files->storePhoto($photo, 'children/profiles');
        if ($old) {
            $this->files->delete([$old]);
        }
    }
}
