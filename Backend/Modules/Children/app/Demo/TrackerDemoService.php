<?php

namespace Modules\Children\Demo;

use App\Models\User;
use Modules\Children\Models\TrackerAlert;
use Modules\Children\Models\TrackerDevice;
use Modules\Children\Services\TrackerService;

/**
 * The 3 presentation scenarios (no GPS hardware needed).
 * Used by the "Demo" page of the app AND by `php artisan safeme:tracker-demo`.
 * Every point goes through TrackerService::record(), exactly like a real device.
 */
class TrackerDemoService
{
    public const SCENARIOS = ['safe', 'leaves-zone', 'disappeared'];

    public const CHILD_NAME = 'Junior Mballa';

    // The school safe zone: Bastos, Yaoundé.
    private const SCHOOL = ['name' => 'École publique de Bastos', 'lat' => 3.8920, 'lng' => 11.5100, 'radius_m' => 250];

    public function __construct(private TrackerService $trackers) {}

    /** One demo tracker per parent, reset before every scenario so each run starts clean. */
    public function prepare(User $parent): TrackerDevice
    {
        $device = TrackerDevice::where('user_id', $parent->id)->where('is_demo', true)->first();

        if ($device === null) {
            [$device] = $this->trackers->register($parent, ['child_name' => self::CHILD_NAME, 'zone' => self::SCHOOL], isDemo: true);
        } else {
            $device->zones()->delete();
            $device->zones()->create(self::SCHOOL);
            $this->trackers->resetHistory($device);
        }

        return $device->refresh();
    }

    public function isDemoTracker(TrackerDevice $device): bool
    {
        // A flag set only by prepare(): a real tracker can never receive fake points,
        // whatever name the parent gives it.
        return $device->is_demo;
    }

    /**
     * Send point number $index of the scenario.
     *
     * @return TrackerAlert[] the alerts this point created
     */
    public function playStep(TrackerDevice $device, string $scenario, int $index): array
    {
        $point = $this->route($scenario)[$index];

        return $this->trackers->record($device, $point['lat'], $point['lng'], $point['battery'], $point['sos']);
    }

    /** All the GPS points of a scenario. */
    public function route(string $scenario): array
    {
        return match ($scenario) {
            'safe'        => $this->safeRoute(),
            'leaves-zone' => $this->leavesZoneRoute(),
            'disappeared' => $this->disappearedRoute(),
        };
    }

    // ── The routes, in metres from the school centre (north, east) ──

    /** Plays around the school yard, always under 150 m from the centre. */
    private function safeRoute(): array
    {
        $points = [];
        for ($i = 0; $i < 20; $i++) {
            $angle = deg2rad($i * 25);
            $radius = 90 + 50 * sin($i);
            $points[] = [$radius * sin($angle), $radius * cos($angle)];
        }

        return $this->toGps($points);
    }

    /** A few points in the yard, then walks east (70 m per point) out of the 250 m zone. */
    private function leavesZoneRoute(): array
    {
        $points = [[20, 30], [40, 60], [10, 90], [-20, 70], [0, 100]];
        for ($i = 1; $i <= 15; $i++) {
            $points[] = [10 * $i, 100 + 70 * $i];
        }

        return $this->toGps($points);
    }

    /** Walks out of the school, then moves fast (a vehicle), presses SOS, then nothing more. */
    private function disappearedRoute(): array
    {
        $points = [[20, 30], [40, 60], [0, 100]];
        for ($i = 1; $i <= 4; $i++) {
            $points[] = [-15 * $i, 100 + 70 * $i];       // walking: out of the zone
        }
        for ($i = 1; $i <= 9; $i++) {
            $points[] = [-60 - 220 * $i, 380 + 260 * $i]; // in a vehicle, towards the south-east
        }

        $route = $this->toGps($points);
        $route[count($route) - 1]['sos'] = true; // the child presses the SOS button

        return $route;
    }

    /** @param  array<array{0: float, 1: float}>  $offsets  metres north / east of the school */
    private function toGps(array $offsets): array
    {
        $lat0 = self::SCHOOL['lat'];
        $lng0 = self::SCHOOL['lng'];

        return array_map(fn ($offset, $i) => [
            'lat'     => round($lat0 + $offset[0] / 111_320, 7),
            'lng'     => round($lng0 + $offset[1] / (111_320 * cos(deg2rad($lat0))), 7),
            'battery' => 86 - intdiv($i, 4),
            'sos'     => false,
        ], $offsets, array_keys($offsets));
    }
}
