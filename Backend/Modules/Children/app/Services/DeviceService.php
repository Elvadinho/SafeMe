<?php

namespace Modules\Children\Services;

use App\Models\User;
use App\Services\AuditService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Modules\Children\Models\Child;
use Modules\Children\Models\TrackerDevice;

/**
 * WHO owns WHICH device, for thousands of devices.
 *
 *  1. Factory: a super admin generates a batch. Each device gets
 *       - a serial      (printed on the case, public)             SM-7F3K-92QD
 *       - a secret      (flashed in the firmware, never shown again)
 *       - a claim code  (printed on a sticker / QR in the box)
 *     Only SHA-256 hashes of the secret and the claim code are stored.
 *  2. The parent "claims" the device with serial + claim code: it belongs to their account,
 *     linked to one of THEIR children. Nobody else can see it.
 *  3. The device sends points with serial + secret. Unclaimed or locked devices are refused.
 */
class DeviceService
{
    // No 0/O, 1/I/L: easy to read on a sticker and to type.
    private const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

    public function __construct(
        private TrackerService $trackers,
        private AuditService $audit,
    ) {}

    public static function hash(string $value): string
    {
        return hash('sha256', $value);
    }

    public static function normalize(string $value): string
    {
        return strtoupper(trim($value));
    }

    // ── Factory ────────────────────────────────────────

    /** @return list<array{serial: string, device_secret: string, claim_code: string, qr_payload: string}> shown ONCE */
    public function generateBatch(User $admin, int $count): array
    {
        $rows = [];

        DB::transaction(function () use ($count, &$rows) {
            for ($i = 0; $i < $count; $i++) {
                $serial = $this->uniqueSerial();
                $secret = Str::random(40);
                $claim = $this->code(8);

                $device = new TrackerDevice();
                $device->forceFill([
                    'serial'          => $serial,
                    'token_hash'      => self::hash($secret),
                    'claim_code_hash' => self::hash($claim),
                ])->save();

                // qr_payload: printed as a QR code on the sticker, the parent scans it in the app.
                $rows[] = ['serial' => $serial, 'device_secret' => $secret, 'claim_code' => $claim, 'qr_payload' => "SAFEME:{$serial}:{$claim}"];
            }
        });

        $this->audit->log($admin, 'devices.batch_generated', null, ['count' => $count]);

        return $rows;
    }

    // ── Device authentication ──────────────────────────

    /**
     * Finds the device for a request. null = refuse (unknown serial OR wrong secret: the
     * caller cannot tell which). 403 for real but unclaimed / locked devices.
     */
    public function authenticate(?string $serial, ?string $secret): ?TrackerDevice
    {
        if (! $serial || ! $secret) {
            return null;
        }

        $device = TrackerDevice::where('serial', self::normalize($serial))->first();

        // hash_equals: constant-time comparison (no timing attack on the secret).
        if ($device === null || ! hash_equals($device->token_hash, self::hash($secret))) {
            return null;
        }

        abort_if($device->user_id === null, 403, __('This device is not linked to a parent account yet.'));
        abort_if($device->locked_at !== null, 403, __('This device is locked. Contact SafeMe.'));

        return $device;
    }

    // ── Parent side ────────────────────────────────────

    /** The parent links a new device to one of their children. */
    public function claim(User $parent, string $serial, string $code, Child $child): TrackerDevice
    {
        abort_unless($child->user_id === (int) $parent->id, 404);

        // Wrong codes for ONE device: blocked for an hour after claim_max_failures, then it unlocks
        // by itself. A permanent lock would let anyone who reads a serial block a family device.
        $limiterKey = self::claimLimiterKey($serial);
        if (RateLimiter::tooManyAttempts($limiterKey, config('safeme.tracker.claim_max_failures'))) {
            abort(429, __('Too many wrong codes for this device. Try again in an hour.'));
        }

        $result = DB::transaction(function () use ($parent, $serial, $code, $child, $limiterKey) {
            $device = TrackerDevice::where('serial', self::normalize($serial))->lockForUpdate()->first();

            // Same answer for "unknown serial" and "wrong code": nothing to learn by guessing.
            if ($device === null || $device->claim_code_hash === null) {
                RateLimiter::hit($limiterKey, 3600);

                return 'invalid';
            }
            if (! hash_equals($device->claim_code_hash, self::hash(self::normalize($code)))) {
                RateLimiter::hit($limiterKey, 3600);
                $device->increment('claim_failures'); // shown to admins (suspicious activity)
                $this->audit->log($parent, 'device.claim_failed', $device);

                return 'invalid';
            }
            // Already someone else's device: refuse WITHOUT saying whose.
            if ($device->user_id !== null) {
                return 'taken';
            }

            $device->forceFill([
                'user_id'        => $parent->id,
                'child_id'       => $child->id,
                'child_name'     => $child->name,
                'claimed_at'     => now(),
                'claim_failures' => 0,
            ])->save();

            $this->audit->log($parent, 'device.claimed', $device);

            return $device->load('child');
        });

        if ($result instanceof TrackerDevice) {
            RateLimiter::clear($limiterKey);
        }

        return match ($result) {
            'invalid' => abort(422, __('Wrong serial number or claim code.')),
            'taken'   => abort(409, __('This device is already linked to an account.')),
            default   => $result,
        };
    }

    private static function claimLimiterKey(string $serial): string
    {
        return 'claim-device:' . hash('sha256', self::normalize($serial));
    }

    public function assignChild(TrackerDevice $device, Child $child): TrackerDevice
    {
        abort_unless($child->user_id === $device->user_id, 404);
        $device->forceFill(['child_id' => $child->id, 'child_name' => $child->name])->save();

        return $device->load('child');
    }

    /**
     * Unlink a device from its owner: history, alerts, photos and zones are deleted.
     * The sticker claim code works again (physical possession = right to claim).
     */
    public function unpair(TrackerDevice $device, User $actor): void
    {
        DB::transaction(function () use ($device) {
            $this->trackers->resetHistory($device);
            $device->zones()->delete();
            $device->forceFill(['user_id' => null, 'child_id' => null, 'child_name' => null, 'claimed_at' => null])->save();
        });

        $this->audit->log($actor, 'device.unpaired', $device);
    }

    /** New secret (the old one stops working at once). Use when a device was lost or its secret leaked. */
    public function rotateSecret(TrackerDevice $device, User $actor): string
    {
        $secret = Str::random(40);
        $device->forceFill(['token_hash' => self::hash($secret)])->save();
        $this->audit->log($actor, 'device.secret_rotated', $device);

        return $secret;
    }

    // ── Admin side ─────────────────────────────────────

    public function adminList(?string $search, ?string $state): LengthAwarePaginator
    {
        return TrackerDevice::query()
            ->with(['user:id,name,email,phone', 'child:id,public_id,name'])
            ->where('is_demo', false)
            ->when($search, fn ($q) => $q->where('serial', 'like', '%' . self::normalize($search) . '%'))
            ->when($state === 'stock', fn ($q) => $q->whereNull('user_id'))
            ->when($state === 'claimed', fn ($q) => $q->whereNotNull('user_id'))
            ->when($state === 'locked', fn ($q) => $q->whereNotNull('locked_at'))
            ->latest('id')
            ->paginate(25)
            ->through(fn (TrackerDevice $d) => [
                'tracker'   => $d->makeVisible(['claim_failures']),
                'owner'     => $d->user?->only(['name', 'email', 'phone']),
                'is_online' => $d->isOnline(),
            ]);
    }

    public function stats(): array
    {
        $real = fn () => TrackerDevice::where('is_demo', false);

        return [
            'total'   => $real()->count(),
            'stock'   => $real()->whereNull('user_id')->count(),
            'claimed' => $real()->whereNotNull('user_id')->count(),
            'online'  => $real()->where('last_seen_at', '>', now()->subSeconds(config('safeme.tracker.offline_after_seconds')))->count(),
            'locked'  => $real()->whereNotNull('locked_at')->count(),
        ];
    }

    public function setLocked(TrackerDevice $device, bool $locked, User $admin): TrackerDevice
    {
        $device->forceFill(['locked_at' => $locked ? now() : null])->save();
        $this->audit->log($admin, $locked ? 'device.locked' : 'device.unlocked', $device);

        return $device;
    }

    public function resetClaimFailures(TrackerDevice $device, User $admin): TrackerDevice
    {
        $device->forceFill(['claim_failures' => 0])->save();
        RateLimiter::clear(self::claimLimiterKey((string) $device->serial));
        $this->audit->log($admin, 'device.claim_unlocked', $device);

        return $device;
    }

    // ── Helpers ────────────────────────────────────────

    private function uniqueSerial(): string
    {
        do {
            $serial = 'SM-' . $this->code(4) . '-' . $this->code(4);
        } while (TrackerDevice::where('serial', $serial)->exists());

        return $serial;
    }

    private function code(int $length): string
    {
        $out = '';
        for ($i = 0; $i < $length; $i++) {
            $out .= self::ALPHABET[random_int(0, strlen(self::ALPHABET) - 1)]; // CSPRNG
        }

        return $out;
    }
}
