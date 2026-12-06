<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use App\Models\Review;
use App\Models\HairModel;
use App\Models\HairModelApplication;
use App\Models\Blog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CustomerController extends Controller
{
    // 1. Gửi đánh giá salon
    public function storeReview(Request $request, $id)
    {
        $data = $request->validate([
            'rating' => 'required|integer|min:1|max:5',
            'comment' => 'nullable|string|max:2000'
        ]);

        return DB::transaction(function () use ($request, $id, $data) {

            $booking = Booking::where(
                'user_id',
                $request->user()->id
            )
                ->lockForUpdate()
                ->findOrFail($id);

            // Chỉ đánh giá lịch hẹn đã hoàn thành
            if ($booking->status !== 'completed') {
                return response()->json([
                    'message' => 'Chỉ được đánh giá lịch hẹn đã hoàn thành.'
                ], 422);
            }

            // Mỗi Booking chỉ được đánh giá một lần
            if (Review::where('booking_id', $booking->id)->exists()) {
                return response()->json([
                    'message' => 'Lịch hẹn này đã được đánh giá.'
                ], 422);
            }

            $review = Review::create([
                'user_id' => $request->user()->id,
                'salon_id' => $booking->salon_id,
                'booking_id' => $booking->id,
                'rating' => $data['rating'],
                'comment' => $data['comment'] ?? null
            ]);

            return response()->json([
                'message' => 'Gửi đánh giá thành công.',
                'review' => $review
            ], 201);
        });
    }

    // 2. Ứng tuyển làm mẫu tóc
    public function applyHairModel(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {

            $hairModel = HairModel::whereHas('salon', fn ($query) => $query->where('status', 'active'))
                ->lockForUpdate()
                ->findOrFail($id);

            // Kiểm tra trạng thái tin tuyển
            if ($hairModel->status !== 'active') {
                return response()->json([
                    'message' => 'Tin tuyển mẫu đã đóng.'
                ], 422);
            }

            // Kiểm tra thời hạn ứng tuyển
            if (
                $hairModel->deadline &&
                $hairModel->deadline->format('Y-m-d')
                    < now('Asia/Ho_Chi_Minh')->toDateString()
            ) {
                return response()->json([
                    'message' => 'Tin tuyển mẫu đã hết hạn.'
                ], 422);
            }

            // Kiểm tra ứng tuyển trùng
            $exists = HairModelApplication::where(
                'hair_model_id',
                $hairModel->id
            )
                ->where('user_id', $request->user()->id)
                ->exists();
