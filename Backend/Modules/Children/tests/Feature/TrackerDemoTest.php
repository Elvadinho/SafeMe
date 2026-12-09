<?php

namespace Modules\Children\Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Sleep;
use Modules\Children\Models\TrackerAlert;
use Modules\Children\Models\TrackerDevice;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/** PRESENTATION DEMO ONLY (app/Demo, routes/demo.php). Delete this file with the demo. */
class TrackerDemoTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function the_demo_command_creates_the_expected_alerts(): void
    {
        Sleep::fake(); // no real waiting in tests
        $parent = User::factory()->create();

        $expected = [
            'safe'        => [],
            'leaves-zone' => ['left_zone'],
            'disappeared' => ['left_zone', 'sos'],
        ];

        foreach ($expected as $scenario => $alerts) {
            $this->artisan('safeme:tracker-demo', ['scenario' => $scenario, '--email' => $parent->email])->assertSuccessful();

            $this->assertSame($alerts, TrackerAlert::orderBy('id')->pluck('type')->map->value->all(), $scenario);
        }

        $this->assertSame(1, TrackerDevice::count()); // the same demo tracker is reused and reset
        $this->artisan('safeme:tracker-demo', ['scenario' => 'nope', '--email' => $parent->email])->assertFailed();
    }

    #[Test]
    public function the_demo_page_plays_a_scenario_step_by_step(): void
    {
        $parent = User::factory()->create();

        $trackerId = $this->actingAs($parent)->postJson('/api/v1/my/demo/leaves-zone/start')
            ->assertCreated()
            ->assertJsonPath('steps', 20)
            ->json('tracker_id');

        foreach (range(0, 19) as $i) {
            $this->postJson("/api/v1/my/trackers/{$trackerId}/demo/leaves-zone/steps/{$i}")->assertCreated();
        }

        $this->getJson("/api/v1/my/trackers/{$trackerId}")
            ->assertJsonPath('status', 'outside')
            ->assertJsonCount(20, 'trail')
            ->assertJsonPath('alerts.0.type', 'left_zone');

        // Past the last point, or an unknown scenario → 404
        $this->postJson("/api/v1/my/trackers/{$trackerId}/demo/leaves-zone/steps/20")->assertNotFound();
        $this->postJson('/api/v1/my/demo/nope/start')->assertNotFound();
    }

    #[Test]
    public function the_demo_cannot_send_fake_points_to_a_real_or_foreign_tracker(): void
    {
        $parent = User::factory()->create();
        // A REAL tracker, even with the same child name as the demo, never receives fake points.
        [$real] = app(\Modules\Children\Services\TrackerService::class)
            ->register($parent, ['child_name' => \Modules\Children\Demo\TrackerDemoService::CHILD_NAME]);
        $realTrackerId = $real->public_id;

        $this->actingAs($parent)->postJson("/api/v1/my/trackers/{$realTrackerId}/demo/safe/steps/0")->assertNotFound();

        // Someone else's demo tracker
        $demoTrackerId = $this->actingAs(User::factory()->create())->postJson('/api/v1/my/demo/safe/start')->json('tracker_id');
        $this->actingAs($parent)->postJson("/api/v1/my/trackers/{$demoTrackerId}/demo/safe/steps/0")->assertNotFound();
    }

    #[Test]
    public function the_demo_can_be_turned_off(): void
    {
        config(['safeme.tracker.demo_enabled' => false]);

        $this->actingAs(User::factory()->create())->postJson('/api/v1/my/demo/safe/start')->assertNotFound();
    }
}
