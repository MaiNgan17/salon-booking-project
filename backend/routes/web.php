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
use App\Http\Controllers\BookingSupportController;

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

// TH03 - CSRF Token cho Frontend API Client
Route::get('/csrf-token', function () {
    return response()->json([
        'csrf_token' => csrf_token()
    ])->header('Cache-Control', 'no-store');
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
| 2. AUTH - THÔNG
|--------------------------------------------------------------------------
*/

// TH04 - Kiểm tra Session và người dùng hiện tại
// Cho phép cả Guest và người đã đăng nhập kiểm tra
Route::get(
    '/auth/me',
    [AuthController::class, 'me']
)->name('auth.me');

// TH01, TH02, TH07
Route::middleware('guest')
    ->controller(AuthController::class)
    ->group(function () {

        // TH02 - Đăng nhập
        Route::get('/login', 'showLogin')
            ->name('login');

        Route::post('/login', 'login')
            ->name('login.post');

        // TH01 - Đăng ký
        Route::get('/register', 'showRegister')
            ->name('register');

        Route::post('/register', 'register')
            ->name('register.post');

        // TH07 - Quên mật khẩu
        Route::get('/forgot-password', 'showForgotForm')
            ->name('password.request');

        Route::post('/forgot-password', 'sendResetLink')
            ->name('password.email');

        // TH07 - Đặt lại mật khẩu
        Route::get('/reset-password/{token}', 'showResetForm')
            ->name('password.reset');

        Route::post('/reset-password', 'resetPassword')
            ->name('password.update');
    });

// TH06 - Đăng xuất và hủy Session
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
| TH05, TH13 - Chỉ Customer được truy cập
*/

Route::middleware(['auth', 'role:customer'])
    ->group(function () {
            // HV - Kiểm tra khung giờ còn trống
        Route::get(
            '/booking/available-slots',
            [BookingSupportController::class, 'availableSlots']
        )->name('booking.available-slots');

        // HV - Xem trước giá trị voucher
        Route::post(
            '/booking/voucher-preview',
            [BookingSupportController::class, 'previewVoucher']
        )->name('booking.voucher-preview');

        // Đặt lịch - Hân Văn
        Route::get(
            '/booking',
            [BookingController::class, 'create']
        )->name('booking.create');

        Route::post(
            '/booking',
            [BookingController::class, 'store']
        )->name('booking.store');

        // TH10 - Lịch sử đặt lịch
        Route::get(
            '/my-bookings',
            [BookingController::class, 'index']
        )->name('bookings.index');

        Route::get(
            '/my-bookings/{id}',
            [BookingController::class, 'show']
        )->name('bookings.show');

        // TH11 - Hủy lịch
        Route::post(
            '/my-bookings/{id}/cancel',
            [BookingController::class, 'cancel']
        )->name('bookings.cancel');

        // Thanh toán tiền mặt và VNPAY - Ngân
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

                // TH12 - Đánh giá Salon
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

                // TH08 - Xem thông tin cá nhân
                Route::get(
                    '/profile',
                    'profile'
                )->name('profile.index');

                // TH08 - Cập nhật thông tin cá nhân
                Route::put(
                    '/profile',
                    'updateProfile'
                )->name('profile.update');

                // TH09 - Đổi mật khẩu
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
| Giữ nguyên nghiệp vụ thanh toán của Ngân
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
| TH05, TH13 - Chỉ Salon Owner được truy cập
*/

Route::prefix('owner')
    ->name('owner.')
    ->middleware(['auth', 'role:salon_owner'])
    ->controller(SalonOwnerController::class)
    ->group(function () {

        // MY01 - MY02: Dashboard
        Route::get('/dashboard', 'dashboard')
            ->name('dashboard');

        // MY10: Danh sách lịch hẹn
        Route::get('/bookings', 'bookings')
            ->name('bookings.index');

        // MY03: Salon
        Route::put('/salon', 'updateSalon')
            ->name('salon.update');

        // MY04 - MY06: Dịch vụ
        Route::post('/services', 'storeService')
            ->name('services.store');

        Route::put('/services/{id}', 'updateService')
            ->name('services.update');

        Route::delete('/services/{id}', 'destroyService')
            ->name('services.destroy');

        // MY07 - MY09: Stylist
        Route::post('/stylists', 'storeStylist')
            ->name('stylists.store');

        Route::put('/stylists/{id}', 'updateStylist')
            ->name('stylists.update');

        Route::patch('/stylists/{id}/schedule', 'updateStylistSchedule')
            ->name('stylists.schedule');

        Route::delete('/stylists/{id}', 'destroyStylist')
            ->name('stylists.destroy');

        // MY11 - MY13: Lịch hẹn và tiền mặt
        Route::patch('/bookings/{id}/status', 'updateBookingStatus')
            ->name('bookings.status');

        Route::patch('/bookings/{id}/cash-paid', 'markCashPaid')
            ->name('bookings.cash-paid');

        // MY14 - MY15: Tuyển mẫu
        Route::get('/hair-models', 'hairModels')
            ->name('hair-models.index');

        Route::post('/hair-models', 'storeHairModel')
            ->name('hair-models.store');

        Route::get('/hair-models/{id}/applications', 'hairModelApplications')
            ->name('hair-models.applications');

        Route::patch('/applications/{id}/status', 'updateApplicationStatus')
            ->name('applications.status');
    });

/*
|--------------------------------------------------------------------------
| 5. ADMIN
|--------------------------------------------------------------------------
| TH05, TH13 - Chỉ Admin được truy cập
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
| 6. GIAO DIỆN (Frontend cùng origin)
|--------------------------------------------------------------------------
| Luôn đặt CUỐI file.
| Giữ nguyên cơ chế phục vụ Frontend của Phi.
*/

Route::fallback([FrontendController::class, 'show']);
