<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_datasets', function (Blueprint $table) {
            $table->id();
            $table->string('dataset_code', 64)->unique();
            $table->string('name', 140);
            $table->string('version', 32)->default('v1');
            $table->string('data_origin', 32)->default('SYNTHETIC_SIMULATION'); // SYNTHETIC_SIMULATION | REAL_OPERATIONAL | ANONYMIZED_RESEARCH
            $table->boolean('is_synthetic')->default(true);
            $table->boolean('training_permitted')->default(true);
            $table->unsignedInteger('num_records')->default(0);
            $table->string('labeling_method', 160)->nullable();
            $table->string('validation_status', 48)->default('validated');
            $table->json('metadata')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('ai_training_jobs', function (Blueprint $table) {
            $table->id();
            $table->string('job_code', 64)->unique();
            $table->string('algorithm', 64);
            $table->string('dataset_version', 64);
            $table->boolean('is_synthetic_dataset')->default(true);
            $table->string('status', 32)->default('completed'); // queued | running | completed | failed
            $table->json('hyperparameters')->nullable();
            $table->json('metrics_summary')->nullable();
            $table->json('candidate_models')->nullable();
            $table->foreignId('triggered_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('ai_decision_logs', function (Blueprint $table) {
            $table->id();
            $table->string('decision_code', 64)->unique();
            $table->foreignId('device_id')->nullable()->constrained('devices')->nullOnDelete();
            $table->foreignId('cultivation_id')->nullable()->constrained('cultivations')->nullOnDelete();
            $table->string('automation_mode', 32)->default('semi_automatic');
            $table->string('anomaly_status', 32)->default('NORMAL');
            $table->string('condition_class', 32)->default('OPTIMAL');
            $table->string('harvest_status', 32)->nullable();
            $table->string('model_version', 64)->nullable();
            $table->decimal('confidence', 4, 3)->default(0.850);
            $table->string('execution_policy', 64)->nullable();
            $table->boolean('safety_hold')->default(false);
            $table->json('input_sensor')->nullable();
            $table->json('analysis_output')->nullable();
            $table->string('approval_status', 32)->default('advisory'); // advisory | pending | approved | rejected | executed
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['device_id', 'created_at']);
        });

        Schema::create('ai_model_deployments', function (Blueprint $table) {
            $table->id();
            $table->string('model_code', 64)->index();
            $table->string('action', 32); // approve | deploy | rollback
            $table->string('previous_model_code', 64)->nullable();
            $table->string('notes', 255)->nullable();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('knowledge_documents', function (Blueprint $table) {
            $table->id();
            $table->string('doc_code', 48)->unique();
            $table->string('topic', 160);
            $table->string('category', 64)->default('agronomy');
            $table->text('content');
            $table->string('source', 160)->default('AGRONEX Agronomy Baseline v1.0');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_documents');
        Schema::dropIfExists('ai_model_deployments');
        Schema::dropIfExists('ai_decision_logs');
        Schema::dropIfExists('ai_training_jobs');
        Schema::dropIfExists('ai_datasets');
    }
};
