<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\PublicController;
use App\Http\Controllers\BookingController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\SalonOwnerController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\FrontendController;

/*
|--------------------------------------------------------------------------
| 1. GUEST
|--------------------------------------------------------------------------
*/

Route::post(
    '/consultation/ai',
    [
        \App\Http\Controllers\AiConsultationController::class,
        'store'
    ]
)
    ->middleware('throttle:5,1')
    ->name('consultation.ai');

// CSRF token cho js/api.js: gọi trước request POST/PUT/PATCH/DELETE đầu tiên và sau khi đăng nhập
Route::get('/csrf-token', function () {
    return response()->json(['csrf_token' => csrf_token()]);
})->name('csrf.token');

Route::controller(PublicController::class)->group(function () {
    Route::get('/', 'home')->name('home');

    Route::get('/salons', 'salons')
        ->name('salons.index');

    Route::get('/salons/{id}', 'salonDetail')
        ->name('salons.show');

    Route::get('/consultation', 'consultation')
        ->name('consultation.index');

    Route::get('/blogs', 'blogs')
        ->name('blogs.index');

    Route::get('/blogs/{id}', 'blogDetail')
        ->name('blogs.show');

    Route::get('/hair-models', 'hairModels')
        ->name('hair-models.index');
});

/*
|--------------------------------------------------------------------------
| 2. AUTH
|--------------------------------------------------------------------------
*/

Route::middleware('guest')
    ->controller(AuthController::class)
    ->group(function () {

        Route::get('/login', 'showLogin')
            ->name('login');

        Route::post('/login', 'login')
            ->name('login.post');

        Route::get('/register', 'showRegister')
            ->name('register');

        Route::post('/register', 'register')
            ->name('register.post');

        Route::get('/forgot-password', 'showForgotForm')
            ->name('password.request');

        Route::post('/forgot-password', 'sendResetLink')
            ->name('password.email');

        Route::get('/reset-password/{token}', 'showResetForm')
            ->name('password.reset');

        Route::post('/reset-password', 'resetPassword')
            ->name('password.update');
    });

Route::post(
    '/logout',
    [AuthController::class, 'logout']
)
    ->middleware('auth')
    ->name('logout');

/*
|--------------------------------------------------------------------------
| 3. CUSTOMER
|--------------------------------------------------------------------------
*/

Route::middleware(['auth', 'role:customer'])
    ->group(function () {

        // Đặt lịch
        Route::get(
            '/booking',
            [BookingController::class, 'create']
        )->name('booking.create');

        Route::post(
            '/booking',
            [BookingController::class, 'store']
        )->name('booking.store');

        Route::get(
            '/my-bookings',
            [BookingController::class, 'index']
        )->name('bookings.index');

        Route::get(
            '/my-bookings/{id}',
            [BookingController::class, 'show']
        )->name('bookings.show');

        Route::post(
            '/my-bookings/{id}/cancel',
            [BookingController::class, 'cancel']
        )->name('bookings.cancel');

        // Thanh toán tiền mặt và VNPAY
        Route::controller(PaymentController::class)
            ->group(function () {

                Route::get(
                    '/my-bookings/{id}/payment',
                    'checkout'
                )->name('payments.checkout');

                Route::post(
                    '/my-bookings/{id}/cash',
                    'createCashPayment'
                )->name('payments.cash.create');

                Route::post(
                    '/my-bookings/{id}/vnpay',
                    'createVnpayPayment'
                )->name('payments.vnpay.create');
            });

        // Đánh giá, ứng tuyển, blog, hồ sơ
        Route::controller(CustomerController::class)
            ->group(function () {

                Route::post(
                    '/bookings/{id}/review',
                    'storeReview'
                )->name('reviews.store');

                Route::post(
                    '/hair-models/{id}/apply',
                    'applyHairModel'
                )->name('hair-models.apply');

                Route::post(
                    '/blogs/submit',
                    'submitBlog'
                )->name('blogs.submit');

                Route::get(
                    '/profile',
                    'profile'
                )->name('profile.index');

                Route::put(
                    '/profile',
                    'updateProfile'
                )->name('profile.update');

                Route::put(
                    '/profile/password',
                    'updatePassword'
                )->name('profile.password');
            });
    });

/*
|--------------------------------------------------------------------------
| CALLBACK / IPN VNPAY
|--------------------------------------------------------------------------
*/

Route::controller(PaymentController::class)
    ->group(function () {

        Route::get(
            '/payments/vnpay/return',
            'vnpayReturn'
        )->name('payments.vnpay.return');

        Route::get(
            '/payments/vnpay/ipn',
            'vnpayIpn'
        )->name('payments.vnpay.ipn');
    });

/*
|--------------------------------------------------------------------------
| 4. SALON OWNER
|--------------------------------------------------------------------------
*/

Route::prefix('owner')
    ->name('owner.')
    ->middleware(['auth', 'role:salon_owner'])
    ->controller(SalonOwnerController::class)
    ->group(function () {

        Route::get('/dashboard', 'dashboard')
            ->name('dashboard');

        Route::put('/salon', 'updateSalon')
            ->name('salon.update');

        Route::post('/services', 'storeService')
            ->name('services.store');

        Route::put('/services/{id}', 'updateService')
            ->name('services.update');

        Route::delete('/services/{id}', 'destroyService')
            ->name('services.destroy');

        Route::post('/stylists', 'storeStylist')
            ->name('stylists.store');

        Route::patch('/bookings/{id}/status', 'updateBookingStatus')
            ->name('bookings.status');

        Route::post('/hair-models', 'storeHairModel')
            ->name('hair-models.store');
    });

/*
|--------------------------------------------------------------------------
| 5. ADMIN
|--------------------------------------------------------------------------
*/

Route::prefix('admin')
    ->name('admin.')
    ->middleware(['auth', 'role:admin'])
    ->controller(AdminController::class)
    ->group(function () {

        Route::get('/dashboard', 'dashboard')
            ->name('dashboard');

        Route::patch('/users/{id}/toggle', 'toggleUser')
            ->name('users.toggle');

        Route::patch('/salons/{id}/status', 'updateSalonStatus')
            ->name('salons.status');

        Route::patch('/hair-models/{id}/status', 'moderateHairModel')
            ->name('hair-models.status');

        Route::delete('/blogs/{id}', 'destroyBlog')
            ->name('blogs.destroy');

        Route::delete('/reviews/{id}', 'destroyReview')
            ->name('reviews.destroy');
    });

/*
|--------------------------------------------------------------------------
| 6. GIAO DIỆN (frontend cùng origin)
|--------------------------------------------------------------------------
| Đặt CUỐI file. URL nào không khớp route phía trên (vd /products.html,
| /css/style.css, /images/salon-01.jpg) sẽ trả file giao diện từ thư mục gốc repo.
*/

Route::fallback([FrontendController::class, 'show']);
