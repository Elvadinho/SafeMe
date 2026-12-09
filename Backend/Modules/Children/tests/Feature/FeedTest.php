<?php

namespace Modules\Children\Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/** Parent alert from a child profile → admin approval → public feed → comments / private tips → found. */
class FeedTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('safeme.disk'));
    }

    private function admin(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => 'admin'])->save();

        return $user;
    }

    /** @return array{0: User, 1: string} parent, alert public_id (pending) */
    private function parentAlert(): array
    {
        $parent = User::factory()->create(['name' => 'Marie Ngo']);
        $this->actingAs($parent);

        $childId = $this->post('/api/v1/my/children', [
            'name' => 'Amina Ngo', 'birth_date' => '2016-05-01',
            'photo' => UploadedFile::fake()->image('amina.jpg', 400, 400),
        ], ['Accept' => 'application/json'])->assertCreated()->json('child.public_id');

        $reportId = $this->postJson("/api/v1/my/children/{$childId}/alerts", [
            'last_seen_at' => now()->subHour()->toIso8601String(),
            'last_seen_lat' => 3.8667, 'last_seen_lng' => 11.5167, 'last_seen_place' => 'Marché Mokolo',
            'reporter_phone' => '+237690000000', 'relationship' => 'parent', 'declaration' => true,
        ])->assertCreated()->assertJsonMissingPath('report.reporter_phone')->json('report.public_id');

        $this->app['auth']->forgetGuards();

        return [$parent, $reportId];
    }

    private function approve(string $reportId): void
    {
        $this->actingAs($this->admin())->postJson("/api/v1/admin/reports/{$reportId}/approve")->assertOk();
        $this->app['auth']->forgetGuards();
    }

    #[Test]
    public function a_pending_alert_is_not_in_the_feed_until_an_admin_approves_it(): void
    {
        [, $reportId] = $this->parentAlert();

        $this->getJson('/api/v1/feed')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/alerts/{$reportId}")->assertNotFound();

        $this->approve($reportId);

        $this->getJson('/api/v1/feed')->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.child_name', 'Amina Ngo')
            ->assertJsonPath('data.0.child_age', \Carbon\Carbon::parse('2016-05-01')->age)
            ->assertJsonMissingPath('data.0.reporter_phone')
            ->assertJsonMissingPath('data.0.user_id');
    }

    #[Test]
    public function only_one_active_alert_per_child(): void
    {
        [$parent] = $this->parentAlert();
        $childId = $parent->id ? \Modules\Children\Models\Child::sole()->public_id : null;

        $this->actingAs($parent)->postJson("/api/v1/my/children/{$childId}/alerts", [
            'last_seen_at' => now()->toIso8601String(), 'last_seen_lat' => 3.86, 'last_seen_lng' => 11.51,
            'reporter_phone' => '+237690000000', 'relationship' => 'parent', 'declaration' => true,
        ])->assertStatus(409);
    }

    #[Test]
    public function comments_need_an_account_and_hidden_ones_are_not_shown(): void
    {
        [, $reportId] = $this->parentAlert();
        $this->approve($reportId);

        $this->postJson("/api/v1/alerts/{$reportId}/comments", ['body' => 'Shared!'])->assertUnauthorized();

        $commentId = $this->actingAs(User::factory()->create(['name' => 'Paul Biya Junior']))
            ->postJson("/api/v1/alerts/{$reportId}/comments", ['body' => '<b>Shared</b> in my church group'])
            ->assertCreated()
            ->assertJsonPath('comment.author', 'Paul') // first name only
            ->json('comment.id');
        $this->app['auth']->forgetGuards();

        $this->getJson("/api/v1/alerts/{$reportId}/comments")->assertJsonCount(1, 'data');

        // 3 different users report abuse → hidden automatically
        foreach (range(1, 3) as $i) {
            $this->actingAs(User::factory()->create())->postJson("/api/v1/comments/{$commentId}/flag")->assertOk();
        }
        $this->app['auth']->forgetGuards();
        $this->getJson("/api/v1/alerts/{$reportId}/comments")->assertJsonCount(0, 'data');
    }

    #[Test]
    public function a_user_cannot_delete_the_comment_of_someone_else(): void
    {
        [, $reportId] = $this->parentAlert();
        $this->approve($reportId);
        $commentId = $this->actingAs(User::factory()->create())
            ->postJson("/api/v1/alerts/{$reportId}/comments", ['body' => 'Courage'])->json('comment.id');

        $this->actingAs(User::factory()->create())->deleteJson("/api/v1/comments/{$commentId}")->assertNotFound();
        $this->assertDatabaseCount('report_comments', 1);
    }

    #[Test]
    public function private_tips_are_seen_by_the_owner_only(): void
    {
        [$parent, $reportId] = $this->parentAlert();
        $this->approve($reportId);

        $this->postJson("/api/v1/alerts/{$reportId}/sightings", [
            'lat' => 3.87, 'lng' => 11.52, 'seen_at' => now()->subMinutes(5)->toIso8601String(),
            'note' => 'Seen near the bus station', 'witness_phone' => '+237670000000',
        ])->assertCreated();

        // Not public until confirmed
        $this->getJson("/api/v1/alerts/{$reportId}")->assertJsonCount(0, 'sightings');
        // The family sees it at once
        $this->actingAs($parent)->getJson("/api/v1/my/alerts/{$reportId}")->assertOk()->assertJsonCount(1, 'sightings');
        // Another parent: 404
        $this->actingAs(User::factory()->create())->getJson("/api/v1/my/alerts/{$reportId}")->assertNotFound();
    }

    #[Test]
    public function only_the_owner_can_mark_the_child_found_and_it_stays_24h_with_a_badge(): void
    {
        [$parent, $reportId] = $this->parentAlert();
        $this->approve($reportId);

        $this->actingAs(User::factory()->create())->postJson("/api/v1/my/alerts/{$reportId}/found")->assertNotFound();
        $this->actingAs($parent)->postJson("/api/v1/my/alerts/{$reportId}/found")->assertOk()->assertJsonPath('report.status', 'found');
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/feed')->assertJsonPath('data.0.status', 'found');
        $this->postJson("/api/v1/alerts/{$reportId}/sightings", [
            'lat' => 3.87, 'lng' => 11.52, 'seen_at' => now()->subMinutes(5)->toIso8601String(),
        ])->assertNotFound(); // no more tips once found

        $this->travel(25)->hours();
        $this->getJson('/api/v1/feed')->assertJsonCount(0, 'data');
    }
}
