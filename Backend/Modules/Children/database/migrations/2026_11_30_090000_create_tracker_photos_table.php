<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Photos taken by the tracker's camera (every few minutes, and at once on SOS).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tracker_photos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tracker_device_id')->constrained()->cascadeOnDelete();
            $table->string('path');                         // on the private disk
            $table->decimal('lat', 10, 7)->nullable();      // last known position when taken
            $table->decimal('lng', 10, 7)->nullable();
            $table->boolean('is_sos')->default(false);
            $table->timestampsTz();

            $table->index(['tracker_device_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tracker_photos');
    }
};
