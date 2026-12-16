<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('whatsapp_bot_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->boolean('enabled')->default(false);
            $table->string('phone_number', 24)->nullable()->index();
            $table->timestamp('verified_at')->nullable();
            $table->string('verification_code', 16)->nullable();
            $table->timestamp('verification_expires_at')->nullable();
            $table->json('device_ids')->nullable(); // null = all owned devices
            $table->json('notify_events')->nullable();
            $table->string('daily_summary_time', 5)->default('07:00');
            $table->string('timezone', 64)->default('Asia/Jakarta');
            $table->boolean('allow_bot_commands')->default(true);
            $table->boolean('allow_remote_estop')->default(false);
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();
        });

        Schema::create('whatsapp_bot_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('direction', 16)->default('outbound'); // outbound | inbound
            $table->string('phone_number', 24)->index();
            $table->string('event_type', 40)->default('notification'); // verification | daily_summary | sensor_alert | bot_command | test_message
            $table->text('message_body');
            $table->string('provider', 32)->default('log');
            $table->string('status', 24)->default('sent'); // sent | received | failed
            $table->json('provider_response')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_bot_logs');
        Schema::dropIfExists('whatsapp_bot_settings');
    }
};
