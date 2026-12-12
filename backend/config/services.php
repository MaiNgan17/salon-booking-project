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

    /*
    | AI tư vấn kiểu tóc (OpenAI) - DY01: phân tích ảnh chân dung + ghép kiểu tóc lên khuôn mặt thật.
    | API key chỉ đặt ở .env phía máy chủ, KHÔNG bao giờ đưa vào JavaScript, response hay log.
    */
    'openai' => [
        'key' => env('OPENAI_API_KEY'),
        'base_url' => env('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
        'model' => env('OPENAI_MODEL', 'gpt-4o-mini'),
        'timeout' => (int) env('OPENAI_TIMEOUT', 45),

        // Ghép kiểu tóc lên ảnh gốc qua POST /v1/images/edits
        'generate_image' => filter_var(env('OPENAI_ENABLE_IMAGE_GEN', env('AI_GENERATE_IMAGE', false)), FILTER_VALIDATE_BOOL),
        'image_model' => env('OPENAI_IMAGE_MODEL', 'gpt-image-1.5'),
        'image_quality' => env('OPENAI_IMAGE_QUALITY', 'low'),          // low | medium | high
        'image_size' => env('OPENAI_IMAGE_SIZE', '1536x1024'),
        'image_format' => env('OPENAI_IMAGE_FORMAT', 'jpeg'),           // jpeg | png | webp
        'input_fidelity' => env('OPENAI_INPUT_FIDELITY', 'high'),       // high: giữ nét mặt thật
        'image_timeout' => (int) env('OPENAI_IMAGE_TIMEOUT', 120),

        // Số lượt tư vấn AI tối đa mỗi phút cho một tài khoản / IP
        'per_minute' => (int) env('AI_CONSULT_PER_MINUTE', 5),
    ],

];
