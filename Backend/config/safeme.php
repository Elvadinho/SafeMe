<?php

// All SafeMe settings in one place.
// env() is only read in config files: after `php artisan config:cache`,
// env() returns null everywhere else, so the code reads config('safeme....').
return [

    'super_admin' => [
        'name'     => env('SUPER_ADMIN_NAME', 'Super Admin'),
        'email'    => env('SUPER_ADMIN_EMAIL'),
        'password' => env('SUPER_ADMIN_PASSWORD'),
    ],

    // Private disk = storage/app/private. Nothing here is reachable by URL:
    // files are only served by controllers that check permissions first.
    'disk' => 'local',

    'uploads' => [
        'max_photo_kb'    => 5120, // 5 MB
        'max_document_kb' => 8192, // 8 MB (scanned PDF)
        'max_documents'   => 4,
    ],

    // Rough bounding box of Cameroon. Rejects 0,0 and typos like 38.48 instead of 3.848.
    'bounds' => [
        'lat' => [1.6, 13.1],
        'lng' => [8.4, 16.2],
    ],

    // Search zone of a missing child: starts small and grows with time.
    'search_zone' => [
        'start_km'    => 1,
        'km_per_hour' => 2,
        'max_km'      => 50,
    ],

    // IoT tracker (GPS device worn by the child)
    'tracker' => [
        // No point for this long = "signal lost" on the parent's map.
        'offline_after_seconds' => (int) env('TRACKER_OFFLINE_AFTER_SECONDS', 60),
        'trail_points'          => 300, // points drawn on the map
        'photos_kept'           => 20,  // camera photos kept per device (older ones are deleted)
        'photo_max_kb'          => 300, // one JPEG from the device camera
        'history_days'          => (int) env('TRACKER_HISTORY_DAYS', 30), // older GPS points deleted every night
        'zones_per_device'      => 10,
        // History de-duplication: a new row only if the child moved this much, or after this long.
        'min_move_m'            => 10,
        'keepalive_seconds'     => 60,
        'claim_max_failures'    => 10,  // wrong claim codes before an admin must unlock the device
        'batch_max'             => 500, // devices per factory batch
        // The "Demo" page (fake GPS points on the parent's own demo tracker). false in production.
        'demo_enabled'          => (bool) env('TRACKER_DEMO', false),
    ],

    'rate_limits' => [
        'reports_per_ip_per_hour'   => 5,
        'reports_per_phone_per_day' => 3,
        'forms_per_ip_per_hour'     => 20, // sightings, found / lost documents
        'logins_per_minute'         => 5,
        'tracker_points_per_minute' => 60, // one device: max 1 GPS point per second
        'tracker_per_ip_per_minute' => 600, // one network (school WiFi with many devices, or an attacker)
        'claims_per_minute'         => 5,
        'comments_per_minute'       => 6,
    ],
];
