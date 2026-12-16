<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_recommendations', function (Blueprint $table) {
            $table->id();
            $table->string('recommendation_code', 64)->unique();
            $table->foreignId('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignId('cultivation_id')->nullable()->constrained('cultivations')->nullOnDelete();
            $table->string('model_version', 64)->default('rule-engine-v1.0');
            $table->string('category', 40)->default('water_quality'); // water_quality | climate | lighting | irrigation | anomaly | harvest
            $table->string('severity', 24)->default('advisory'); // info | advisory | warning | critical
            $table->string('title', 160);
            $table->text('observation');
            $table->text('rationale');
            $table->text('proposed_action');
            $table->json('suggested_command')->nullable();
            $table->decimal('confidence', 4, 3)->default(0.850);
            $table->json('input_ref')->nullable();
            $table->string('status', 24)->default('pending')->index(); // pending | approved | rejected | informational | expired
            $table->foreignId('responded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('feedback_reason')->nullable();
            $table->timestamp('responded_at')->nullable();
            $table->timestamps();
        });

        Schema::create('model_registries', function (Blueprint $table) {
            $table->id();
            $table->string('model_code', 64)->unique();
            $table->string('name', 120);
            $table->string('version', 32);
            $table->string('task', 64); // harvest_mass_regression | anomaly_detection | recommendation_policy
            $table->string('algorithm', 80);
            $table->json('feature_schema')->nullable();
            $table->string('dataset_version', 64)->nullable();
            $table->json('metrics')->nullable();
            $table->string('deployment_status', 32)->default('staging'); // staging | active | archived | rolled_back
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('evaluated_at')->nullable();
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor_label', 120)->nullable();
            $table->string('action', 80)->index();
            $table->string('target_type', 64)->index();
            $table->string('target_id', 96)->nullable()->index();
            $table->json('before_state')->nullable();
            $table->json('after_state')->nullable();
            $table->string('source', 32)->default('api'); // api | device | system | web
            $table->string('ip_address', 45)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('model_registries');
        Schema::dropIfExists('ai_recommendations');
    }
};

