<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('daily_report_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->boolean('enabled')->default(false);
            $table->string('recipient_email', 160);
            $table->json('cc_emails')->nullable();
            $table->string('send_time', 5)->default('07:00'); // HH:mm
            $table->string('timezone', 64)->default('Asia/Jakarta');
            $table->json('device_ids')->nullable(); // null = all owned devices
            $table->json('include_sections')->nullable();
            $table->timestamp('last_sent_at')->nullable();
            $table->string('last_status', 32)->nullable();
            $table->string('last_error', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('daily_report_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('recipient_email', 160);
            $table->date('report_date');
            $table->unsignedInteger('devices_count')->default(0);
            $table->string('status', 24)->default('sent'); // sent | test_sent | failed
            $table->json('summary_snapshot')->nullable();
            $table->string('error_message', 255)->nullable();
            $table->timestamp('sent_at')->useCurrent();
            $table->timestamps();

            $table->index(['user_id', 'sent_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('daily_report_logs');
        Schema::dropIfExists('daily_report_settings');
    }
};
