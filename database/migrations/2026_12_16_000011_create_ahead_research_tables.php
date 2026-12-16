<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // AHEAD Feature Flags & APADES Runtime Configuration (Section 7.3 & 15.2)
        Schema::create('ahead_configs', function (Blueprint $table) {
            $table->id();
            $table->string('scope', 64)->unique(); // global or device_id
            $table->boolean('ahead_enabled')->default(true);
            $table->boolean('shadow_mode')->default(false);
            $table->boolean('priority_queue_enabled')->default(true);
            $table->boolean('delta_encoding_enabled')->default(true);
            $table->boolean('adaptive_batching_enabled')->default(true);
            $table->boolean('event_coalescing_enabled')->default(true);
            $table->boolean('keep_alive_enabled')->default(true);
            $table->boolean('sse_enabled')->default(true);
            $table->string('active_algorithm_version', 32)->default('APADES-1.0');
            $table->json('apades_weights')->nullable(); // w1..w4, batch limits, delta thresholds
            $table->unsignedInteger('config_version')->default(1);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // A. experiments (Section 8.2)
        Schema::create('ahead_experiments', function (Blueprint $table) {
            $table->id();
            $table->string('experiment_code', 64)->unique();
            $table->string('experiment_name', 180);
            $table->text('research_objective')->nullable();
            $table->string('baseline_type', 64)->default('G0_EXISTING_HTTP');
            $table->text('hypothesis')->nullable();
            $table->timestamp('start_at')->nullable();
            $table->timestamp('end_at')->nullable();
            $table->string('status', 32)->default('active')->index(); // draft | active | completed | archived
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // G. algorithm_registry
        Schema::create('ahead_algorithm_registry', function (Blueprint $table) {
            $table->id();
            $table->string('algorithm_code', 64)->unique();
            $table->string('algorithm_name', 140);
            $table->string('algorithm_version', 32);
            $table->string('algorithm_type', 64); // baseline | transport | scheduling | encoding | hybrid
            $table->text('description')->nullable();
            $table->json('configuration_json')->nullable();
            $table->string('source_version', 64)->default('v1.0');
            $table->string('status', 32)->default('evaluated'); // prototype | shadow | evaluated | active | archived
            $table->timestamps();
        });

        // B. experiment_runs
        Schema::create('ahead_experiment_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('experiment_id')->constrained('ahead_experiments')->cascadeOnDelete();
            $table->string('run_code', 64)->unique();
            $table->string('device_id', 64)->index();
            $table->string('group_code', 16)->default('G0')->index(); // G0..G6
            $table->string('firmware_version', 48)->default('2.3.0-ahead');
            $table->string('algorithm_version', 48)->default('G0-Baseline');
            $table->string('network_profile', 64)->default('Scenario_A_Normal');
            $table->string('test_scenario', 96)->default('Normal Network');
            $table->unsignedInteger('sampling_interval')->default(2000); // ms
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->string('status', 32)->default('running')->index(); // running | completed | failed
            $table->timestamps();
        });

        // C. communication_logs
        Schema::create('ahead_communication_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->string('message_id', 96)->index();
            $table->string('device_id', 64)->index();
            $table->string('endpoint', 160);
            $table->string('method', 12)->default('POST');
            $table->string('priority_class', 8)->default('P3')->index(); // P0..P4
            $table->unsignedInteger('request_size_bytes')->default(0);
            $table->unsignedInteger('response_size_bytes')->default(0);
            $table->double('latency_ms')->default(0);
            $table->double('backend_processing_ms')->nullable();
            $table->timestamp('request_timestamp')->useCurrent()->index();
            $table->timestamp('backend_received_timestamp')->nullable();
            $table->timestamp('response_timestamp')->nullable();
            $table->unsignedSmallInteger('http_status')->default(200);
            $table->boolean('connection_reused')->default(false);
            $table->boolean('is_delta')->default(false);
            $table->unsignedSmallInteger('batch_count')->default(1);
            $table->string('result_status', 24)->default('success'); // success | timeout | error | retried
        });

        // D. telemetry_logs
        Schema::create('ahead_telemetry_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->string('device_id', 64)->index();
            $table->string('sensor_type', 40);
            $table->double('sensor_value')->nullable();
            $table->string('unit', 24)->nullable();
            $table->timestamp('device_timestamp')->nullable();
            $table->timestamp('received_timestamp')->useCurrent()->index();
            $table->string('data_quality', 24)->default('valid');
            $table->unsignedBigInteger('sequence_number')->default(0);
        });

        // E. network_metrics
        Schema::create('ahead_network_metrics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->timestamp('timestamp')->useCurrent()->index();
            $table->smallInteger('wifi_rssi')->nullable();
            $table->double('rtt_ms')->nullable();
            $table->unsignedInteger('timeout_count')->default(0);
            $table->unsignedInteger('reconnect_count')->default(0);
            $table->string('connection_status', 32)->default('connected');
            $table->double('estimated_bandwidth')->nullable(); // kbps
        });

        // F. queue_metrics
        Schema::create('ahead_queue_metrics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->timestamp('timestamp')->useCurrent()->index();
            $table->unsignedInteger('queue_length')->default(0);
            $table->double('queue_wait_ms')->default(0);
            $table->unsignedInteger('dropped_events')->default(0);
            $table->unsignedInteger('retry_count')->default(0);
            $table->unsignedSmallInteger('batch_size')->default(1);
            $table->unsignedInteger('pending_messages')->default(0);
        });

        // H. algorithm_execution_logs
        Schema::create('ahead_algorithm_execution_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->foreignId('algorithm_id')->nullable()->constrained('ahead_algorithm_registry')->nullOnDelete();
            $table->string('message_id', 96)->index();
            $table->string('priority_class', 8)->default('P3');
            $table->double('scheduling_score')->default(0);
            $table->string('selected_action', 48); // send_immediate | batch | coalesce | defer | resync
            $table->double('execution_duration_ms')->default(0);
            $table->string('result', 32)->default('ok');
            $table->timestamp('timestamp')->useCurrent()->index();
        });

        // I. command_logs
        Schema::create('ahead_command_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->string('command_id', 96)->index();
            $table->string('device_id', 64)->index();
            $table->string('command_type', 48);
            $table->timestamp('issued_at')->useCurrent();
            $table->timestamp('received_at')->nullable();
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamp('execution_started_at')->nullable();
            $table->timestamp('execution_completed_at')->nullable();
            $table->double('ack_latency_ms')->nullable();
            $table->string('execution_status', 32)->default('completed');
            $table->string('rejection_reason', 120)->nullable();
        });

        // J. performance_summaries
        Schema::create('ahead_performance_summaries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->unique()->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->unsignedInteger('total_messages')->default(0);
            $table->unsignedInteger('successful_messages')->default(0);
            $table->unsignedInteger('failed_messages')->default(0);
            $table->double('average_latency_ms')->default(0);
            $table->double('p50_latency_ms')->default(0);
            $table->double('p90_latency_ms')->default(0);
            $table->double('p95_latency_ms')->default(0);
            $table->double('p99_latency_ms')->default(0);
            $table->double('p0_p1_latency_ms')->nullable();
            $table->double('throughput_msg_per_sec')->default(0);
            $table->double('delivery_ratio')->default(100);
            $table->double('average_payload_bytes')->default(0);
            $table->double('payload_reduction_percent')->default(0);
            $table->double('average_queue_wait_ms')->default(0);
            $table->double('recovery_time_ms')->default(0);
            $table->json('extra_stats')->nullable();
            $table->timestamps();
        });

        // K. system_resource_metrics
        Schema::create('ahead_system_resource_metrics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('run_id')->constrained('ahead_experiment_runs')->cascadeOnDelete();
            $table->timestamp('timestamp')->useCurrent()->index();
            $table->unsignedInteger('available_memory')->nullable();
            $table->unsignedInteger('free_heap')->nullable();
            $table->unsignedInteger('minimum_free_heap')->nullable();
            $table->unsignedBigInteger('uptime')->nullable();
            $table->unsignedInteger('request_count')->default(0);
            $table->unsignedInteger('connection_count')->default(0);
            $table->string('firmware_health_status', 32)->default('healthy');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ahead_system_resource_metrics');
        Schema::dropIfExists('ahead_performance_summaries');
        Schema::dropIfExists('ahead_command_logs');
        Schema::dropIfExists('ahead_algorithm_execution_logs');
        Schema::dropIfExists('ahead_queue_metrics');
        Schema::dropIfExists('ahead_network_metrics');
        Schema::dropIfExists('ahead_telemetry_logs');
        Schema::dropIfExists('ahead_communication_logs');
        Schema::dropIfExists('ahead_experiment_runs');
        Schema::dropIfExists('ahead_algorithm_registry');
        Schema::dropIfExists('ahead_experiments');
        Schema::dropIfExists('ahead_configs');
    }
};
