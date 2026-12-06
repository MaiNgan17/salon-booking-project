<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Salon;
use App\Models\Booking;
use App\Models\Blog;
use App\Models\Review;
use App\Models\HairModel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminController extends Controller
{
    // 1. Dashboard quản trị hệ thống
    public function dashboard()
    {
        return response()->json([
            'total_users' => User::count(),

            'total_customers' => User::where(
                'role',
                'customer'
            )->count(),

            'total_salon_owners' => User::where(
                'role',
                'salon_owner'
            )->count(),

            'total_salons' => Salon::count(),

            'total_bookings' => Booking::count(),

            'pending_bookings' => Booking::where(
                'status',
                'pending'
            )->count(),

            'completed_bookings' => Booking::where(
                'status',
                'completed'
            )->count(),

            'total_reviews' => Review::count(),

            'total_blogs' => Blog::count(),

            'total_hair_models' => HairModel::count(),

            'users' => User::select(
                'id',
                'full_name',
                'email',
                'role',
                'status',
                'created_at'
            )->latest()->paginate(20)
        ]);
    }

    // 2. Khóa hoặc mở khóa tài khoản
    public function toggleUser(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $user = User::query()->lockForUpdate()->findOrFail($id);

            // Không cho phép tự khóa tài khoản quản trị.
            if ((int) $user->id === (int) $request->user()->id) {
                return response()->json([
                    'message' => 'Không thể tự khóa tài khoản.'
                ], 422);
            }

            if (!in_array($user->status, ['active', 'locked'], true)) {
                return response()->json([
                    'message' => 'Trạng thái tài khoản không hợp lệ.'
                ], 422);
            }

            $user->status = $user->status === 'active' ? 'locked' : 'active';
            $user->save();

            return response()->json([
                'message' => $user->status === 'locked'
                    ? 'Đã khóa tài khoản.'
                    : 'Đã mở khóa tài khoản.',
                'user' => $user
            ]);
        });
    }

    // 3. Cập nhật trạng thái salon
    public function updateSalonStatus(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:pending,active,locked'
        ]);

        return DB::transaction(function () use ($id, $data) {
            $salon = Salon::query()->lockForUpdate()->findOrFail($id);
            $salon->update(['status' => $data['status']]);

            return response()->json([
                'message' => 'Cập nhật trạng thái salon thành công.',
                'salon' => $salon
            ]);
        });
    }

    // 4. Kiểm duyệt tin tuyển mẫu tóc
    public function moderateHairModel(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:active,closed'
        ]);

        $hairModel = HairModel::findOrFail($id);

        $hairModel->update([
            'status' => $data['status']
        ]);

        return response()->json([
            'message' => 'Cập nhật trạng thái tin tuyển thành công.',
            'hair_model' => $hairModel
        ]);
    }

    // 5. Xóa bài viết
    public function destroyBlog($id)
    {
        $blog = Blog::findOrFail($id);

        $blog->delete();

        return response()->json([
            'message' => 'Xóa bài viết thành công.'
        ]);
    }

    // 6. Xóa đánh giá vi phạm
    public function destroyReview($id)
    {
        $review = Review::findOrFail($id);

        $review->delete();

        return response()->json([
            'message' => 'Xóa đánh giá thành công.'
        ]);
    }
}
