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
use App\Http\Controllers\AiConsultationController;
use App\Http\Controllers\BookingSupportController;
use App\Http\Controllers\RefundController;
use App\Http\Controllers\HairModelApplicationController;

/*
|--------------------------------------------------------------------------
| 1. GUEST
|--------------------------------------------------------------------------
*/

// F03 - Tư vấn kiểu tóc AI (Duyên - DY01..DY08). Bản chính thức: POST /api/consultation/ai (routes/api.php);
// route web này giữ để tương thích. Cả hai đều chạy session + CSRF và giới hạn lượt gọi "ai-consultation".
Route::post('/consultation/ai', [AiConsultationController::class, 'store'])
    ->middleware(['auth', 'role:customer', 'throttle:ai-consultation'])
    ->name('consultation.ai');

Route::controller(AiConsultationController::class)->group(function () {
    // DY07 - chế độ chọn dáng mặt thủ công khi AI lỗi
    Route::get('/consultation/suggestions', 'suggestions')->name('consultation.suggestions');
    // DY08 - lịch sử tư vấn của chính mình (user đăng nhập hoặc session guest)
    Route::get('/consultation/history', 'history')->name('consultation.history');
    Route::get('/consultation/{id}/image/{kind}', 'image')
        ->whereNumber('id')->whereIn('kind', ['uploaded', 'result'])
        ->name('consultation.image');
    Route::delete('/consultation/{id}', 'destroy')->whereNumber('id')->name('consultation.destroy');
});

// Khung giờ trống: khách vãng lai cũng xem được
Route::get('/booking/available-slots', [BookingSupportController::class, 'availableSlots'])
    ->name('booking.available-slots');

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

        // Đặt lịch - Hân Văn
        Route::get(
            '/booking',
            [BookingController::class, 'create']
        )->name('booking.create');

        Route::post(
            '/booking',
            [BookingController::class, 'store']
        )->name('booking.store');

        // Voucher khi đặt lịch
        Route::get('/booking/available-vouchers', [BookingSupportController::class, 'availableVouchers'])
            ->name('booking.available-vouchers');
        Route::post('/booking/voucher-preview', [BookingSupportController::class, 'previewVoucher'])
            ->name('booking.voucher-preview');

        // NG33 - Hoàn tiền (khách). Giữ đúng tên route + throttle của Ngân (tests/Feature/RefundServiceTest)
        Route::get('/my-bookings/{id}/refund', [RefundController::class, 'showCustomer'])
            ->whereNumber('id')->name('refunds.customer.show');
        Route::post('/my-bookings/{id}/refund', [RefundController::class, 'store'])
            ->whereNumber('id')
            ->middleware('throttle:10,1')
            ->name('refunds.customer.store');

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

                // DY13, DY14 - Ứng tuyển mẫu tóc (FormData có ảnh tóc)
                Route::post(
                    '/hair-models/{id}/apply',
                    'applyHairModel'
                )->whereNumber('id')->name('hair-models.apply');

                // Đã gỡ GET /my-hair-model-applications và DELETE /blogs/{id} (khách):
                // CustomerController không có myHairModelApplications() / destroyBlog() và không trang nào gọi.
                // Admin xóa blog vẫn dùng DELETE /admin/blogs/{id} (admin.blogs.destroy).

                // DY11 - Gửi bài viết
                Route::get(
                    '/my-hair-model-applications',
                    'myHairModelApplications'
                )->name('hair-models.my-applications');

                // DY11 - Gửi / xóa bài viết của chính mình
                Route::post(
                    '/blogs/submit',
                    'submitBlog'
                )->name('blogs.submit');

                Route::delete(
                    '/blogs/{id}',
                    'destroyBlog'
                )->whereNumber('id')->name('blogs.destroy');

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

        Route::get('/dashboard', 'dashboard')
            ->name('dashboard');

        Route::put('/salon', 'updateSalon')
            ->name('salon.update');

        // NG34 - Owner voucher management.
        Route::get('/vouchers', 'vouchers')->name('vouchers.index');
        Route::post('/vouchers', 'storeVoucher')->name('vouchers.store');
        Route::put('/vouchers/{id}', 'updateVoucher')->whereNumber('id')->name('vouchers.update');
        Route::patch('/vouchers/{id}/status', 'setVoucherStatus')->whereNumber('id')->name('vouchers.status');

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

        Route::get('/bookings', 'bookings')->name('bookings.index');
        Route::patch('/bookings/{id}/cash-paid', 'markCashPaid')
            ->whereNumber('id')->name('bookings.cash-paid');
        Route::patch('/services/{id}/availability', 'setServiceAvailability')
            ->whereNumber('id')->name('services.availability');
        Route::put('/stylists/{id}', 'updateStylist')
            ->whereNumber('id')->name('stylists.update');
        Route::patch('/stylists/{id}/schedule', 'updateStylistSchedule')
            ->whereNumber('id')->name('stylists.schedule');
        Route::delete('/stylists/{id}', 'destroyStylist')
            ->whereNumber('id')->name('stylists.destroy');

        // DY15 / BUG11 - Tuyển mẫu tóc: Owner đăng -> pending -> Admin duyệt
        Route::get('/hair-models', 'hairModels')
            ->name('hair-models.index');

        Route::post('/hair-models', 'storeHairModel')
            ->name('hair-models.store');

        Route::get('/hair-models/{id}/applications', 'hairModelApplications')
            ->whereNumber('id')->name('hair-models.applications');
        Route::patch('/applications/{id}/status', 'updateApplicationStatus')
            ->whereNumber('id')->name('applications.status');
        Route::post('/applications/{id}/booking', 'createBookingFromApplication')
            ->whereNumber('id')->name('applications.booking');
        Route::put('/hair-models/{id}', 'updateHairModel')
            ->whereNumber('id')->name('hair-models.update');

        Route::patch('/hair-models/{id}/close', 'closeHairModel')
            ->whereNumber('id')->name('hair-models.close');

        Route::delete('/hair-models/{id}', 'destroyHairModel')
            ->whereNumber('id')->name('hair-models.destroy');

        Route::patch('/hair-model-applications/{id}/status', 'updateHairModelApplication')
            ->whereNumber('id')->name('hair-model-applications.status');
    });

/*
| Ảnh tóc trong hồ sơ ứng tuyển: chỉ người gửi hồ sơ hoặc chủ salon của tin được xem
*/
Route::get('/hair-model-applications/{id}/photo', [HairModelApplicationController::class, 'photo'])
    ->whereNumber('id')
    ->middleware(['auth', 'role:customer,salon_owner'])
    ->name('hair-model-applications.photo');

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

        Route::get('/hair-models', 'hairModels')
            ->name('hair-models.index');

        Route::patch('/hair-models/{id}/status', 'moderateHairModel')
            ->whereNumber('id')->name('hair-models.status');

        Route::delete('/blogs/{id}', 'destroyBlog')
            ->name('blogs.destroy');

        Route::delete('/reviews/{id}', 'destroyReview')
            ->name('reviews.destroy');

        Route::get('/users', 'users')->name('users.index');
        Route::get('/salons', 'salons')->name('salons.index');
        Route::get('/bookings', 'bookings')->name('bookings.index');
        Route::get('/payments', 'payments')->name('payments.index');
        Route::get('/blogs', 'blogs')->name('blogs.index');
        Route::get('/reviews', 'reviews')->name('reviews.index');

        // Hoàn tiền (admin)
        Route::get('/refunds', [RefundController::class, 'indexAdmin'])->name('refunds.index');
        Route::get('/refunds/{id}', [RefundController::class, 'showAdmin'])
            ->whereNumber('id')->name('refunds.show');
        Route::post('/refunds/{id}/approve', [RefundController::class, 'approve'])
            ->whereNumber('id')
            ->middleware('throttle:10,1')
            ->name('refunds.approve');
        Route::post('/refunds/{id}/reject', [RefundController::class, 'reject'])
            ->whereNumber('id')
            ->middleware('throttle:10,1')
            ->name('refunds.reject');
    });

/*
|--------------------------------------------------------------------------
| TH10 - THÔNG BÁO KHÁCH HÀNG (Thông)
|--------------------------------------------------------------------------
| Khai báo trong routes/notifications.php. Đặt TRƯỚC fallback giao diện.
*/

require __DIR__ . '/notifications.php';

/*
|--------------------------------------------------------------------------
| 6. GIAO DIỆN (Frontend cùng origin)
|--------------------------------------------------------------------------
| Luôn đặt CUỐI file.
| Giữ nguyên cơ chế phục vụ Frontend của Phi.
*/

Route::fallback([FrontendController::class, 'show']);