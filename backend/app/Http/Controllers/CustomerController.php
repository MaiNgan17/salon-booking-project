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
                  if ($exists) {
                return response()->json([
                    'message' => 'Bạn đã ứng tuyển tin này.'
                ], 422);
            }

            // Kiểm tra số lượng mẫu đã được duyệt
            if (
                $hairModel->slots !== null &&
                $hairModel->applications()
                    ->where('status', 'approved')
                    ->count() >= $hairModel->slots
            ) {
                return response()->json([
                    'message' => 'Tin tuyển mẫu đã đủ số lượng.'
                ], 422);
            }

            $application = HairModelApplication::create([
                'hair_model_id' => $hairModel->id,
                'user_id' => $request->user()->id,
                'status' => 'pending'
            ]);

            return response()->json([
                'message' => 'Ứng tuyển thành công.',
                'application' => $application
            ], 201);
        });
    }

    // 3. Gửi bài viết
    public function submitBlog(Request $request)
    {
        $data = $request->validate([
            'title' => 'required|string|min:5|max:255',
            'content' => 'required|string|min:20|max:20000',
            'image' => 'nullable|string|max:500',
        ], [
            'title.required' => 'Vui lòng nhập tiêu đề bài viết.',
            'title.min' => 'Tiêu đề bài viết tối thiểu 5 ký tự.',
            'title.max' => 'Tiêu đề tối đa 255 ký tự.',
            'content.required' => 'Vui lòng nhập nội dung bài viết.',
            'content.min' => 'Nội dung bài viết tối thiểu 20 ký tự.',
            'content.max' => 'Nội dung bài viết tối đa 20.000 ký tự.',
        ]);

        $blog = Blog::create([
            'author_id' => $request->user()->id,
            'title' => trim($data['title']),
            'content' => trim($data['content']),
            'image' => $data['image'] ?? null,
        ]);

        $blog->load('author:id,full_name');

        return response()->json([
            'message' => 'Tạo bài viết thành công.',
            'blog' => $blog
        ], 201);
    }

    // 4. Xem thông tin cá nhân
    public function profile(Request $request)
    {
        return response()->json([
            'user' => $this->profileData($request->user())
        ])->header('Cache-Control', 'no-store');
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'full_name' => 'required|string|max:255',
            'email' => [
                'required',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($user->id)
            ],
            'phone' => 'nullable|string|max:20',
            'birth_date' => 'sometimes|nullable|date_format:Y-m-d|before_or_equal:today',
            'gender' => 'sometimes|nullable|in:female,male,other,undisclosed',
            'avatar' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048'
        ]);

        if ($data['email'] !== $user->email) {
            $user->email_verified_at = null;
        }

        $oldAvatar = $user->avatar_path;
        $newAvatar = null;

        if ($request->hasFile('avatar')) {
            $newAvatar = $request->file('avatar')
                ->store('avatars', 'public');

            if (!$newAvatar) {
                return response()->json([
                    'message' => 'Không thể lưu ảnh đại diện.'
                ], 500);
            }

            $data['avatar_path'] = $newAvatar;
        }

        unset($data['avatar']);

        try {
            $user->fill($data);
            $user->save();
        } catch (\Throwable $e) {
            if ($newAvatar) {
                \Illuminate\Support\Facades\Storage::disk('public')
                    ->delete($newAvatar);
            }

            throw $e;
        }

        if ($newAvatar && $oldAvatar) {
            \Illuminate\Support\Facades\Storage::disk('public')
                ->delete($oldAvatar);
        }

        return response()->json([
            'message' => 'Cập nhật thông tin thành công.',
            'user' => $this->profileData($user->fresh())
        ])->header('Cache-Control', 'no-store');
    }

    private function profileData($user): array
    {
        return [
            'id' => $user->id,
            'full_name' => $user->full_name,
            'email' => $user->email,
            'phone' => $user->phone,
            'role' => $user->role,
            'status' => $user->status,
            'birth_date' => $user->birth_date?->format('Y-m-d'),
            'gender' => $user->gender,
            'avatar_url' => $user->avatar_path
                ? asset('storage/' . $user->avatar_path)
                : null
        ];
    }

    // TH09 - Doi mat khau
public function updatePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|max:72|confirmed|different:current_password'
        ]);

        $user = $request->user();

        if (!Hash::check(
            $data['current_password'],
            $user->password_hash
        )) {
            return response()->json([
                'message' => 'Mật khẩu hiện tại không chính xác.'
            ], 422);
        }

        $user->update([
            'password_hash' => Hash::make($data['password'])
        ]);

        $request->session()->regenerate();

        return response()->json([
            'message' => 'Đổi mật khẩu thành công.'
        ]);
    }
}
