<?php

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;
use Modules\Children\Models\TrackerDevice;

// WHO may listen to which real-time channel. Every private channel is checked here.
// The browser calls POST /api/broadcasting/auth with its Sanctum token (bootstrap/app.php).

// A tracker live map: ONLY the parent who owns the device. Same rule as the REST API.
// Unknown tracker or someone else tracker: refused (false), nothing is revealed.
Broadcast::channel('tracker.{publicId}', function (User $user, string $publicId) {
    $device = TrackerDevice::where('public_id', $publicId)->first();

    return $device !== null && $device->isOwnedBy($user);
});
