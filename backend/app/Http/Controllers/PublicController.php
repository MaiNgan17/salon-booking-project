<?php

namespace App\Http\Controllers;

use App\Models\Salon;
use App\Models\Blog;
use App\Models\HairModel;
use Illuminate\Http\Request;

class PublicController extends Controller
{
    // 1. Trang chủ
    public function home()
    {
        $salons = Salon::where('status', 'active')
            ->withAvg('reviews', 'rating')
            ->withCount('reviews')
            ->latest()
            ->limit(8)
            ->get();

        $blogs = Blog::latest()
            ->limit(3)
            ->get();

        return response()->json([
            'salons' => $salons,
            'blogs' => $blogs
        ]);
    }

    // 2. Danh sách và tìm kiếm salon
    public function salons(Request $request)
    {
        $data = $request->validate([
            'keyword' => 'nullable|string|max:255',
            'district' => 'nullable|string|max:50',
            'salon_type' => 'nullable|in:nam,nu,unisex',
            'category' => 'nullable|string|max:50'
        ]);

        $query = Salon::query()
            ->where('status', 'active')
            ->withAvg('reviews', 'rating')
            ->withCount('reviews');

        // Tìm kiếm theo tên hoặc địa chỉ salon
        if (!empty($data['keyword'])) {
            $keyword = $data['keyword'];

            $query->where(function ($q) use ($keyword) {
                $q->where('name', 'like', "%{$keyword}%")
                    ->orWhere('address', 'like', "%{$keyword}%");
            });
        }

        // Lọc theo khu vực
        if (!empty($data['district'])) {
            $query->where('district', $data['district']);
        }

        // Lọc theo loại salon
        if (!empty($data['salon_type'])) {
            $query->where('salon_type', $data['salon_type']);
        }

        // Lọc theo danh mục dịch vụ
        if (!empty($data['category'])) {
            $query->whereHas(
                'services',
                function ($q) use ($data) {
                    $q->where('category', $data['category']);
                }
            );
        }

        return response()->json(
            $query->latest()->paginate(12)
        );
    }

    // 3. Chi tiết salon
    public function salonDetail($id)
    {
        $salon = Salon::where('status', 'active')
            ->with([
                'services',
                'stylists',
                'reviews.user:id,full_name'
            ])
            ->withAvg('reviews', 'rating')
            ->withCount('reviews')
            ->findOrFail($id);

        return response()->json($salon);
    }

    // 4. Thông tin chức năng tư vấn AI
    public function consultation()
    {
        return response()->json([
            'message' => 'Tư vấn kiểu tóc SalonBook',
            'csrf_token' => csrf_token(),
            'ai_available' => filled(
                config('services.openai.key')
            )
        ]);
    }

    // 5. Danh sách bài viết
    public function blogs()
    {
        $blogs = Blog::with('author:id,full_name')
            ->latest()
            ->paginate(12);

        return response()->json($blogs);
    }

    // 6. Chi tiết bài viết
    public function blogDetail($id)
    {
        $blog = Blog::with('author:id,full_name')
            ->findOrFail($id);

        return response()->json($blog);
    }

    // 7. Danh sách tin tuyển mẫu tóc
    public function hairModels()
    {
        $today = now('Asia/Ho_Chi_Minh')->toDateString();

        $hairModels = HairModel::with('salon:id,name,address')
            ->whereHas('salon', function ($query) {
                $query->where('status', 'active');
            })
            ->where('status', 'active')
            ->where(function ($query) use ($today) {
                $query->whereNull('deadline')
                    ->orWhereDate('deadline', '>=', $today);
            })
            ->latest()
            ->paginate(12);

        return response()->json($hairModels);
    }
}
