<?php

use App\Http\Controllers\Api\V1\AdminController;
use App\Http\Controllers\Api\V1\AiLabController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CultivationController;
use App\Http\Controllers\Api\V1\DailyReportController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DeviceController;
use App\Http\Controllers\Api\V1\DeviceIngestionController;
use App\Http\Controllers\Api\V1\GardenController;
use App\Http\Controllers\Api\V1\ProjectFileController;
use App\Http\Controllers\Api\V1\RecommendationController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\SuperAdminController;
use App\Http\Controllers\Api\V1\WhatsAppBotController;
use App\Modules\Ahead\Controllers\AheadController;
use App\Modules\Ahead\Controllers\ResearchController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public health & info
    Route::get('/health', fn () => response()->json([
        'status' => 'ok',
        'product' => 'AGRONEX MIVORA',
        'domain' => env('MIVORA_DOMAIN', 'mivora.agronex.id'),
        'api_version' => 'v1',
        'server_time' => now()->toIso8601String(),
    ]));

    // Authentication
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:20,1');

    // Device IoT Ingestion Endpoints (ESP8266 -> Laravel API, auth via X-Device-Token)
    Route::middleware(['auth.device', 'throttle:600,1'])->group(function () {
        Route::post('/devices/{device_id}/telemetry', [DeviceIngestionController::class, 'telemetry']);
        Route::post('/devices/{device_id}/heartbeat', [DeviceIngestionController::class, 'heartbeat']);
        Route::get('/devices/{device_id}/commands/pending', [DeviceIngestionController::class, 'pendingCommands']);
    });

    // Command ACK (device auth verified inside controller by command_id -> device token)
    Route::post('/commands/{command_id}/ack', [DeviceIngestionController::class, 'ackCommand'])->middleware('throttle:600,1');

    // Public WhatsApp Gateway Webhook (Fonnte / Wablas / Meta Cloud API -> Bot AGRONEX)
    Route::post('/webhooks/whatsapp', [WhatsAppBotController::class, 'webhook'])->middleware('throttle:60,1');

    // Authenticated Platform Endpoints (User & Super Admin — strictly isolated by ownership/role)
    Route::middleware(['auth.api'])->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::patch('/auth/profile', [AuthController::class, 'updateProfile']);

        // User Workspace Dashboard & Simple Gardening Assistant (Cultivation Planner)
        Route::get('/dashboard', [DashboardController::class, 'index']);
        Route::get('/garden/home', [GardenController::class, 'home']);
        Route::get('/garden/schedule', [GardenController::class, 'schedule']);
        Route::post('/garden/activities/{activity_code}/complete', [GardenController::class, 'completeActivity']);
        Route::patch('/garden/activities/{activity_code}/reschedule', [GardenController::class, 'rescheduleActivity']);
        Route::get('/garden/history', [GardenController::class, 'history']);
        Route::patch('/garden/preferences', [GardenController::class, 'updatePreferences']);

        // Products
        Route::get('/products', [CultivationController::class, 'products']);
        Route::get('/products/{product_id}', [CultivationController::class, 'showProduct']);

        // Devices (scoped strictly to owner_user_id for User, or all for Super Admin)
        Route::get('/devices', [DeviceController::class, 'index']);
        Route::get('/devices/{device_id}', [DeviceController::class, 'show']);
        Route::get('/devices/{device_id}/status', [DeviceController::class, 'status']);
        Route::patch('/devices/{device_id}', [DeviceController::class, 'update']);
        Route::get('/devices/{device_id}/configuration', [DeviceController::class, 'getConfiguration']);
        Route::get('/devices/{device_id}/telemetry/latest', [DeviceController::class, 'telemetryLatest']);
        Route::get('/devices/{device_id}/telemetry', [DeviceController::class, 'telemetryHistory']);
        Route::get('/devices/{device_id}/events', [DeviceController::class, 'events']);
        Route::get('/devices/{device_id}/commands', [DeviceController::class, 'commands']);
        Route::post('/devices/{device_id}/commands', [DeviceController::class, 'issueCommand']);
        // AHEAD Section 7.2: Server-Sent Events live stream (strictly scoped by device ownership)
        Route::get('/devices/{device_id}/stream', [AheadController::class, 'streamDevice']);

        // Trays, Crop Profiles & Cultivations
        Route::get('/trays', [CultivationController::class, 'trays']);
        Route::put('/trays/{tray_code}/lighting', [CultivationController::class, 'updateTrayLighting']);
        Route::get('/crop-profiles', [CultivationController::class, 'cropProfiles']);
        Route::get('/cultivations', [CultivationController::class, 'index']);
        Route::post('/cultivations', [CultivationController::class, 'store']);
        Route::patch('/cultivations/{cultivation_code}', [CultivationController::class, 'update']);
        Route::post('/cultivations/{cultivation_code}/observations', [CultivationController::class, 'addObservation']);
        Route::post('/cultivations/{cultivation_code}/harvest', [CultivationController::class, 'recordHarvest']);

        // AI Recommendations, Live Hybrid Analysis & Knowledge Assistant
        Route::get('/recommendations', [RecommendationController::class, 'index']);
        Route::post('/recommendations/{recommendation_code}/feedback', [RecommendationController::class, 'feedback']);
        Route::get('/calibrations', [RecommendationController::class, 'calibrations']);
        Route::post('/ai/devices/{device_id}/analyze', [AiLabController::class, 'analyzeDevice']);
        Route::post('/ai/assistant/ask', [AiLabController::class, 'askAssistant']);

        // Standard Reports & User Daily Email Report Setup
        Route::get('/reports/summary', [ReportController::class, 'summary']);
        Route::get('/reports/export', [ReportController::class, 'exportCsv']);
        Route::get('/user/daily-report-settings', [DailyReportController::class, 'show']);
        Route::put('/user/daily-report-settings', [DailyReportController::class, 'update']);
        Route::get('/user/daily-report-settings/preview', [DailyReportController::class, 'preview']);
        Route::post('/user/daily-report-settings/send-test', [DailyReportController::class, 'sendTest']);

        // User WhatsApp Bot AGRONEX Setup
        Route::get('/user/whatsapp-bot', [WhatsAppBotController::class, 'show']);
        Route::put('/user/whatsapp-bot', [WhatsAppBotController::class, 'update']);
        Route::post('/user/whatsapp-bot/send-otp', [WhatsAppBotController::class, 'sendOtp']);
        Route::post('/user/whatsapp-bot/verify-otp', [WhatsAppBotController::class, 'verifyOtp']);
        Route::post('/user/whatsapp-bot/send-test', [WhatsAppBotController::class, 'sendTest']);
        Route::post('/user/whatsapp-bot/simulate-chat', [WhatsAppBotController::class, 'simulateChat']);

        // Isolated Project File Workspace (Section 7.2)
        Route::get('/projects', [ProjectFileController::class, 'index']);
        Route::post('/projects', [ProjectFileController::class, 'storeProject']);
        Route::post('/projects/{project_code}/files', [ProjectFileController::class, 'uploadFile']);
        Route::get('/project-files/{file_code}/download', [ProjectFileController::class, 'downloadFile']);
        Route::delete('/project-files/{file_code}', [ProjectFileController::class, 'deleteFile']);

        // =========================================================================
        // SUPER ADMIN ONLY ENDPOINTS (Strictly enforced by role.admin middleware)
        // =========================================================================
        Route::middleware(['role.admin'])->group(function () {
            Route::post('/devices/register', [DeviceController::class, 'store']);
            Route::post('/devices', [DeviceController::class, 'store']);
            Route::post('/devices/{device_id}/rotate-token', [DeviceController::class, 'rotateToken']);
            Route::put('/devices/{device_id}/configuration', [DeviceController::class, 'updateConfiguration']);
            Route::post('/crop-profiles', [CultivationController::class, 'storeCropProfile']);
            Route::post('/calibrations', [RecommendationController::class, 'storeCalibration']);

            Route::prefix('super-admin')->group(function () {
                // Dashboard Overview (Section 6)
                Route::get('/overview', [SuperAdminController::class, 'overview']);

                // Device Registry & Strict 1-to-N Ownership Assignment (Section 3)
                Route::get('/devices', [SuperAdminController::class, 'devices']);
                Route::get('/devices/{device_id}', [SuperAdminController::class, 'deviceDetail']);
                Route::patch('/devices/{device_id}', [SuperAdminController::class, 'updateDevice']);
                Route::post('/devices/{device_id}/assign', [SuperAdminController::class, 'assignDevice']);
                Route::post('/devices/{device_id}/unassign', [SuperAdminController::class, 'unassignDevice']);
                Route::post('/devices/{device_id}/reassign', [SuperAdminController::class, 'reassignDevice']);

                // API Integration Management (Section 3.4)
                Route::get('/api-integration', [SuperAdminController::class, 'apiIntegration']);

                // User Management CRUD & Detail (Section 4)
                Route::get('/users', [SuperAdminController::class, 'users']);
                Route::post('/users', [SuperAdminController::class, 'createUser']);
                Route::get('/users/{id}', [SuperAdminController::class, 'userDetail']);
                Route::patch('/users/{id}', [SuperAdminController::class, 'updateUser']);
                Route::post('/users/{id}/reset-password', [SuperAdminController::class, 'resetUserPassword']);
                Route::delete('/users/{id}', [SuperAdminController::class, 'deactivateUser']);

                // Advanced Data Management / Data Kebutuhan TA (Section 5)
                Route::get('/data-explorer', [SuperAdminController::class, 'dataExplorer']);
                Route::get('/research-analytics', [SuperAdminController::class, 'researchAnalytics']);
                Route::get('/datasets/export', [SuperAdminController::class, 'exportDataset']);

                // AI Intelligence & Model Laboratory (Blueprint V1 Section 10)
                Route::get('/ai/overview', [AiLabController::class, 'overview']);
                Route::get('/ai/datasets/{version}/preview', [AiLabController::class, 'previewDataset']);
                Route::post('/ai/datasets/generate', [AiLabController::class, 'generateSyntheticDataset']);
                Route::post('/ai/training/jobs', [AiLabController::class, 'startTrainingJob']);
                Route::post('/ai/models/{model_id}/{action}', [AiLabController::class, 'modelAction']);
                Route::post('/ai/run-sandbox', [AiLabController::class, 'runInferenceSandbox']);
                Route::get('/ai/evaluations/export', [AiLabController::class, 'exportEvaluations']);
            });

            // =========================================================================
            // AGRONEX AHEAD & APADES PERFORMANCE RESEARCH LAB (Super Admin Only)
            // =========================================================================
            Route::prefix('ahead')->group(function () {
                Route::get('/config', [AheadController::class, 'getConfig']);
                Route::post('/config', [AheadController::class, 'updateConfig']);
                Route::get('/status', [AheadController::class, 'status']);
                Route::get('/metrics', [AheadController::class, 'metrics']);
                Route::post('/enable', [AheadController::class, 'enable']);
                Route::post('/disable', [AheadController::class, 'disable']);
            });

            Route::prefix('research')->group(function () {
                Route::get('/experiments', [ResearchController::class, 'listExperiments']);
                Route::post('/experiments', [ResearchController::class, 'storeExperiment']);
                Route::get('/experiments/{id}', [ResearchController::class, 'showExperiment']);
                Route::post('/runs', [ResearchController::class, 'storeRun']);
                Route::get('/runs/{id}', [ResearchController::class, 'showRun']);
                Route::post('/communication-logs', [ResearchController::class, 'ingestCommunicationLogs']);
                Route::post('/network-metrics', [ResearchController::class, 'ingestNetworkMetrics']);
                Route::post('/algorithm-logs', [ResearchController::class, 'ingestAlgorithmLogs']);
                Route::get('/performance', [ResearchController::class, 'performance']);
                Route::get('/comparison', [ResearchController::class, 'comparison']);
                Route::get('/export', [ResearchController::class, 'exportDataset']);
            });

            // Backward-compatible /admin/* aliases
            Route::prefix('admin')->group(function () {
                Route::get('/users', [SuperAdminController::class, 'users']);
                Route::post('/users', [SuperAdminController::class, 'createUser']);
                Route::patch('/users/{id}', [SuperAdminController::class, 'updateUser']);
                Route::get('/data-explorer', [SuperAdminController::class, 'dataExplorer']);
                Route::get('/datasets/export', [SuperAdminController::class, 'exportDataset']);
                Route::get('/models', [AdminController::class, 'models']);
                Route::post('/models', [AdminController::class, 'storeModel']);
                Route::patch('/models/{model_code}', [AdminController::class, 'updateModel']);
                Route::get('/audit-logs', [AdminController::class, 'auditLogs']);
            });
        });
    });
});
