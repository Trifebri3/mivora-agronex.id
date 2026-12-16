<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->json('ui_preferences')->nullable()->after('admin_notes');
        });

        Schema::table('crop_profiles', function (Blueprint $table) {
            $table->string('scientific_name', 140)->nullable()->after('cultivar');
            $table->unsignedTinyInteger('germination_days')->default(3)->after('cycle_days');
            $table->text('care_summary')->nullable()->after('source_reference');
            $table->text('common_issues')->nullable()->after('care_summary');
            $table->string('icon_key', 32)->default('sprout')->after('common_issues');
        });

        Schema::create('cultivation_activities', function (Blueprint $table) {
            $table->id();
            $table->string('activity_code', 64)->unique();
            $table->foreignId('cultivation_id')->constrained('cultivations')->cascadeOnDelete();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('tray_id')->nullable()->constrained('trays')->nullOnDelete();
            $table->unsignedTinyInteger('day_number')->default(1);
            $table->date('scheduled_date')->index();
            $table->string('scheduled_time', 5)->default('08:00'); // HH:mm
            $table->string('activity_type', 40)->index(); // water_check | lighting | watering | growth_check | water_maintenance | harvest_prep
            $table->string('title', 140);
            $table->text('instructions');
            $table->text('reason')->nullable();
            $table->string('automation_eligibility', 24)->default('manual'); // automatic | semi_automatic | manual
            $table->string('status', 24)->default('waiting')->index(); // waiting | scheduled | automatic | running | completed | adjusted | skipped | failed
            $table->string('adjustment_reason', 255)->nullable();
            $table->foreignId('linked_command_id')->nullable()->constrained('commands')->nullOnDelete();
            $table->foreignId('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['device_id', 'scheduled_date']);
            $table->index(['cultivation_id', 'day_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cultivation_activities');

        Schema::table('crop_profiles', function (Blueprint $table) {
            $table->dropColumn(['scientific_name', 'germination_days', 'care_summary', 'common_issues', 'icon_key']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('ui_preferences');
        });
    }
};

