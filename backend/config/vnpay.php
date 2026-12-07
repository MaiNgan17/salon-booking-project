<?php

return [
    'tmn_code' => env('VNPAY_TMN_CODE'),

    'hash_secret' => env('VNPAY_HASH_SECRET'),

    'url' => env(
        'VNPAY_URL',
        'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'
    ),

    'return_url' => env(
        'VNPAY_RETURN_URL',
        'http://127.0.0.1:8000/payments/vnpay/return'
    ),

    'ipn_url' => env('VNPAY_IPN_URL'),

    'query_url' => env(
        'VNPAY_QUERY_URL',
        'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction'
    ),

    'query_ip' => env('VNPAY_QUERY_IP', '127.0.0.1'),

    'query_timeout' => (int) env('VNPAY_QUERY_TIMEOUT', 15),

    'reconcile_enabled' => env('VNPAY_RECONCILE_ENABLED', false),

    'hold_minutes' => (int) env('VNPAY_HOLD_MINUTES', 30),

    'version' => '2.1.0',

    'currency' => 'VND',

    'locale' => 'vn',

    'timezone' => 'Asia/Ho_Chi_Minh',
];
