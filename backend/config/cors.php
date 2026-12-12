<?php

// Frontend chạy CÙNG ORIGIN với Laravel (session cookie + CSRF), nên mặc định không mở CORS cho origin nào.
// Chỉ khi thật sự cần (vd. demo trên GitHub Pages) mới khai báo FRONTEND_ORIGINS trong .env.
return [
    'paths' => ['api/*'],
    'allowed_methods' => ['GET', 'POST', 'OPTIONS'],
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(',', (string) env('FRONTEND_ORIGINS', ''))))),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 3600,
    'supports_credentials' => false,
];
