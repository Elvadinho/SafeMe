<?php

namespace Modules\Children\Services;

use App\Models\User;
use App\Services\FileService;
use App\Support\Geo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Children\Enums\TrackerAlertType;
use Modules\Children\Events\TrackerUpdated;
use Modules\Children\Models\SafeZone;
use Modules\Children\Models\TrackerAlert;
use Modules\Children\Models\TrackerDevice;
use Modules\Children\Models\TrackerLocation;
use Modules\Children\Models\TrackerPhoto;

/**
 * The IoT tracker: the device sends GPS points, we check the safe zones (geofencing)
 * and warn the parent when the child leaves them or presses SOS.
 * Who owns which device (claim, unpair, secrets) is in DeviceService.
 */
class TrackerService
{
    public function __construct(private FileService $files) {}

    // ── Parent side ────────────────────────────────────

    /**
     * Creates a device directly owned by a parent. Only used by the presentation demo:
     * real devices come from a factory batch and are claimed (DeviceService).
     *
     * @return array{0: TrackerDevice, 1: string} the device + its secret in clear (shown ONCE)
     */
    public function register(User $parent, array $data, bool $isDemo = false): array
    {
        $token = Str::random(40);

        $device = DB::transaction(function () use ($parent, $data, $token, $isDemo) {
            $device = new TrackerDevice(['child_name' => $data['child_name']]);
            $device->forceFill([
                'user_id'    => $parent->id,
                'token_hash' => DeviceService::hash($token),
                'claimed_at' => now(),
                'is_demo'    => $isDemo,
            ])->save();

            if (isset($data['zone'])) {
                $device->zones()->create($data['zone']);
            }

            return $device;
        });

        return [$device->load('zones'), $token];
    }

    public function listFor(User $parent): Collection
    {
        return TrackerDevice::where('user_id', $parent->id)->with(['zones', 'child'])->latest()->get()
            ->map(fn (TrackerDevice $device) => [
                'tracker'       => $device,
                'status'        => $this->status($device),
                'is_online'     => $device->isOnline(),
                'unread_alerts' => $device->alerts()->whereNull('read_at')->count(),
            ]);
    }

    /** 404 (not 403) for someone else's tracker: we do not even confirm it exists. */
    public function ensureOwner(TrackerDevice $device, User $user): void
    {
        abort_unless($device->isOwnedBy($user), 404);
    }

    public function addZone(TrackerDevice $device, array $data): SafeZone
    {
        abort_if(
            $device->zones()->count() >= config('safeme.tracker.zones_per_device'),
            422,
            __('Too many safe zones for this device.'),
        );

        return $device->zones()->create($data);
    }

    public function updateZone(SafeZone $zone, array $data): SafeZone
    {
        $zone->update($data);

        return $zone;
    }

    public function deleteZone(SafeZone $zone): void
    {
        $zone->delete();
    }

    /** Everything the live map needs, in one call (polled every few seconds). */
    public function dashboard(TrackerDevice $device): array
    {
        $trail = $device->locations()
            ->latest('recorded_at')->latest('id')
            ->limit(config('safeme.tracker.trail_points'))
            ->get()
            ->reverse()   // oldest first, so the line is drawn in the right order
            ->values();

        return [
            'tracker'               => $device->loadMissing('child'),
            'status'                => $this->status($device),
            'is_online'             => $device->isOnline(),
            'offline_after_seconds' => config('safeme.tracker.offline_after_seconds'),
            'zones'                 => $device->zones,
            'trail'                 => $trail,
            'alerts'                => $device->alerts()->latest()->latest('id')->limit(20)->get(),
            'unread_alerts'         => $device->alerts()->whereNull('read_at')->count(),
            'photos'                => $device->photos()->latest()->latest('id')->limit(6)->get(),
        ];
    }

    /**
     * Where the child was between two dates (default: the last 24 hours), newest first,
     * 50 per page. Only the history still kept (tracker.history_days) can be returned.
     */
    public function history(TrackerDevice $device, ?Carbon $from, ?Carbon $to): \Illuminate\Contracts\Pagination\LengthAwarePaginator
    {
        $to ??= now();
        $from ??= $to->copy()->subDay();

        return $device->locations()
            ->whereBetween('recorded_at', [$from, $to])
            ->latest('recorded_at')->latest('id')
            ->paginate(50);
    }

    public function markAlertsRead(TrackerDevice $device): void
    {
        $device->alerts()->whereNull('read_at')->update(['read_at' => now()]);
    }

    /** Remove the whole history: points, alerts, photos (files too). Used by unpair and the demo. */
    public function resetHistory(TrackerDevice $device): void
    {
        $device->locations()->delete();
        $device->alerts()->delete();
        $this->deletePhotos($device->photos()->get());
        $device->forceFill(['last_lat' => null, 'last_lng' => null, 'last_seen_at' => null, 'battery' => null, 'is_inside' => null])->save();
    }

    /** Nightly: GPS history older than tracker.history_days is deleted (privacy + DB size). */
    public function pruneOldLocations(): int
    {
        return TrackerLocation::where('recorded_at', '<', now()->subDays(config('safeme.tracker.history_days')))->delete();
    }

    // ── Device side ────────────────────────────────────

    /**
     * Saves a JPEG sent by the device camera. It is RE-ENCODED (not stored as received):
     * that drops any metadata and any non-image bytes hidden in the file.
     * Only the latest photos are kept.
     */
    public function storePhoto(TrackerDevice $device, string $jpeg, bool $sos): TrackerPhoto
    {
        $path = $this->files->storeJpegBytes($jpeg, 'trackers/' . $device->public_id);

        $photo = $device->photos()->create([
            'path'   => $path,
            'lat'    => $device->last_lat,
            'lng'    => $device->last_lng,
            'is_sos' => $sos,
        ]);

        $this->deletePhotos(
            $device->photos()->latest()->latest('id')->skip(config('safeme.tracker.photos_kept'))->take(1000)->get()
        );

        return $photo;
    }

    /**
     * Save one GPS point and create the alerts it causes.
     *
     * @return TrackerAlert[] the new alerts
     */
    public function record(TrackerDevice $device, float $lat, float $lng, ?int $battery, bool $sos, ?Carbon $recordedAt = null, array $gps = []): array
    {
        $recordedAt ??= now();
        $gps = array_intersect_key($gps, array_flip(['speed_kmh', 'heading', 'altitude_m', 'satellites', 'hdop']));
        if (isset($gps['heading'])) {
            $gps['heading'] = ((int) round($gps['heading'])) % 360;
        }

        $alerts = DB::transaction(function () use ($device, $lat, $lng, $battery, $sos, $recordedAt, $gps) {
            // Lock the row: two points arriving at the same time cannot both create "left zone".
            $device = TrackerDevice::whereKey($device->id)->lockForUpdate()->first();

            // SCALE: a child sitting in class sends the same position every 5 s. We keep the device
            // "alive" (last_seen_at, battery) but store a new history row only when it moved, or
            // once a minute. Thousands of devices x 17 000 points a day would otherwise flood the DB.
            if ($this->isDuplicate($device, $lat, $lng, $sos, $recordedAt)) {
                $device->forceFill(['last_seen_at' => $recordedAt, 'battery' => $battery ?? $device->battery])->save();

                return [];
            }

            $device->locations()->create([
                'lat' => $lat, 'lng' => $lng, 'battery' => $battery, 'is_sos' => $sos, 'recorded_at' => $recordedAt, ...$gps,
            ]);

            $zones = $device->zones;
            $zone = $zones->first(fn (SafeZone $zone) => $zone->contains($lat, $lng));
            $alerts = [];

            // SOS ALWAYS alerts, even when it arrives late (pressed offline, sent after reconnecting).
            if ($sos) {
                $alerts[] = $this->alert($device, TrackerAlertType::Sos, $lat, $lng, $zone?->name);
            }

            // An old point arriving late (bad network) goes in the history but does not change the state.
            if ($device->last_seen_at && $recordedAt->lt($device->last_seen_at)) {
                return $alerts;
            }

            $wasInside = $device->is_inside;
            $isInside = $zones->isEmpty() ? null : $zone !== null;

            // Alert only on the CHANGE (inside → outside), not on every point outside.
            if ($isInside === false && $wasInside !== false) {
                $alerts[] = $this->alert($device, TrackerAlertType::LeftZone, $lat, $lng, $this->nearestZone($zones, $lat, $lng)?->name);
            }
            if ($isInside === true && $wasInside === false) {
                $alerts[] = $this->alert($device, TrackerAlertType::BackInZone, $lat, $lng, $zone->name);
            }

            $device->forceFill([
                'last_lat'     => $lat,
                'last_lng'     => $lng,
                'last_seen_at' => $recordedAt,
                'battery'      => $battery ?? $device->battery,
                'is_inside'    => $isInside,
            ])->save();

            return $alerts;
        });

        // REAL TIME: tell the owner live map "this tracker changed" (no position in the message:
        // the page re-reads it through the authenticated API). After the commit, never before.
        // A broadcast failure (Reverb down) must never lose the GPS point: polling still works.
        try {
            broadcast(new TrackerUpdated($device->public_id, $alerts !== []));
        } catch (\Throwable $e) {
            Log::warning('Tracker broadcast failed', ['error' => $e->getMessage()]);
        }

        return $alerts;
    }

    // ── Helpers ────────────────────────────────────────

    /** safe | outside | sos | unknown (no position yet). "Online" is a separate flag. */
    public function status(TrackerDevice $device): string
    {
        $last = $device->locations()->latest('recorded_at')->latest('id')->first();

        return match (true) {
            $last === null               => 'unknown',
            $last->is_sos                => 'sos',
            $device->is_inside === false => 'outside',
            default                      => 'safe', // inside a zone, or no zone defined
        };
    }

    /** Same place (< min_move_m) and the last stored point is recent (< keepalive_seconds)? */
    private function isDuplicate(TrackerDevice $device, float $lat, float $lng, bool $sos, Carbon $recordedAt): bool
    {
        if ($sos || $device->last_lat === null || $device->last_seen_at === null || $recordedAt->lt($device->last_seen_at)) {
            return false;
        }

        $movedM = Geo::distanceKm($device->last_lat, $device->last_lng, $lat, $lng) * 1000;
        if ($movedM >= config('safeme.tracker.min_move_m')) {
            return false;
        }

        $lastStored = $device->locations()->latest('recorded_at')->value('recorded_at');

        return $lastStored !== null
            && Carbon::parse($lastStored)->diffInSeconds($recordedAt) < config('safeme.tracker.keepalive_seconds');
    }

    private function deletePhotos(Collection $photos): void
    {
        $disk = Storage::disk(config('safeme.disk'));
        foreach ($photos as $photo) {
            $disk->delete($photo->path);
            $photo->delete();
        }
    }

    private function alert(TrackerDevice $device, TrackerAlertType $type, float $lat, float $lng, ?string $zoneName): TrackerAlert
    {
        $alert = $device->alerts()->create(['type' => $type, 'zone_name' => $zoneName, 'lat' => $lat, 'lng' => $lng]);

        // Phase 2: send an SMS / WhatsApp here. For now the live map polls the API
        // and shows a notification + sound.
        Log::info('Tracker alert', ['tracker' => $device->public_id, 'type' => $type->value]);

        return $alert;
    }

    private function nearestZone(Collection $zones, float $lat, float $lng): ?SafeZone
    {
        return $zones->sortBy(fn (SafeZone $zone) => Geo::distanceKm($zone->lat, $zone->lng, $lat, $lng))->first();
    }
}
