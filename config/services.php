<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'whatsapp' => [
        'provider' => env('WHATSAPP_PROVIDER', 'log'), // log | fonnte | wablas | meta_cloud | webhook
        'api_url' => env('WHATSAPP_API_URL', ''),
        'api_token' => env('WHATSAPP_API_TOKEN', ''),
        'phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID', ''),
        'webhook_secret' => env('WHATSAPP_WEBHOOK_SECRET', ''),
        'bot_number' => env('WHATSAPP_BOT_NUMBER', '+62 812-0000-MIVORA'),
    ],

    'ai_engine' => [
        'url' => env('MIVORA_AI_ENGINE_URL', 'http://127.0.0.1:8001'),
        'service_key' => env('MIVORA_AI_SERVICE_KEY', 'mivora-ai-internal-key-2026'),
        'python_bin' => env('MIVORA_PYTHON_BIN', 'C:\Users\user\AppData\Local\Python\pythoncore-3.14-64\python.exe'),
        'project_dir' => env('MIVORA_AI_PROJECT_DIR', 'c:\AGRONEX\minigree\mivora-ai'),
    ],

];
