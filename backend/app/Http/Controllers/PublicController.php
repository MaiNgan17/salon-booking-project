<?php

namespace App\Http\Controllers;

use App\Models\Salon;
use App\Models\Blog;
use App\Models\HairModel;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class PublicController extends Controller
{
    /** Khu vực có ô lọc riêng trên products.html; quận khác gom vào "khac" */
    private const MAIN_DISTRICTS = ['quan-1', 'quan-3', 'quan-5', 'quan-7', 'quan-10', 'binh-thanh'];

    private const PRICE_RANGES = [
        'under-100' => [null, 99999],
        '100-300' => [100000, 299999],
        '300-500' => [300000, 500000],
        'over-500' => [500001, null],
    ];

    // 1. Trang chủ
    // Trình duyệt mở "/" -> trả index.html (frontend cùng origin);
    // fetch có header Accept: application/json (js/api.js) -> trả JSON salon nổi bật + blog mới.
    public function home(Request $request)
    {
        if (! $request->expectsJson()) {
            $index = FrontendController::resolve('index.html');
            abort_if($index === null, 404);

            return FrontendController::respond($index);
        }

        $salons = $this->publicSalonQuery()
            ->with(['services:id,salon_id,name,category,price,duration'])
            ->withMin('services as min_price', 'price')
            ->orderByRaw('reviews_avg_rating IS NULL, reviews_avg_rating DESC')
            ->orderByDesc('reviews_count')
            ->limit(8)
            ->get();

        $blogs = Blog::with('author:id,full_name')
            ->latest()
            ->limit(3)
            ->get();

        return response()->json([
            'salons' => $salons,
            'blogs' => $blogs,
        ]);
    }

    // 2. Danh sách và tìm kiếm salon
    // Tham số (đều không bắt buộc, nhiều giá trị ngăn cách bằng dấu phẩy hoặc dạng mảng):
    //   keyword, district (quan-1,...,khac hoặc tên quận), salon_type (nam,nu,unisex),
    //   category (salon phải có TẤT CẢ nhóm dịch vụ đã chọn), price_range, min_price, max_price,
    //   rating_min, sort (newest|name|name-desc|rating-desc|price-asc|price-desc), page, per_page.
    public function salons(Request $request)
    {
        $data = $request->validate([
            'keyword' => 'nullable|string|max:255',
            'district' => 'nullable',
            'salon_type' => 'nullable',
            'category' => 'nullable',
            'price_range' => 'nullable|in:'.implode(',', array_keys(self::PRICE_RANGES)),
            'min_price' => 'nullable|numeric|min:0',
            'max_price' => 'nullable|numeric|min:0|gte:min_price',
            'rating_min' => 'nullable|numeric|min:0|max:5',
            'sort' => 'nullable|in:newest,name,name-desc,rating-desc,price-asc,price-desc',
            'per_page' => 'nullable|integer|min:1|max:50',
        ]);

        $districts = $this->listParam($data['district'] ?? null);
        $types = array_values(array_intersect($this->listParam($data['salon_type'] ?? null), ['nam', 'nu', 'unisex']));
        $categories = $this->listParam($data['category'] ?? null);

        // Khoảng giá: kết hợp mức giá có sẵn và ô nhập tự do
        [$min, $max] = self::PRICE_RANGES[$data['price_range'] ?? ''] ?? [null, null];
        if (isset($data['min_price'])) {
            $min = max((float) $data['min_price'], (float) $min);
        }
        if (isset($data['max_price'])) {
            $max = $max === null ? (float) $data['max_price'] : min((float) $data['max_price'], (float) $max);
        }
        $hasPrice = $min !== null || $max !== null;

        // Dịch vụ "phù hợp" = đúng nhóm đã chọn và nằm trong khoảng giá
        $matchingService = function ($q) use ($categories, $min, $max) {
            if ($categories) {
                $q->whereIn('category', $categories);
            }
            if ($min !== null) {
                $q->where('price', '>=', $min);
            }
            if ($max !== null) {
                $q->where('price', '<=', $max);
            }
        };

        $query = $this->publicSalonQuery()
            ->with([
                'services:id,salon_id,name,category,price,duration',
                'stylists:id,salon_id,name,experience_years,avatar,available_hours',
            ])
            // Giá thấp nhất trong các dịch vụ phù hợp bộ lọc -> hiển thị "Giá chỉ từ" và sắp xếp theo giá
            ->withMin(['services as min_price' => $matchingService], 'price');

        // Tìm theo tên hoặc địa chỉ salon
        if (! empty($data['keyword'])) {
            $keyword = $data['keyword'];
            $query->where(function ($q) use ($keyword) {
                $q->where('name', 'like', "%{$keyword}%")
                    ->orWhere('address', 'like', "%{$keyword}%");
            });
        }

        // Khu vực: nhận mã (quan-1, khac) hoặc tên quận (Quận 1)
        if ($districts) {
            $names = Salon::query()->distinct()->pluck('district')
                ->filter(function ($name) use ($districts) {
                    $code = Str::slug($name);
                    $group = in_array($code, self::MAIN_DISTRICTS, true) ? $code : 'khac';

                    return in_array($name, $districts, true) || in_array($code, $districts, true) || in_array($group, $districts, true);
                })
                ->values()
                ->all();
            $query->whereIn('district', $names ?: ['__none__']);
        }

        // Đối tượng phục vụ
        if ($types) {
            $query->whereIn('salon_type', $types);
        }

        // Nhóm dịch vụ: salon phải cung cấp đủ mọi nhóm đã chọn
        foreach ($categories as $category) {
            $query->whereHas('services', fn ($q) => $q->where('category', $category));
        }

        // Có ít nhất một dịch vụ phù hợp nằm trong khoảng giá
        if ($hasPrice) {
            $query->whereHas('services', $matchingService);
        }

        // Điểm đánh giá trung bình tối thiểu (tính từ bảng reviews)
        if (! empty($data['rating_min'])) {
            $query->whereRaw(
                '(select avg(r.rating) from reviews r where r.salon_id = salons.id) >= ?',
                [(float) $data['rating_min']]
            );
        }

        match ($data['sort'] ?? 'newest') {
            'name' => $query->orderBy('name'),
            'name-desc' => $query->orderByDesc('name'),
            'rating-desc' => $query->orderByRaw('reviews_avg_rating IS NULL, reviews_avg_rating DESC')->orderByDesc('reviews_count'),
            'price-asc' => $query->orderByRaw('min_price IS NULL, min_price ASC'),
            'price-desc' => $query->orderByRaw('min_price IS NULL, min_price DESC'),
            default => $query->latest()->orderBy('id'),
        };

        return response()->json(
            $query->paginate($data['per_page'] ?? 12)->withQueryString()
        );
    }

    // 3. Chi tiết salon
    public function salonDetail($id)
    {
        $salon = $this->publicSalonQuery()
            ->with([
                'services' => fn ($q) => $q->orderBy('price'),
                'stylists',
                'reviews' => fn ($q) => $q->latest(),
                'reviews.user:id,full_name',
            ])
            ->withMin('services as min_price', 'price')
            ->find($id);

        if (! $salon) {
            return response()->json([
                'message' => 'Không tìm thấy salon hoặc salon chưa được duyệt hiển thị.',
            ], 404);
        }

        return response()->json($salon);
    }

    /** Salon công khai: chỉ salon đã được Admin duyệt (status = active), kèm điểm và số lượt đánh giá */
    private function publicSalonQuery()
    {
        return Salon::query()
            ->where('status', 'active')
            ->withAvg('reviews', 'rating')
            ->withCount('reviews');
    }

    /** "a,b" | ["a","b"] -> ["a","b"] */
    private function listParam($value): array
    {
        $items = is_array($value) ? $value : explode(',', (string) $value);

        return array_values(array_filter(array_map(fn ($v) => trim((string) $v), $items), fn ($v) => $v !== ''));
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
    public function blogs(Request $request)
    {
        $data = $request->validate([
            'keyword' => 'nullable|string|max:255',
            'per_page' => 'nullable|integer|min:1|max:50',
        ]);

        $query = Blog::with('author:id,full_name')->latest();

        if (! empty($data['keyword'])) {
            $keyword = $data['keyword'];
            $query->where(function ($q) use ($keyword) {
                $q->where('title', 'like', "%{$keyword}%")
                    ->orWhere('content', 'like', "%{$keyword}%");
            });
        }

        return response()->json(
            $query->paginate($data['per_page'] ?? 12)->withQueryString()
        );
    }

    // 6. Chi tiết bài viết
    public function blogDetail($id)
    {
        $blog = Blog::with('author:id,full_name')
            ->findOrFail($id);

        return response()->json($blog);
    }

// 7. Danh sách tin tuyển mẫu tóc
    public function hairModels(Request $request)
    {
        $today = now('Asia/Ho_Chi_Minh')->toDateString();
        $userId = $request->user()?->id;

        $query = HairModel::with('salon:id,name,address,district,image')
            ->withCount([
                'applications as approved_count' => fn ($q) => $q->where('status', 'approved'),
                'applications as total_applications_count',
            ])
            ->whereHas('salon', function ($q) {
                $q->where('status', 'active');
            })
            ->where('status', 'active')
            ->where(function ($q) use ($today) {
                $q->whereNull('deadline')
                    ->orWhereDate('deadline', '>=', $today);
            });

        if ($userId) {
            $query->with([
                'applications' => fn ($q) => $q->where('user_id', $userId)->select('id', 'hair_model_id', 'user_id', 'status'),
            ]);
        }

        $hairModels = $query->latest()->paginate(12)->withQueryString();

        $hairModels->getCollection()->transform(function ($item) use ($userId) {
            $remaining = $item->slots !== null
                ? max(0, (int) $item->slots - (int) $item->approved_count)
                : null;
            $myApp = $userId ? $item->applications->first() : null;

            $item->remaining_slots = $remaining;
            $item->is_full = $remaining !== null && $remaining <= 0;
            $item->has_applied = $myApp !== null;
            $item->my_application_status = $myApp?->status;
            unset($item->applications);

            return $item;
        });

        return response()->json($hairModels);
    }

}
