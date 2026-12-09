<?php

namespace Modules\Children\Demo;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Sleep;

/**
 * Same 3 scenarios as the "Demo" page of the app, from a terminal:
 *
 *   php artisan safeme:tracker-demo safe          → the child stays at school
 *   php artisan safeme:tracker-demo leaves-zone   → the child walks out, the parent is warned
 *   php artisan safeme:tracker-demo disappeared   → taken away in a vehicle, SOS, then signal lost
 */
class TrackerDemoCommand extends Command
{
    protected $signature = 'safeme:tracker-demo
        {scenario : safe | leaves-zone | disappeared}
        {--email= : the parent account (default: the super admin from .env)}
        {--interval=2 : seconds between two GPS points}';

    protected $description = 'Simulate the child GPS tracker for the demo';

    public function handle(TrackerDemoService $demo): int
    {
        $scenario = $this->argument('scenario');
        if (! in_array($scenario, TrackerDemoService::SCENARIOS, true)) {
            $this->error('Unknown scenario. Use: ' . implode(', ', TrackerDemoService::SCENARIOS) . '.');

            return self::FAILURE;
        }

        $email = $this->option('email') ?: config('safeme.super_admin.email');
        $parent = $email ? User::where('email', $email)->first() : null;
        if ($parent === null) {
            $this->error('Parent account not found. Use --email= with an existing account (or run the super admin seeder).');

            return self::FAILURE;
        }

        $device = $demo->prepare($parent);
        $route = $demo->route($scenario);
        $interval = max(0, (int) $this->option('interval'));

        $this->info("Scenario \"$scenario\": " . count($route) . " GPS points, one every {$interval}s.");
        $this->line("Open the tracker page logged in as {$parent->email} to watch it live.");
        $this->newLine();

        foreach ($route as $i => $point) {
            $alerts = $demo->playStep($device, $scenario, $i);

            $this->line(sprintf('  #%02d  %.6f, %.6f  battery %d%%%s', $i + 1, $point['lat'], $point['lng'], $point['battery'], $point['sos'] ? '  SOS!' : ''));
            foreach ($alerts as $alert) {
                $this->warn("        ALERT for the parent: {$alert->type->value}" . ($alert->zone_name ? " ({$alert->zone_name})" : ''));
            }

            if ($i < count($route) - 1) {
                Sleep::for($interval)->seconds();
            }
        }

        $this->newLine();
        $this->info($scenario === 'disappeared'
            ? 'The device stopped sending (battery removed?). The map will show "signal lost" soon.'
            : 'Scenario finished.');

        return self::SUCCESS;
    }
}
