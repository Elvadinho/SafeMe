<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The IoT tracker: a GPS device worn by the child, owned by a parent account.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tracker_devices', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete(); // the parent
            $table->string('child_name', 120);
            // The device sends this token with every GPS point. We only keep its SHA-256
            // hash: a leaked database does not let anyone send fake positions.
            $table->string('token_hash', 64)->unique();
            $table->decimal('last_lat', 10, 7)->nullable();
            $table->decimal('last_lng', 10, 7)->nullable();
            $table->timestampTz('last_seen_at')->nullable();
            $table->unsignedTinyInteger('battery')->nullable(); // %
            $table->boolean('is_inside')->nullable();           // null = no position yet
            $table->timestampsTz();
        });

        Schema::create('safe_zones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tracker_device_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);                  // "School", "Home"
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->unsignedInteger('radius_m');
            $table->timestampsTz();
        });

        Schema::create('tracker_locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tracker_device_id')->constrained()->cascadeOnDelete();
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->unsignedTinyInteger('battery')->nullable();
            $table->boolean('is_sos')->default(false);
            $table->timestampTz('recorded_at');
            $table->timestampsTz();

            $table->index(['tracker_device_id', 'recorded_at']); // "the trail of this device"
        });

        Schema::create('tracker_alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tracker_device_id')->constrained()->cascadeOnDelete();
            $table->string('type', 20);                  // TrackerAlertType enum
            $table->string('zone_name', 80)->nullable();
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->timestampTz('read_at')->nullable();
            $table->timestampsTz();

            $table->index(['tracker_device_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tracker_alerts');
        Schema::dropIfExists('tracker_locations');
        Schema::dropIfExists('safe_zones');
        Schema::dropIfExists('tracker_devices');
    }
};
