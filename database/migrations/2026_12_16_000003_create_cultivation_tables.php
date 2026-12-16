<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trays', function (Blueprint $table) {
            $table->id();
            $table->string('tray_code', 64)->unique();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->unsignedTinyInteger('tray_number');
            $table->string('name', 100);
            $table->unsignedTinyInteger('light_relay_channel')->default(7);
            $table->json('light_schedule')->nullable();
            $table->json('capabilities')->nullable();
            $table->string('status', 32)->default('idle');
            $table->timestamps();
            $table->unique(['device_id', 'tray_number']);
        });

        Schema::create('crop_profiles', function (Blueprint $table) {
            $table->id();
            $table->string('profile_code', 64)->unique();
            $table->string('crop', 100);
            $table->string('cultivar', 120);
            $table->string('version', 32)->default('1.0');
            $table->string('nutrient_protocol', 40)->default('water_only'); // water_only | nutrient_assisted
            $table->unsignedTinyInteger('cycle_days')->default(10);
            $table->json('growth_stages')->nullable();
            $table->json('target_ranges');
            $table->json('watering_policy')->nullable();
            $table->json('lighting_policy')->nullable();
            $table->json('nutrient_policy')->nullable();
            $table->json('harvest_criteria')->nullable();
            $table->string('source_reference', 255)->nullable();
            $table->boolean('is_approved')->default(true);
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();
        });

        Schema::create('cultivations', function (Blueprint $table) {
            $table->id();
            $table->string('cultivation_code', 64)->unique();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('tray_id')->constrained('trays')->cascadeOnDelete();
            $table->foreignId('crop_profile_id')->constrained('crop_profiles')->restrictOnDelete();
            $table->string('batch_id', 64)->index();
            $table->string('seed_lot', 100)->nullable();
            $table->string('medium', 100)->default('Kain flanel / cultivation mat');
            $table->decimal('sowing_density_g', 8, 2)->nullable();
            $table->string('current_stage', 40)->default('germination');
            $table->string('status', 32)->default('active')->index();
            $table->timestamp('sowing_at')->useCurrent();
            $table->timestamp('expected_harvest_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->text('notes')->nullable();
            $table->json('observations')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('harvest_records', function (Blueprint $table) {
            $table->id();
            $table->string('harvest_code', 64)->unique();
            $table->foreignId('cultivation_id')->constrained('cultivations')->cascadeOnDelete();
            $table->timestamp('harvested_at')->useCurrent();
            $table->decimal('fresh_mass_g', 10, 2);
            $table->decimal('dry_mass_g', 10, 2)->nullable();
            $table->decimal('germination_pct', 5, 2)->nullable();
            $table->string('quality_grade', 32)->default('A');
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('harvest_records');
        Schema::dropIfExists('cultivations');
        Schema::dropIfExists('crop_profiles');
        Schema::dropIfExists('trays');
    }
};
