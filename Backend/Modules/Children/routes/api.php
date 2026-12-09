<?php

use Illuminate\Support\Facades\Route;
use Modules\Children\Http\Controllers\Admin\CommentModerationController;
use Modules\Children\Http\Controllers\Admin\DashboardController;
use Modules\Children\Http\Controllers\Admin\DeviceController;
use Modules\Children\Http\Controllers\Admin\ReportModerationController;
use Modules\Children\Http\Controllers\ChildController;
use Modules\Children\Http\Controllers\CommentController;
use Modules\Children\Http\Controllers\MyAlertController;
use Modules\Children\Http\Controllers\Admin\SightingModerationController;
use Modules\Children\Http\Controllers\AlertController;
use Modules\Children\Http\Controllers\DeviceLocationController;
use Modules\Children\Http\Controllers\ReportController;
use Modules\Children\Http\Controllers\TrackerController;

// Every URL starts with /api/v1 ("api" comes from the module RouteServiceProvider).
// Route names start with "api." (e.g. api.alerts.photo).

Route::prefix('v1')->group(function () {

    // ── Reporter (parent / guardian), no account ───────
    Route::post('reports', [ReportController::class, 'store'])
        ->middleware('throttle:reports')->name('reports.store');
    Route::post('reports/{report}/follow', [ReportController::class, 'follow'])
        ->middleware('throttle:public-forms')->name('reports.follow');
    Route::post('reports/{report}/documents', [ReportController::class, 'addDocuments'])
        ->middleware('throttle:public-forms')->name('reports.documents.store');

    // ── Public alerts + feed ───────────────────────────
    Route::get('feed', [AlertController::class, 'feed'])->name('feed');
    Route::get('alerts', [AlertController::class, 'index'])->name('alerts.index');
    Route::get('alerts/{report}', [AlertController::class, 'show'])->name('alerts.show');
    Route::get('alerts/{report}/photo', [AlertController::class, 'photo'])->name('alerts.photo');
    Route::post('alerts/{report}/sightings', [AlertController::class, 'storeSighting'])
        ->middleware('throttle:public-forms')->name('alerts.sightings.store');
    Route::get('alerts/{report}/comments', [CommentController::class, 'index'])->name('alerts.comments.index');

    // ── Public comments (account needed to write) ─────
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('alerts/{report}/comments', [CommentController::class, 'store'])
            ->middleware('throttle:comments')->name('alerts.comments.store');
        Route::delete('comments/{comment}', [CommentController::class, 'destroy'])->name('comments.destroy');
        Route::post('comments/{comment}/flag', [CommentController::class, 'flag'])
            ->middleware('throttle:comments')->name('comments.flag');
    });

    // ── IoT tracker: the device sends its data (X-Device-Serial + X-Device-Token) ──
    Route::post('tracker/locations', [DeviceLocationController::class, 'store'])
        ->middleware('throttle:tracker')->name('tracker.locations.store');
    Route::post('tracker/photos', [DeviceLocationController::class, 'storePhoto'])
        ->middleware('throttle:tracker')->name('tracker.photos.store');

    // ── Parent space (logged in). Every route only reaches the data of THIS parent (404 otherwise). ──
    Route::middleware('auth:sanctum')->prefix('my')->name('my.')->group(function () {
        // Children
        Route::get('children', [ChildController::class, 'index'])->name('children.index');
        Route::post('children', [ChildController::class, 'store'])->name('children.store');
        Route::get('children/{child}', [ChildController::class, 'show'])->name('children.show');
        Route::post('children/{child}/update', [ChildController::class, 'update'])->name('children.update');
        Route::delete('children/{child}', [ChildController::class, 'destroy'])->name('children.destroy');
        Route::get('children/{child}/photo', [ChildController::class, 'photo'])->name('children.photo');
        Route::post('children/{child}/alerts', [MyAlertController::class, 'store'])
            ->middleware('throttle:reports')->name('children.alerts.store');

        // Alerts created by this parent
        Route::get('alerts', [MyAlertController::class, 'index'])->name('alerts.index');
        Route::get('alerts/{report}', [MyAlertController::class, 'show'])->name('alerts.show');
        Route::post('alerts/{report}/found', [MyAlertController::class, 'found'])->name('alerts.found');
        Route::post('alerts/{report}/close', [MyAlertController::class, 'close'])->name('alerts.close');
        Route::get('alerts/{report}/tips/{sighting}/photo', [MyAlertController::class, 'tipPhoto'])->name('alerts.tips.photo');

        // Trackers
        Route::get('trackers', [TrackerController::class, 'index'])->name('trackers.index');
        Route::post('trackers/claim', [TrackerController::class, 'claim'])->middleware('throttle:claims')->name('trackers.claim');
        Route::get('trackers/{tracker}', [TrackerController::class, 'show'])->name('trackers.show');
        Route::patch('trackers/{tracker}', [TrackerController::class, 'update'])->name('trackers.update');
        Route::delete('trackers/{tracker}', [TrackerController::class, 'destroy'])->name('trackers.destroy');
        Route::post('trackers/{tracker}/rotate-token', [TrackerController::class, 'rotateToken'])
            ->middleware('throttle:claims')->name('trackers.rotate');
        Route::post('trackers/{tracker}/zones', [TrackerController::class, 'storeZone'])->name('trackers.zones.store');
        Route::put('trackers/{tracker}/zones/{zone}', [TrackerController::class, 'updateZone'])->name('trackers.zones.update');
        Route::delete('trackers/{tracker}/zones/{zone}', [TrackerController::class, 'destroyZone'])->name('trackers.zones.destroy');
        Route::get('trackers/{tracker}/photos/{photo}', [TrackerController::class, 'photo'])->name('trackers.photos.show');
        Route::get('trackers/{tracker}/history', [TrackerController::class, 'history'])->name('trackers.history');
        Route::post('trackers/{tracker}/alerts/read', [TrackerController::class, 'readAlerts'])->name('trackers.alerts.read');
        // (the presentation demo has its own route file: routes/demo.php)
    });

    // ── Admins / police ────────────────────────────────
    Route::middleware(['auth:sanctum', 'role:admin,super_admin'])->prefix('admin')->name('admin.')->group(function () {
        Route::get('reports', [ReportModerationController::class, 'index'])->name('reports.index');
        Route::get('reports/{report}', [ReportModerationController::class, 'show'])->name('reports.show');
        Route::get('reports/{report}/documents/{document}', [ReportModerationController::class, 'document'])->name('reports.document');
        Route::post('reports/{report}/approve', [ReportModerationController::class, 'approve'])->name('reports.approve');
        Route::post('reports/{report}/reject', [ReportModerationController::class, 'reject'])->name('reports.reject');
        Route::post('reports/{report}/found', [ReportModerationController::class, 'found'])->name('reports.found');
        Route::post('reports/{report}/close', [ReportModerationController::class, 'close'])->name('reports.close');

        Route::post('sightings/{sighting}/confirm', [SightingModerationController::class, 'confirm'])->name('sightings.confirm');
        Route::post('sightings/{sighting}/dismiss', [SightingModerationController::class, 'dismiss'])->name('sightings.dismiss');
        Route::get('sightings/{sighting}/photo', [SightingModerationController::class, 'photo'])->name('sightings.photo');

        Route::get('stats', [DashboardController::class, 'stats'])->name('stats');

        Route::get('comments', [CommentModerationController::class, 'index'])->name('comments.index');
        Route::post('comments/{comment}/hide', [CommentModerationController::class, 'hide'])->name('comments.hide');
        Route::post('comments/{comment}/restore', [CommentModerationController::class, 'restore'])->name('comments.restore');

        Route::get('devices', [DeviceController::class, 'index'])->name('devices.index');
        Route::get('devices/{device}', [DeviceController::class, 'show'])->name('devices.show');
        Route::get('devices/{device}/history', [DeviceController::class, 'history'])->name('devices.history');
        Route::post('devices/{device}/lock', [DeviceController::class, 'lock'])->name('devices.lock');
        Route::post('devices/{device}/unlock', [DeviceController::class, 'unlock'])->name('devices.unlock');
        Route::post('devices/{device}/reset-claim', [DeviceController::class, 'resetClaim'])->name('devices.reset-claim');
        Route::post('devices/{device}/unpair', [DeviceController::class, 'unpair'])->name('devices.unpair');
    });

    // ── Super admin only: factory batches (device secrets) and the audit trail ──
    Route::middleware(['auth:sanctum', 'role:super_admin'])->prefix('admin')->name('admin.sa.')->group(function () {
        Route::post('devices/batch', [DeviceController::class, 'batch'])->middleware('throttle:10,1')->name('devices.batch');
        Route::get('audit-logs', [DashboardController::class, 'audit'])->name('audit');
    });
});
