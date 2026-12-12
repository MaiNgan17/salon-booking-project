<?php

use App\Http\Controllers\AiConsultationController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware(['auth:sanctum', 'role:customer,salon_owner,admin']);

// F03 - Tư vấn kiểu tóc bằng AI (DY01..DY08).
// Chạy nhóm middleware "web" để dùng chung Laravel session cookie (lưu lịch sử đúng user) và kiểm tra CSRF.
// Giới hạn AI_CONSULT_PER_MINUTE lượt / phút / tài khoản (hoặc IP với Guest) - xem AppServiceProvider.
Route::post('/consultation/ai', [AiConsultationController::class, 'store'])
    ->middleware(['web', 'auth', 'role:customer', 'throttle:ai-consultation'])
    ->name('api.consultation.ai');
