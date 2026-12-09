<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/** The super admin suspends an abusive account: logged out everywhere, login refused. */
class SuspendUserTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function a_suspended_user_loses_access_and_cannot_log_in(): void
    {
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'super_admin'])->save();
        $user = User::factory()->create(['email' => 'abuse@safeme.test', 'password' => 'Secret1234']);
        $user->createToken('phone');

        $this->actingAs($admin)->patchJson("/api/v1/admin/users/{$user->id}/suspend", ['suspended' => true])->assertOk();

        $this->assertSame(0, $user->tokens()->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.suspended']);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/login', ['email' => 'abuse@safeme.test', 'password' => 'Secret1234'])->assertForbidden();
    }

    #[Test]
    public function only_the_super_admin_can_suspend_and_never_themself(): void
    {
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'super_admin'])->save();
        $police = User::factory()->create();
        $police->forceFill(['role' => 'admin'])->save();
        $user = User::factory()->create();

        $this->actingAs($police)->patchJson("/api/v1/admin/users/{$user->id}/suspend", ['suspended' => true])->assertForbidden();
        $this->actingAs($admin)->patchJson("/api/v1/admin/users/{$admin->id}/suspend", ['suspended' => true])->assertForbidden();
    }
}
