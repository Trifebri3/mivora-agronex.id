<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sites', function (Blueprint $table) {
            $table->id();
            $table->string('site_code', 64)->unique();
            $table->string('name', 120);
            $table->string('organization', 120)->default('AGRONEX Nusantara');
            $table->string('timezone', 64)->default('Asia/Jakarta');
            $table->string('address', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('product_id', 64)->unique();
            $table->string('name', 120);
            $table->string('family', 64)->default('microgreen');
            $table->string('schema_version', 32)->default('1.0.0');
            $table->text('description')->nullable();
            $table->json('default_capabilities')->nullable();
            $table->timestamps();
        });

        Schema::create('devices', function (Blueprint $table) {
            $table->id();
            $table->string('device_id', 64)->unique();
            $table->string('product_id', 64)->index();
            $table->string('unit_code', 32)->index();
            $table->string('name', 120);
            $table->string('hardware_revision', 64)->default('MIVORA-HW-REV-A');
            $table->string('firmware_version', 32)->default('1.0.0');
            $table->string('mac_address', 32)->nullable();
            $table->foreignId('site_id')->nullable()->constrained('sites')->nullOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('api_token_hash', 64)->unique();
            $table->string('api_token_hint', 16)->nullable();
            $table->string('connectivity_status', 32)->default('offline')->index();
            $table->string('automation_mode', 32)->default('semi_automatic');
            $table->string('fsm_state', 40)->default('IDLE');
            $table->integer('wifi_rssi')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamp('last_seen_at')->nullable()->index();
            $table->json('latest_readings')->nullable();
            $table->json('latest_actuators')->nullable();
            $table->json('sensor_health')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('device_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('access_level', 32)->default('operator');
            $table->timestamps();
            $table->unique(['device_id', 'user_id']);
        });

        Schema::create('device_capabilities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->string('capability_key', 64);
            $table->string('category', 32); // sensor | actuator | lighting | system
            $table->string('label', 120);
            $table->string('pin_mapping', 64)->nullable();
            $table->string('unit', 32)->nullable();
            $table->string('capability_version', 32)->default('1.0');
            $table->boolean('enabled')->default(true);
            $table->json('meta')->nullable();
            $table->timestamps();
            $table->unique(['device_id', 'capability_key']);
        });

        Schema::create('device_configurations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->unsignedInteger('config_version')->default(1);
            $table->json('payload');
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('applied_at')->nullable();
            $table->timestamps();
            $table->unique(['device_id', 'config_version']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_configurations');
        Schema::dropIfExists('device_capabilities');
        Schema::dropIfExists('device_user');
        Schema::dropIfExists('devices');
        Schema::dropIfExists('products');
        Schema::dropIfExists('sites');
    }
};

