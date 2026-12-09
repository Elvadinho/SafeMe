<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// ── Nightly maintenance ────────────────────────────────
// Run the scheduler in production with a cron entry: * * * * * php artisan schedule:run
Illuminate\Support\Facades\Schedule::command('sanctum:prune-expired --hours=24')->daily();
Illuminate\Support\Facades\Schedule::call(fn () => app(Modules\Children\Services\TrackerService::class)->pruneOldLocations())
    ->dailyAt('03:00')->name('tracker:prune-locations');
