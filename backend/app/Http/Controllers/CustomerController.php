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
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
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

    // 2. Ứng tuyển làm mẫu tóc (F04 - DY13, DY14)
    //    FormData: full_name, phone, email, hair_photo (ảnh tóc hiện tại), note (tuỳ chọn)
    public function applyHairModel(Request $request, $id)
    {
        $data = $request->validate([
            'full_name' => ['required', 'string', 'min:2', 'max:100'],
            'phone' => ['required', 'string', 'regex:/^(0|\+84)(3|5|7|8|9)\d{8}$/'],
            'email' => ['required', 'email', 'max:255'],
            'hair_photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'max:5120'],
            'note' => ['nullable', 'string', 'max:500'],
        ], [
            'full_name.required' => 'Vui lòng nhập họ tên.',
            'full_name.min' => 'Họ tên tối thiểu 2 ký tự.',
            'full_name.max' => 'Họ tên tối đa 100 ký tự.',
            'phone.required' => 'Vui lòng nhập số điện thoại.',
            'phone.regex' => 'Số điện thoại không hợp lệ (VD: 0912345678).',
            'email.required' => 'Vui lòng nhập email.',
            'email.email' => 'Email không hợp lệ.',
            'hair_photo.required' => 'Vui lòng tải ảnh tình trạng tóc hiện tại.',
            'hair_photo.file' => 'Ảnh tóc không hợp lệ.',
            'hair_photo.mimes' => 'Ảnh tóc chỉ nhận JPG, JPEG, PNG hoặc WEBP.',
            'hair_photo.mimetypes' => 'Ảnh tóc chỉ nhận JPG, JPEG, PNG hoặc WEBP.',
            'hair_photo.max' => 'Ảnh tóc tối đa 5MB.',
            'note.max' => 'Ghi chú tối đa 500 ký tự.',
        ]);

        $userId = $request->user()->id;
        $hairModel = HairModel::with('salon:id,status')->find($id);

        if (! $hairModel) {
            return response()->json(['message' => 'Không tìm thấy tin tuyển mẫu.'], 404);
        }

        // Kiểm tra nhanh trước khi lưu ảnh (kiểm tra lại trong transaction bên dưới)
        if ($error = $this->hairModelApplyError($hairModel, $userId)) {
            return response()->json($error, 422);
        }

        // Ảnh tóc lưu ổ private, chỉ chủ hồ sơ và chủ salon xem qua route có kiểm tra quyền
        $photoPath = $request->file('hair_photo')->store('hair-model-applications/'.now()->format('Y/m'), 'local');

        try {
            $result = DB::transaction(function () use ($hairModel, $userId, $data, $photoPath) {
                $locked = HairModel::with('salon:id,status')->lockForUpdate()->findOrFail($hairModel->id);

                if ($error = $this->hairModelApplyError($locked, $userId)) {
                    return [$error, 422];
                }

                $application = HairModelApplication::create([
                    'hair_model_id' => $locked->id,
                    'user_id' => $userId,
                    'full_name' => trim($data['full_name']),
                    'phone' => preg_replace('/\s+/', '', $data['phone']),
                    'email' => strtolower(trim($data['email'])),
                    'hair_photo' => $photoPath,
                    'note' => isset($data['note']) ? trim($data['note']) : null,
                    'status' => 'pending',
                ]);

                return [[
                    'message' => 'Ứng tuyển thành công. Salon sẽ liên hệ với bạn nếu hồ sơ được chọn.',
                    'application' => $application,
                ], 201];
            });
        } catch (UniqueConstraintViolationException) {
            // Hai request gửi cùng lúc: ràng buộc unique(hair_model_id, user_id) ở CSDL chặn bản ghi thứ 2
            $result = [['code' => 'duplicate_application', 'message' => 'Bạn đã ứng tuyển tin này rồi.'], 422];
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($photoPath);
            throw $e;
        }

        [$body, $status] = $result;
        if ($status !== 201) {
            Storage::disk('local')->delete($photoPath);
        }

        return response()->json($body, $status);
    }

    /** DY14 - lý do không được ứng tuyển: tin chưa duyệt / bị từ chối / đóng / hết hạn / đủ người / trùng */
    private function hairModelApplyError(HairModel $hairModel, int $userId): ?array
    {
        if ($reason = $hairModel->applyBlockReason()) {
            return ['code' => 'hair_model_unavailable', 'message' => $reason];
        }

        if (HairModelApplication::where('hair_model_id', $hairModel->id)->where('user_id', $userId)->exists()) {
            return ['code' => 'duplicate_application', 'message' => 'Bạn đã ứng tuyển tin này rồi.'];
        }

        if ($hairModel->slots !== null
            && $hairModel->applications()->where('status', 'approved')->count() >= $hairModel->slots) {
            return ['code' => 'hair_model_full', 'message' => 'Tin tuyển mẫu đã đủ số lượng.'];
        }

        return null;
    }

    // 2b. Hồ sơ tuyển mẫu của tôi
    public function myHairModelApplications(Request $request)
    {
        $applications = HairModelApplication::with([
            'hairModel:id,salon_id,title,service_name,deadline,status',
            'hairModel.salon:id,name,district',
        ])
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(20);

        return response()->json($applications)->header('Cache-Control', 'no-store');
    }

    // 3. Gửi bài viết (DY11) - FormData: title?, content, topic, salon_id?, image? (file)
    public function submitBlog(Request $request)
    {
        $data = $request->validate([
            'title' => 'nullable|string|max:100',
            'content' => 'required|string|min:10|max:5000',
            'topic' => ['required', Rule::in(Blog::TOPICS)],
            'salon_id' => ['nullable', 'integer', Rule::exists('salons', 'id')->where('status', 'active')],
            'image' => 'nullable|file|mimes:jpg,jpeg,png,webp|mimetypes:image/jpeg,image/png,image/webp|max:5120',
        ], [
            'title.max' => 'Tiêu đề tối đa 100 ký tự.',
            'content.required' => 'Vui lòng nhập nội dung bài viết.',
            'content.min' => 'Nội dung cần ít nhất 10 ký tự.',
            'content.max' => 'Nội dung tối đa 5.000 ký tự.',
            'topic.required' => 'Vui lòng chọn chủ đề.',
            'topic.in' => 'Chủ đề không hợp lệ.',
            'salon_id.exists' => 'Salon được gắn không tồn tại hoặc chưa hoạt động.',
            'image.mimes' => 'Ảnh chỉ nhận JPG, JPEG, PNG hoặc WEBP.',
            'image.mimetypes' => 'Ảnh chỉ nhận JPG, JPEG, PNG hoặc WEBP.',
            'image.max' => 'Ảnh tối đa 5MB.',
        ]);

        $content = trim($data['content']);
        $title = trim((string) ($data['title'] ?? ''));

        // Ảnh bài viết là nội dung công khai -> ổ public (cần php artisan storage:link)
        $imagePath = $request->hasFile('image')
            ? $request->file('image')->store('blogs/'.now()->format('Y/m'), 'public')
            : null;

        try {
            $blog = Blog::create([
                'author_id' => $request->user()->id,
                // Cột title bắt buộc trong CSDL: bài ngắn không có tiêu đề -> lấy đoạn đầu nội dung
                'title' => $title !== '' ? $title : Str::limit(preg_replace('/\s+/', ' ', $content), 80, '…'),
                'content' => $content,
                'image' => $imagePath,
                'topic' => $data['topic'],
                'salon_id' => $data['salon_id'] ?? null,
            ]);
        } catch (\Throwable $e) {
            if ($imagePath) {
                Storage::disk('public')->delete($imagePath);
            }
            throw $e;
        }

        $blog->load(['author:id,full_name,role', 'salon:id,name,district,image,status']);
        $blog->setAttribute('has_custom_title', $title !== '');

        return response()->json([
            'message' => 'Đăng bài thành công.',
            'blog' => $blog,
        ], 201);
    }

    // 3b. Xóa bài viết của chính mình
    public function destroyBlog(Request $request, $id)
    {
        $blog = Blog::find($id);
        if (! $blog) {
            return response()->json(['message' => 'Không tìm thấy bài viết.'], 404);
        }
        if ((int) $blog->author_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Bạn chỉ được xóa bài viết của chính mình.'], 403);
        }

        if ($blog->image && Str::startsWith($blog->image, 'blogs/')) {
            Storage::disk('public')->delete($blog->image);
        }
        $blog->delete();

        return response()->json(['message' => 'Đã xóa bài viết.']);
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
