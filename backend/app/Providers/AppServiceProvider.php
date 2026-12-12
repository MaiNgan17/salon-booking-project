<?php

namespace App\Providers;

use App\Models\Booking;
use App\Models\Payment;
use App\Observers\BookingObserver;
use App\Observers\PaymentObserver;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // NG33 - Refund Demo binding.
        if ($this->app->environment('refund-demo')) {
            \App\Services\RefundDemo::assertSafe();

            $this->app->bind(
                \App\Services\VnpayRefundService::class,
                \App\Services\DemoRefundGateway::class
            );

            config([
                'vnpay.tmn_code' => '',
                'vnpay.hash_secret' => '',
                'vnpay.reconcile_enabled' => false,
            ]);

            \Illuminate\Support\Facades\Http::preventStrayRequests();
        }


        // TH10 - Customer Notification System
        Booking::observe(BookingObserver::class);
        Payment::observe(PaymentObserver::class);
        // DY07 - Giới hạn lượt gọi tư vấn AI (chống lạm dụng chi phí API).
        // Trả JSON 429 có code để Frontend hiển thị đúng thông báo "quá giới hạn lượt gọi".
        RateLimiter::for('ai-consultation', function (Request $request) {
            return Limit::perMinute(max(1, (int) config('services.openai.per_minute', 5)))
                ->by($request->user()?->id ? 'user:'.$request->user()->id : 'ip:'.$request->ip())
                ->response(fn (Request $request, array $headers) => response()->json([
                    'code' => 'too_many_requests',
                    'message' => 'Bạn đã dùng hết lượt tư vấn AI trong 1 phút. Vui lòng đợi '.($headers['Retry-After'] ?? 60).' giây rồi thử lại.',
                    'fallback' => true,
                ], 429, $headers));
        });
    }
}