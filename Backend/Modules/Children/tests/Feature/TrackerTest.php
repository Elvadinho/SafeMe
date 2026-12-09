<?php

namespace Modules\Children\Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Modules\Children\Events\TrackerUpdated;

use Modules\Children\Models\Child;
use Modules\Children\Models\TrackerAlert;
use Modules\Children\Models\TrackerDevice;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * The IoT tracker: factory batch → parent claims → device sends points → geofence alerts.
 * Most tests here are SECURITY tests: a parent only ever reaches their own children and devices.
 */
class TrackerTest extends TestCase
{
    use RefreshDatabase;

    // School safe zone: 250 m around this point
    private const ZONE = ['name' => 'School', 'lat' => 3.8920, 'lng' => 11.5100, 'radius_m' => 250];
    private const INSIDE = ['lat' => 3.8921, 'lng' => 11.5101];   // ~15 m from the centre
    private const OUTSIDE = ['lat' => 3.8920, 'lng' => 11.5200];  // ~1.1 km east

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => 'super_admin'])->save();

        return $user;
    }

    /** @return list<array{serial: string, device_secret: string, claim_code: string}> */
    private function factoryBatch(int $count = 1): array
    {
        $rows = $this->actingAs($this->superAdmin())
            ->postJson('/api/v1/admin/devices/batch', ['count' => $count])
            ->assertCreated()
            ->json('devices');
        $this->app['auth']->forgetGuards();

        return $rows;
    }

    private function child(User $parent, string $name = 'Amina Ngo'): string
    {
        $id = $this->actingAs($parent)->postJson('/api/v1/my/children', ['name' => $name, 'birth_date' => '2016-05-01'])
            ->assertCreated()->json('child.public_id');
        $this->app['auth']->forgetGuards();

        return $id;
    }

    /** @return array{0: User, 1: string, 2: array} parent, tracker public_id, factory row */
    private function claimedTracker(bool $withZone = true): array
    {
        [$row] = $this->factoryBatch();
        $parent = User::factory()->create();
        $childId = $this->child($parent);

        $publicId = $this->actingAs($parent)->postJson('/api/v1/my/trackers/claim', [
            'serial' => $row['serial'], 'claim_code' => strtolower($row['claim_code']), 'child_id' => $childId,
        ])->assertCreated()->assertJsonMissingPath('tracker.token_hash')->assertJsonMissingPath('tracker.claim_code_hash')
            ->json('tracker.public_id');

        if ($withZone) {
            $this->postJson("/api/v1/my/trackers/{$publicId}/zones", self::ZONE)->assertCreated();
        }
        $this->app['auth']->forgetGuards();

        return [$parent, $publicId, $row];
    }

    private function sendPoint(array $row, array $point, array $extra = [])
    {
        return $this->withHeaders(['X-Device-Serial' => $row['serial'], 'X-Device-Token' => $row['device_secret']])
            ->postJson('/api/v1/tracker/locations', [...$point, ...$extra]);
    }

    // ── Factory & claiming ─────────────────────────────

    #[Test]
    public function only_hashes_of_the_secret_and_claim_code_are_stored(): void
    {
        [$row] = $this->factoryBatch();
        $device = TrackerDevice::sole();

        $this->assertMatchesRegularExpression('/^SM-[A-Z2-9]{4}-[A-Z2-9]{4}$/', $row['serial']);
        $this->assertSame(hash('sha256', $row['device_secret']), $device->token_hash);
        $this->assertSame(hash('sha256', $row['claim_code']), $device->claim_code_hash);
        $this->assertNull($device->user_id);
    }

    #[Test]
    public function only_a_super_admin_can_generate_devices(): void
    {
        $this->actingAs(User::factory()->create())->postJson('/api/v1/admin/devices/batch', ['count' => 1])->assertForbidden();
    }

    #[Test]
    public function an_unclaimed_device_cannot_send_points(): void
    {
        [$row] = $this->factoryBatch();

        $this->sendPoint($row, self::INSIDE)->assertForbidden();
        $this->assertDatabaseCount('tracker_locations', 0);
    }

    #[Test]
    public function a_wrong_secret_or_unknown_serial_is_refused(): void
    {
        [, , $row] = $this->claimedTracker();

        $this->sendPoint([...$row, 'device_secret' => 'wrong'], self::INSIDE)->assertUnauthorized();
        $this->sendPoint([...$row, 'serial' => 'SM-AAAA-AAAA'], self::INSIDE)->assertUnauthorized();
        $this->postJson('/api/v1/tracker/locations', self::INSIDE)->assertUnauthorized();
    }

    #[Test]
    public function a_device_already_claimed_cannot_be_taken_by_another_parent(): void
    {
        [, , $row] = $this->claimedTracker();
        $thief = User::factory()->create();
        $childId = $this->child($thief, 'Other Child');

        $this->actingAs($thief)->postJson('/api/v1/my/trackers/claim', [
            'serial' => $row['serial'], 'claim_code' => $row['claim_code'], 'child_id' => $childId,
        ])->assertStatus(409);
    }

    #[Test]
    public function too_many_wrong_claim_codes_block_the_device_for_an_hour(): void
    {
        [$row] = $this->factoryBatch();
        $parent = User::factory()->create();
        $childId = $this->child($parent);
        $limiterKey = 'claim-device:' . hash('sha256', $row['serial']);
        foreach (range(1, config('safeme.tracker.claim_max_failures')) as $i) {
            RateLimiter::hit($limiterKey, 3600); // wrong codes sent from many accounts
        }

        // Even the RIGHT code is refused while blocked...
        $this->actingAs($parent)->postJson('/api/v1/my/trackers/claim', ['serial' => $row['serial'], 'claim_code' => $row['claim_code'], 'child_id' => $childId])
            ->assertStatus(429);

        // ...and it unlocks by itself: no permanent denial of service.
        $this->travel(61)->minutes();
        $this->postJson('/api/v1/my/trackers/claim', ['serial' => $row['serial'], 'claim_code' => $row['claim_code'], 'child_id' => $childId])
            ->assertCreated();
    }

    #[Test]
    public function a_wrong_claim_code_is_counted_and_audited(): void
    {
        [$row] = $this->factoryBatch();
        $parent = User::factory()->create();
        $childId = $this->child($parent);

        $this->actingAs($parent)->postJson('/api/v1/my/trackers/claim', ['serial' => $row['serial'], 'claim_code' => 'WRONG234', 'child_id' => $childId])
            ->assertUnprocessable();

        $this->assertSame(1, TrackerDevice::sole()->claim_failures);
        $this->assertDatabaseHas('audit_logs', ['action' => 'device.claim_failed']);
    }

    #[Test]
    public function the_same_position_every_5_seconds_is_not_stored_again_but_keeps_the_device_online(): void
    {
        [, , $row] = $this->claimedTracker();

        $this->sendPoint($row, self::INSIDE)->assertCreated();
        $this->travel(5)->seconds();
        $this->sendPoint($row, self::INSIDE, ['battery' => 55])->assertCreated();
        $this->assertDatabaseCount('tracker_locations', 1);
        $this->assertSame(55, TrackerDevice::sole()->battery);

        $this->travel(61)->seconds(); // keepalive: one row a minute even without moving
        $this->sendPoint($row, self::INSIDE)->assertCreated();
        $this->assertDatabaseCount('tracker_locations', 2);

        $this->sendPoint($row, self::OUTSIDE)->assertJsonPath('alerts', 1); // moving is always stored
        $this->assertDatabaseCount('tracker_locations', 3);
    }

    #[Test]
    public function a_child_cannot_have_two_active_alerts_even_at_the_same_moment(): void
    {
        $parent = User::factory()->create();
        $childId = $this->child($parent);
        $child = Child::sole();
        $make = fn () => (new \Modules\Children\Models\MissingReport([
            'child_name' => 'Amina', 'child_age' => 10, 'child_photo_path' => 'x.jpg', 'last_seen_at' => now(),
            'last_seen_lat' => 3.86, 'last_seen_lng' => 11.51, 'reporter_name' => 'M', 'reporter_phone' => '+237690000000', 'relationship' => 'parent',
        ]))->forceFill(['child_id' => $child->id, 'user_id' => $parent->id])->save();

        $make();
        $this->expectException(\Illuminate\Database\UniqueConstraintViolationException::class);
        $make(); // the database itself refuses the second one
    }

    #[Test]
    public function a_parent_cannot_claim_a_device_for_the_child_of_another_parent(): void
    {
        [$row] = $this->factoryBatch();
        $otherChild = $this->child(User::factory()->create());

        $this->actingAs(User::factory()->create())->postJson('/api/v1/my/trackers/claim', [
            'serial' => $row['serial'], 'claim_code' => $row['claim_code'], 'child_id' => $otherChild,
        ])->assertNotFound();
    }

    // ── Geofencing ─────────────────────────────────────

    #[Test]
    public function a_point_outside_cameroon_is_refused(): void
    {
        [, , $row] = $this->claimedTracker();

        $this->sendPoint($row, ['lat' => 48.85, 'lng' => 2.35])->assertUnprocessable();
    }

    #[Test]
    public function leaving_the_zone_warns_the_parent_once_and_coming_back_too(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();

        $this->sendPoint($row, self::INSIDE)->assertCreated()->assertJsonPath('alerts', 0);
        $this->sendPoint($row, self::OUTSIDE)->assertJsonPath('alerts', 1);
        $this->sendPoint($row, self::OUTSIDE)->assertJsonPath('alerts', 0); // still outside: no new alert

        $this->actingAs($parent)->getJson("/api/v1/my/trackers/{$publicId}")
            ->assertOk()
            ->assertJsonPath('status', 'outside')
            ->assertJsonPath('is_online', true)
            ->assertJsonCount(2, 'trail') // the 2nd OUTSIDE point at the same place is de-duplicated
            ->assertJsonPath('alerts.0.type', 'left_zone')
            ->assertJsonPath('alerts.0.zone_name', 'School')
            ->assertJsonPath('unread_alerts', 1)
            ->assertJsonPath('tracker.child.name', 'Amina Ngo');

        $this->sendPoint($row, self::INSIDE)->assertJsonPath('alerts', 1);
        $this->assertSame('back_in_zone', TrackerAlert::latest('id')->first()->type->value);
    }

    #[Test]
    public function sos_creates_an_alert_and_the_signal_is_lost_after_a_while(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();

        $this->sendPoint($row, self::INSIDE, ['sos' => true, 'battery' => 40])->assertJsonPath('alerts', 1);

        $this->travel(config('safeme.tracker.offline_after_seconds') + 5)->seconds();

        $this->actingAs($parent)->getJson("/api/v1/my/trackers/{$publicId}")
            ->assertJsonPath('status', 'sos')
            ->assertJsonPath('is_online', false)
            ->assertJsonPath('tracker.battery', 40);
    }

    #[Test]
    public function a_late_sos_sent_after_reconnecting_still_alerts(): void
    {
        [, , $row] = $this->claimedTracker();
        $this->sendPoint($row, self::INSIDE)->assertCreated();

        $this->sendPoint($row, self::INSIDE, ['sos' => true, 'recorded_at' => now()->subMinutes(10)->toIso8601String()])
            ->assertJsonPath('alerts', 1);
    }

    #[Test]
    public function the_parent_can_mark_alerts_as_read(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();
        $this->sendPoint($row, self::OUTSIDE);

        $this->actingAs($parent)->postJson("/api/v1/my/trackers/{$publicId}/alerts/read")->assertOk();

        $this->getJson("/api/v1/my/trackers/{$publicId}")->assertJsonPath('unread_alerts', 0);
    }

    // ── Isolation between parents ──────────────────────

    #[Test]
    public function another_parent_cannot_see_or_change_anything(): void
    {
        [$owner, $publicId] = $this->claimedTracker();
        $zoneId = TrackerDevice::sole()->zones()->value('id');
        $childId = Child::sole()->public_id;

        $this->getJson("/api/v1/my/trackers/{$publicId}")->assertUnauthorized();

        $other = User::factory()->create();
        $this->actingAs($other);
        $this->getJson("/api/v1/my/trackers/{$publicId}")->assertNotFound();
        $this->deleteJson("/api/v1/my/trackers/{$publicId}")->assertNotFound();
        $this->postJson("/api/v1/my/trackers/{$publicId}/rotate-token")->assertNotFound();
        $this->postJson("/api/v1/my/trackers/{$publicId}/zones", self::ZONE)->assertNotFound();
        $this->deleteJson("/api/v1/my/trackers/{$publicId}/zones/{$zoneId}")->assertNotFound();
        $this->getJson("/api/v1/my/children/{$childId}")->assertNotFound();
        $this->getJson("/api/v1/my/children/{$childId}/photo")->assertNotFound();
        $this->getJson('/api/v1/my/trackers')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/my/children')->assertOk()->assertJsonCount(0, 'data');

        $this->assertDatabaseHas('safe_zones', ['id' => $zoneId]);
        $this->assertTrue(TrackerDevice::sole()->isOwnedBy($owner));
    }

    #[Test]
    public function a_zone_of_another_device_cannot_be_edited_through_my_device(): void
    {
        $this->claimedTracker();
        $foreignZone = TrackerDevice::sole()->zones()->value('id');
        [$me, $mine] = $this->claimedTracker(withZone: false);

        $this->actingAs($me)->putJson("/api/v1/my/trackers/{$mine}/zones/{$foreignZone}", self::ZONE)->assertNotFound();
    }

    #[Test]
    public function unpairing_wipes_the_history_and_frees_the_device(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();
        $this->sendPoint($row, self::OUTSIDE);

        $this->actingAs($parent)->deleteJson("/api/v1/my/trackers/{$publicId}")->assertOk();
        $this->app['auth']->forgetGuards();

        $this->assertDatabaseCount('tracker_locations', 0);
        $this->assertDatabaseCount('tracker_alerts', 0);
        $this->assertDatabaseCount('safe_zones', 0);
        $this->sendPoint($row, self::INSIDE)->assertForbidden(); // no owner any more
    }

    #[Test]
    public function rotating_the_secret_kills_the_old_one(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();

        $new = $this->actingAs($parent)->postJson("/api/v1/my/trackers/{$publicId}/rotate-token")->assertOk()->json('device_secret');
        $this->app['auth']->forgetGuards();

        $this->sendPoint($row, self::INSIDE)->assertUnauthorized();
        $this->sendPoint([...$row, 'device_secret' => $new], self::INSIDE)->assertCreated();
    }

    #[Test]
    public function a_locked_device_is_refused_and_the_admin_view_is_audited(): void
    {
        [, $publicId, $row] = $this->claimedTracker();
        $admin = $this->superAdmin();

        $this->actingAs($admin)->postJson("/api/v1/admin/devices/{$publicId}/lock")->assertOk();
        $this->getJson("/api/v1/admin/devices/{$publicId}")->assertOk();
        $this->app['auth']->forgetGuards();

        $this->sendPoint($row, self::INSIDE)->assertForbidden();
        $this->assertDatabaseHas('audit_logs', ['action' => 'tracker.viewed_by_admin', 'subject_id' => $publicId]);
    }

    // ── Ported from the sime23 prototype: GPS quality, history, real time ──

    #[Test]
    public function gps_quality_data_is_stored_and_turned_into_plain_words(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();

        $this->sendPoint($row, self::INSIDE, ['speed_kmh' => 4.2, 'heading' => 359.6, 'altitude_m' => 760, 'satellites' => 9, 'hdop' => 1.1])->assertCreated();
        $this->sendPoint($row, self::INSIDE, ['satellites' => 99])->assertUnprocessable(); // impossible value

        $this->actingAs($parent)->getJson("/api/v1/my/trackers/{$publicId}")
            ->assertJsonPath('trail.0.speed_kmh', 4.2)
            ->assertJsonPath('trail.0.heading', 0) // 359.6 rounds to 360 = north (0)
            ->assertJsonPath('trail.0.fix_quality', 'excellent');
    }

    #[Test]
    public function the_history_is_only_for_the_owner_and_admin_reads_are_audited(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();
        $this->sendPoint($row, self::INSIDE);
        $this->sendPoint($row, self::OUTSIDE);

        $this->actingAs($parent)->getJson("/api/v1/my/trackers/{$publicId}/history")->assertOk()->assertJsonPath('total', 2);
        $this->getJson("/api/v1/my/trackers/{$publicId}/history?from=2026-01-01&to=2026-06-01")->assertUnprocessable(); // > 31 days

        $this->actingAs(User::factory()->create())->getJson("/api/v1/my/trackers/{$publicId}/history")->assertNotFound();

        $this->actingAs($this->superAdmin())->getJson("/api/v1/admin/devices/{$publicId}/history")->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'tracker.history_viewed_by_admin', 'subject_id' => $publicId]);
    }

    #[Test]
    public function only_the_owner_may_join_the_real_time_channel(): void
    {
        config([
            'broadcasting.default' => 'reverb',
            'broadcasting.connections.reverb.key' => 'test-key',
            'broadcasting.connections.reverb.secret' => 'test-secret',
            'broadcasting.connections.reverb.app_id' => '1',
        ]);
        // The channel rules were registered on the "null" test broadcaster: register them on Reverb
        \Illuminate\Support\Facades\Broadcast::purge();
        require base_path('routes/channels.php');
        [$parent, $publicId] = $this->claimedTracker();
        $auth = fn () => $this->postJson('/api/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "private-tracker.{$publicId}"]);

        $this->actingAs($parent);
        $auth()->assertOk();
        $this->actingAs(User::factory()->create());
        $auth()->assertForbidden();
        $this->app['auth']->forgetGuards();
        $auth()->assertUnauthorized();
    }

    #[Test]
    public function each_point_pushes_a_signal_without_any_position(): void
    {
        Event::fake([TrackerUpdated::class]);
        [, $publicId, $row] = $this->claimedTracker();

        $this->sendPoint($row, self::OUTSIDE)->assertCreated();

        Event::assertDispatched(TrackerUpdated::class, function (TrackerUpdated $event) use ($publicId) {
            $payload = $event->broadcastWith();

            return $event->trackerId === $publicId
                && $event->broadcastOn()[0]->name === "private-tracker.{$publicId}"
                && ! array_key_exists('lat', $payload) && ! array_key_exists('lng', $payload);
        });
    }

    #[Test]
    public function the_device_camera_photo_is_private_to_the_owner(): void
    {
        [$parent, $publicId, $row] = $this->claimedTracker();
        $image = imagecreatetruecolor(64, 48);
        ob_start();
        imagejpeg($image);
        $jpeg = (string) ob_get_clean();

        $this->call('POST', '/api/v1/tracker/photos', [], [], [], [
            'HTTP_ACCEPT'          => 'application/json',
            'CONTENT_TYPE'         => 'image/jpeg',
            'HTTP_X_DEVICE_SERIAL' => $row['serial'],
            'HTTP_X_DEVICE_TOKEN'  => $row['device_secret'],
        ], $jpeg)->assertCreated();

        $photoId = $this->actingAs($parent)->getJson("/api/v1/my/trackers/{$publicId}")->json('photos.0.id');
        $this->get("/api/v1/my/trackers/{$publicId}/photos/{$photoId}")->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->actingAs(User::factory()->create())->getJson("/api/v1/my/trackers/{$publicId}/photos/{$photoId}")->assertNotFound();
    }
}
