<?php

/*
| Phục vụ giao diện HTML/CSS/JS qua Laravel để frontend và backend chạy CÙNG ORIGIN
| (vd http://127.0.0.1:8000): dùng chung session đăng nhập, cookie và CSRF, không cần
| Live Server riêng. Nguồn giao diện duy nhất vẫn là thư mục gốc của repo (cha của backend/),
| nên mọi người tiếp tục sửa file ở đúng chỗ cũ, không phải copy sang backend/public.
*/

return [
    // Thư mục chứa index.html, css/, js/, images/... (mặc định: thư mục gốc repo)
    'path' => env('FRONTEND_PATH') ?: dirname(base_path()),

    // Chỉ những thư mục / đuôi file này được phục vụ; mọi thứ khác (backend/, .env, .md, .py...) trả 404
    'directories' => ['css', 'js', 'images', 'components', 'booking_update_assets'],

    'extensions' => [
        'html' => 'text/html; charset=UTF-8',
        'css' => 'text/css; charset=UTF-8',
        'js' => 'text/javascript; charset=UTF-8',
        'json' => 'application/json',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'gif' => 'image/gif',
        'svg' => 'image/svg+xml',
        'ico' => 'image/x-icon',
        'woff' => 'font/woff',
        'woff2' => 'font/woff2',
        'mp4' => 'video/mp4',
    ],
];
