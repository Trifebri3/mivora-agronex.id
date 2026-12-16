<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Extend users for SoftDeletes & admin notes
        Schema::table('users', function (Blueprint $table) {
            $table->text('admin_notes')->nullable()->after('timezone');
            $table->softDeletes();
        });

        // 2. Formal roles & permissions tables (Section 8)
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 40)->unique();
            $table->string('name', 80);
            $table->string('description', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('permissions', function (Blueprint $table) {
            $table->id();
            $table->string('key', 80)->unique();
            $table->string('name', 120);
            $table->string('scope', 40)->default('platform');
            $table->timestamps();
        });

        Schema::create('role_permission', function (Blueprint $table) {
            $table->id();
            $table->foreignId('role_id')->constrained('roles')->cascadeOnDelete();
            $table->foreignId('permission_id')->constrained('permissions')->cascadeOnDelete();
            $table->unique(['role_id', 'permission_id']);
        });

        // 3. Extend devices for strict 1-to-N ownership (owner_user_id) & device_status
        Schema::table('devices', function (Blueprint $table) {
            $table->foreignId('owner_user_id')->nullable()->after('owner_id')->constrained('users')->nullOnDelete();
            $table->string('device_status', 32)->default('active')->after('connectivity_status')->index(); // active | inactive | maintenance
            $table->timestamp('registered_at')->nullable()->after('device_status');
            $table->timestamp('last_api_request_at')->nullable()->after('last_seen_at');
            $table->unsignedSmallInteger('last_api_response_code')->nullable()->after('last_api_request_at');
            $table->string('last_error_message', 255)->nullable()->after('last_api_response_code');
        });

        // 4. Device assignments history (strict single active owner per device enforced via service transaction)
        Schema::create('device_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('assignment_status', 24)->default('active')->index(); // active | unassigned | transferred
            $table->timestamp('assigned_at')->useCurrent();
            $table->timestamp('unassigned_at')->nullable();
            $table->string('reason', 255)->nullable();
            $table->timestamps();

            $table->index(['device_id', 'assignment_status']);
        });

        // 5. Add backend-mapped owner_user_id to telemetry_readings (Section 3.5)
        Schema::table('telemetry_readings', function (Blueprint $table) {
            $table->foreignId('owner_user_id')->nullable()->after('device_id')->constrained('users')->nullOnDelete();
            $table->index(['owner_user_id', 'received_at']);
        });

        // 6. Command acknowledgements table (Section 8)
        Schema::create('command_acknowledgements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('command_id')->constrained('commands')->cascadeOnDelete();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->string('status', 24);
            $table->string('message', 255)->nullable();
            $table->string('fsm_state', 40)->nullable();
            $table->json('payload')->nullable();
            $table->timestamp('acknowledged_at')->useCurrent();
            $table->timestamps();
        });

        // 7. AI Predictions & Operator Feedback tables (Section 8)
        Schema::create('ai_predictions', function (Blueprint $table) {
            $table->id();
            $table->string('prediction_code', 64)->unique();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('cultivation_id')->nullable()->constrained('cultivations')->nullOnDelete();
            $table->foreignId('model_registry_id')->nullable()->constrained('model_registries')->nullOnDelete();
            $table->string('model_version', 48);
            $table->string('target_metric', 48)->default('harvest_fresh_mass_g');
            $table->decimal('predicted_value', 10, 2);
            $table->decimal('actual_value', 10, 2)->nullable();
            $table->decimal('confidence', 4, 3)->default(0.800);
            $table->decimal('uncertainty', 8, 2)->nullable();
            $table->json('feature_input')->nullable();
            $table->timestamp('predicted_at')->useCurrent();
            $table->timestamps();
        });

        Schema::create('operator_feedback', function (Blueprint $table) {
            $table->id();
            $table->foreignId('recommendation_id')->constrained('ai_recommendations')->cascadeOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('decision', 24); // approved | rejected | edited
            $table->boolean('manual_override')->default(false);
            $table->text('reason')->nullable();
            $table->text('outcome_notes')->nullable();
            $table->timestamps();
        });

        // 8. Extend model_registries for full AI evaluation metadata (Section 5.5)
        Schema::table('model_registries', function (Blueprint $table) {
            $table->string('model_type', 64)->default('regression')->after('task');
            $table->string('validation_method', 120)->default('Batch-Held-Out Cross Validation')->after('dataset_version');
            $table->timestamp('training_date')->nullable()->after('validation_method');
            $table->string('rollback_reference', 64)->nullable()->after('deployment_status');
        });

        // 9. Isolated Projects & Project Files (Section 7.2)
        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->string('project_code', 64)->unique();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('name', 120);
            $table->text('description')->nullable();
            $table->string('storage_prefix', 120); // e.g. projects/user-002
            $table->string('status', 24)->default('active');
            $table->timestamps();
        });

        Schema::create('project_files', function (Blueprint $table) {
            $table->id();
            $table->string('file_code', 64)->unique();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('original_name', 200);
            $table->string('stored_path', 255); // private storage path
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->string('category', 48)->default('document'); // document | dataset | calibration | photo | report
            $table->string('sha256', 64)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['owner_id', 'project_id']);
        });

        // 10. API Integration Monitoring & Error Logs (Section 3.4)
        Schema::create('api_request_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->nullable()->constrained('devices')->nullOnDelete();
            $table->string('device_code', 64)->nullable()->index();
            $table->string('method', 12);
            $table->string('endpoint', 180)->index();
            $table->unsignedSmallInteger('status_code')->index();
            $table->unsignedInteger('latency_ms')->default(0);
            $table->string('ip_address', 45)->nullable();
            $table->string('error_message', 255)->nullable();
            $table->json('request_summary')->nullable();
            $table->json('response_summary')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('api_request_logs');
        Schema::dropIfExists('project_files');
        Schema::dropIfExists('projects');
        Schema::dropIfExists('operator_feedback');
        Schema::dropIfExists('ai_predictions');
        Schema::dropIfExists('command_acknowledgements');
        Schema::dropIfExists('device_assignments');
        Schema::dropIfExists('role_permission');
        Schema::dropIfExists('permissions');
        Schema::dropIfExists('roles');

        Schema::table('model_registries', function (Blueprint $table) {
            $table->dropColumn(['model_type', 'validation_method', 'training_date', 'rollback_reference']);
        });

        Schema::table('telemetry_readings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('owner_user_id');
        });

        Schema::table('devices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('owner_user_id');
            $table->dropColumn(['device_status', 'registered_at', 'last_api_request_at', 'last_api_response_code', 'last_error_message']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('admin_notes');
            $table->dropSoftDeletes();
        });
    }
};

