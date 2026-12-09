<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Indexes for thousands of devices and parents.
 * PostgreSQL does NOT index foreign keys automatically: without these, "the devices of
 * this parent" or "the zones of this device" would scan the whole table.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tracker_devices', function (Blueprint $table) {
            $table->index('user_id');
            $table->index('child_id');
            $table->index('last_seen_at'); // admin "online now" count
        });
        Schema::table('safe_zones', fn (Blueprint $table) => $table->index('tracker_device_id'));
        Schema::table('children', fn (Blueprint $table) => $table->index('user_id'));
        Schema::table('tracker_locations', fn (Blueprint $table) => $table->index('recorded_at')); // nightly prune
        Schema::table('missing_reports', fn (Blueprint $table) => $table->index(['status', 'id'])); // the feed

        // At most ONE active alert per child, guaranteed by the database (two clicks at the
        // same moment cannot create two alerts). Partial index: PostgreSQL and SQLite.
        DB::statement("CREATE UNIQUE INDEX missing_reports_one_active_per_child ON missing_reports (child_id) WHERE child_id IS NOT NULL AND status IN ('pending', 'approved') AND deleted_at IS NULL");
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS missing_reports_one_active_per_child');
        Schema::table('missing_reports', fn (Blueprint $table) => $table->dropIndex(['status', 'id']));
        Schema::table('tracker_locations', fn (Blueprint $table) => $table->dropIndex(['recorded_at']));
        Schema::table('children', fn (Blueprint $table) => $table->dropIndex(['user_id']));
        Schema::table('safe_zones', fn (Blueprint $table) => $table->dropIndex(['tracker_device_id']));
        Schema::table('tracker_devices', function (Blueprint $table) {
            $table->dropIndex(['user_id']);
            $table->dropIndex(['child_id']);
            $table->dropIndex(['last_seen_at']);
        });
    }
};
