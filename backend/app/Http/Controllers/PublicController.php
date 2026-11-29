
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
        $salons = Salon::withAvg('reviews', 'rating')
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
            ->withAvg('reviews', 'rating')
            ->withCount('reviews');

        if (!empty($data['keyword'])) {
            $keyword = $data['keyword'];

            $query->where(function ($q) use ($keyword) {
                $q->where('name', 'like', "%{$keyword}%")
                    ->orWhere('address', 'like', "%{$keyword}%");
            });
        }

        if (!empty($data['district'])) {
            $query->where('district', $data['district']);
        }

        if (!empty($data['salon_type'])) {
            $query->where('salon_type', $data['salon_type']);
        }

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
        $salon = Salon::with([
            'services',
            'stylists',
            'reviews.user:id,full_name'
        ])
            ->withAvg('reviews', 'rating')
            ->withCount('reviews')
            ->findOrFail($id);

        return response()->json($salon);
    }

    // 4. Thông tin chức năng tư vấn
    public function consultation()
    {
        return response()->json([
            'message' => 'Tư vấn kiểu tóc SalonBook',
            'csrf_token' => csrf_token(),
            'ai_available' => false
        ]);
    }

    // 5. Tiếp nhận yêu cầu AI
    public function askAi(Request $request)
    {
        $request->validate([
            'question' => 'nullable|string|max:2000',
            'image' => 'nullable|image|mimes:jpg,jpeg,png|max:5120'
        ]);

        return response()->json([
            'message' => 'Dịch vụ AI chưa được tích hợp tại Back-end.'
        ], 501);
    }

    // 6. Danh sách bài viết
    public function blogs()
    {
        $blogs = Blog::with('author:id,full_name')
            ->latest()
            ->paginate(12);

        return response()->json($blogs);
    }

    // 7. Chi tiết bài viết
    public function blogDetail($id)
    {
        $blog = Blog::with('author:id,full_name')
            ->findOrFail($id);

        return response()->json($blog);
    }

    // 8. Danh sách tin tuyển mẫu tóc
    public function hairModels()
    {
        $today = now('Asia/Ho_Chi_Minh')->toDateString();

        $hairModels = HairModel::with('salon:id,name,address')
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
