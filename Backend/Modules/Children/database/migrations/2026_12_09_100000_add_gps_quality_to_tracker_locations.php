<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Richer GPS data for every point (ported from the sime23 prototype): how fast the child moves,
// in which direction, and how precise the position is (satellites, HDOP).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tracker_locations', function (Blueprint $table) {
            $table->decimal('speed_kmh', 6, 2)->nullable();      // ground speed
            $table->unsignedSmallInteger('heading')->nullable(); // 0-359 degrees, 0 = north
            $table->decimal('altitude_m', 7, 1)->nullable();
            $table->unsignedTinyInteger('satellites')->nullable();
            $table->decimal('hdop', 5, 2)->nullable();           // lower = more precise (< 2 excellent)
        });
    }

    public function down(): void
    {
        Schema::table('tracker_locations', fn (Blueprint $table) => $table->dropColumn(['speed_kmh', 'heading', 'altitude_m', 'satellites', 'hdop']));
    }
};
