<?php

use Illuminate\Support\Facades\Route;
use Modules\Children\Demo\TrackerDemoController;
use Modules\Children\Demo\TrackerDemoService;

// PRESENTATION DEMO ONLY (fake GPS points on the parent's own demo tracker).
// Loaded by RouteServiceProvider only when TRACKER_DEMO=true.
// To remove the demo for good: see "Remove the demo" in Backend/API.md.

Route::prefix('v1/my')
    ->middleware(['auth:sanctum', 'throttle:120,1'])
    ->whereIn('scenario', TrackerDemoService::SCENARIOS)
    ->name('my.demo.')
    ->group(function () {
        Route::post('demo/{scenario}/start', [TrackerDemoController::class, 'start'])->name('start');
        Route::post('trackers/{tracker}/demo/{scenario}/steps/{index}', [TrackerDemoController::class, 'step'])
            ->whereNumber('index')->name('step');
    });
