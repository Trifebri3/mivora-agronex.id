<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('telemetry_readings', function (Blueprint $table) {
            $table->id();
            $table->string('event_id', 96);
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('cultivation_id')->nullable()->constrained('cultivations')->nullOnDelete();
            $table->string('tray_code', 64)->nullable();
            $table->string('firmware_version', 32)->nullable();
            $table->string('fsm_state', 40)->nullable();
            $table->string('time_quality', 24)->default('synchronized'); // synchronized | estimated | unknown
            $table->decimal('ph', 6, 2)->nullable();
            $table->decimal('tds_ppm', 10, 2)->nullable();
            $table->decimal('ec_us_cm', 10, 2)->nullable();
            $table->decimal('water_temp_c', 6, 2)->nullable();
            $table->decimal('air_temp_c', 6, 2)->nullable();
            $table->decimal('humidity_pct', 6, 2)->nullable();
            $table->decimal('light_lux', 10, 2)->nullable();
            $table->json('actuators')->nullable();
            $table->json('sensor_quality')->nullable();
            $table->json('raw_payload')->nullable();
            $table->timestamp('device_at')->nullable()->index();
            $table->timestamp('received_at')->useCurrent()->index();
            $table->timestamps();

            $table->unique(['device_id', 'event_id']);
            $table->index(['device_id', 'received_at']);
        });

        Schema::create('device_events', function (Blueprint $table) {
            $table->id();
            $table->string('event_id', 96);
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->string('event_type', 64)->index();
            $table->string('severity', 20)->default('info'); // info | warning | error | critical
            $table->string('message', 255)->nullable();
            $table->json('payload')->nullable();
            $table->timestamp('device_at')->nullable();
            $table->timestamp('received_at')->useCurrent()->index();
            $table->timestamps();

            $table->unique(['device_id', 'event_id']);
            $table->index(['device_id', 'received_at']);
        });

        Schema::create('commands', function (Blueprint $table) {
            $table->id();
            $table->string('command_id', 64)->unique();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('idempotency_key', 96)->nullable()->unique();
            $table->string('command_type', 48)->index();
            $table->json('payload');
            $table->string('status', 24)->default('pending')->index();
            // pending | dispatched | accepted | executing | completed | rejected | expired | failed
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamp('dispatched_at')->nullable();
            $table->timestamp('ack_at')->nullable();
            $table->string('ack_message', 255)->nullable();
            $table->json('ack_payload')->nullable();
            $table->timestamps();

            $table->index(['device_id', 'status']);
        });

        Schema::create('calibrations', function (Blueprint $table) {
            $table->id();
            $table->string('calibration_code', 64)->unique();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->string('component', 64)->index(); // ph_sensor | tds_sensor | pump_a | pump_b | pump_c | pump_d | dose_a | dose_b
            $table->string('method', 120);
            $table->json('values');
            $table->text('notes')->nullable();
            $table->boolean('is_valid')->default(true);
            $table->foreignId('performed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('performed_at')->useCurrent();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calibrations');
        Schema::dropIfExists('commands');
        Schema::dropIfExists('device_events');
        Schema::dropIfExists('telemetry_readings');
    }
};
