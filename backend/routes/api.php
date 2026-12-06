
<?php

use App\Http\Controllers\AiConsultationController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware(['auth:sanctum', 'role:customer,salon_owner,admin']);

// Tư vấn kiểu tóc bằng AI — tối đa 5 lượt / phút / địa chỉ IP để tránh lạm dụng chi phí API
Route::post('/consultation/ai', [AiConsultationController::class, 'store'])
    ->middleware('throttle:5,1')
    ->name('api.consultation.ai');
