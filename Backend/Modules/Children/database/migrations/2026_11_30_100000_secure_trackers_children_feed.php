<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Scaling the tracker to thousands of devices + the public feed:
 *  - children: the child profiles of a parent account (children do not log in)
 *  - tracker_devices: factory serial + claim code (the parent "claims" a device), link to a child
 *  - missing_reports: an alert can come from a logged-in parent and a child profile
 *  - report_comments: public comments under an alert
 *  - audit_logs: who looked at / changed what (admins reading a child's position, etc.)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('children', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete(); // the parent
            $table->string('name', 120);
            $table->date('birth_date')->nullable();
            $table->string('gender', 10)->nullable();
            $table->string('photo_path')->nullable();          // private disk
            $table->text('description')->nullable();           // marks, habits, health info
            $table->timestampsTz();
            $table->softDeletes();
        });

        Schema::table('tracker_devices', function (Blueprint $table) {
            // Printed on the device (SM-7F3K-92QD). Null only for old / demo devices.
            $table->string('serial', 20)->nullable()->unique();
            // SHA-256 of the code printed on the sticker / QR. Valid only while the device is unclaimed.
            $table->string('claim_code_hash', 64)->nullable();
            $table->unsignedTinyInteger('claim_failures')->default(0); // locks claiming after too many wrong codes
            $table->timestampTz('claimed_at')->nullable();
            $table->timestampTz('locked_at')->nullable();            // admin blocked the device (stolen, abuse)
            $table->foreignId('child_id')->nullable()->constrained('children')->nullOnDelete();
            $table->boolean('is_demo')->default(false);
            $table->foreignId('user_id')->nullable()->change();       // null = factory stock, not claimed yet
            $table->string('child_name', 120)->nullable()->change();
        });

        Schema::table('missing_reports', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();     // logged-in parent
            $table->foreignId('child_id')->nullable()->constrained('children')->nullOnDelete();
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('report_comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('missing_report_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('body', 500);
            $table->string('status', 10)->default('visible'); // visible | hidden (by an admin)
            $table->unsignedSmallInteger('flags')->default(0); // "report abuse" clicks
            $table->timestampsTz();

            $table->index(['missing_report_id', 'status', 'id']);
            $table->index(['status', 'flags']);
        });

        Schema::create('comment_flags', function (Blueprint $table) {
            $table->foreignId('report_comment_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('created_at')->nullable();
            $table->primary(['report_comment_id', 'user_id']); // one flag per user
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 60);               // "tracker.viewed", "device.unpaired"...
            $table->string('subject_type', 40)->nullable();
            $table->string('subject_id', 64)->nullable(); // public id
            $table->json('meta')->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->index(['created_at']);
            $table->index(['subject_type', 'subject_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('comment_flags');
        Schema::dropIfExists('report_comments');
        Schema::table('missing_reports', function (Blueprint $table) {
            $table->dropConstrainedForeignId('child_id');
            $table->dropConstrainedForeignId('user_id');
        });
        Schema::table('tracker_devices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('child_id');
            $table->dropColumn(['serial', 'claim_code_hash', 'claim_failures', 'claimed_at', 'locked_at', 'is_demo']);
        });
        Schema::dropIfExists('children');
    }
};
