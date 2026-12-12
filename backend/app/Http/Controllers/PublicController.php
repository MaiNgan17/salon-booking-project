<?php

namespace App\Http\Controllers;

use App\Models\Salon;
use App\Models\Blog;
use App\Models\HairModel;
use App\Models\Voucher;
use App\Services\HairConsultationAi;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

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
            ->with(['services' => fn ($q) => $this->activeServices($q)->select('id', 'salon_id', 'name', 'category', 'price', 'duration')])
            ->withMin(['services as min_price' => fn ($q) => $this->activeServices($q)], 'price')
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
            $this->activeServices($q);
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
                'services' => fn ($q) => $this->activeServices($q)->select('id', 'salon_id', 'name', 'category', 'price', 'duration'),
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
            $query->whereHas('services', fn ($q) => $this->activeServices($q)->where('category', $category));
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
                'services' => fn ($q) => $this->activeServices($q)->orderBy('price'),
                'stylists',
                'reviews' => fn ($q) => $q->latest(),
                'reviews.user:id,full_name',
            ])
            ->withMin(['services as min_price' => fn ($q) => $this->activeServices($q)], 'price')
            ->find($id);

        if (! $salon) {
            return response()->json([
                'message' => 'Không tìm thấy salon hoặc salon chưa được duyệt hiển thị.',
            ], 404);
        }

        // Ưu đãi công khai đang hiệu lực (voucher riêng của salon + voucher toàn hệ thống).
        // Dùng đúng điều kiện của BookingSupportController::availableVouchers để giá hiển thị khớp lúc đặt lịch.
        $salon->setAttribute('vouchers', $this->publicVouchers($salon->id));

        return response()->json($salon);
    }

    /** Dịch vụ đang mở bán (chủ salon có thể tạm ẩn dịch vụ: services.is_active = 0) */
    private function activeServices($query)
    {
        static $hasColumn = null;
        $hasColumn ??= Schema::hasColumn('services', 'is_active');

        return $hasColumn ? $query->where('services.is_active', true) : $query;
    }

    /** Voucher đang hiệu lực mà khách được xem: chỉ trả thông tin công khai, không trả lượt dùng */
    private function publicVouchers(int $salonId): array
    {
        $now = now();

        return Voucher::query()
            ->where('status', 'active')
            ->whereNotNull('starts_at')->where('starts_at', '<=', $now)
            ->whereNotNull('expires_at')->where('expires_at', '>', $now)
            ->where(fn ($q) => $q->whereNull('salon_id')->orWhere('salon_id', $salonId))
            ->where(fn ($q) => $q->whereNull('usage_limit')->orWhereColumn('used_count', '<', 'usage_limit'))
            ->orderBy('expires_at')
            ->get()
            ->map(fn (Voucher $v) => [
                'code' => $v->code,
                'name' => $v->name,
                'scope' => $v->salon_id ? 'salon' : 'system',
                'discount_type' => $v->discount_type,
                'discount_value' => (float) $v->discount_value,
                'max_discount' => $v->max_discount !== null ? (float) $v->max_discount : null,
                'min_order_value' => (float) $v->min_order_value,
                'expires_at' => $v->expires_at?->toIso8601String(),
            ])
            ->values()
            ->all();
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

    // 4. Thông tin chức năng tư vấn AI (tuvan.html đọc để bật/tắt nút & hiển thị chế độ thủ công)
    public function consultation()
    {
        return response()->json([
            'message' => 'Tư vấn kiểu tóc SalonBook',
            'csrf_token' => csrf_token(),
            'ai_available' => filled(config('services.openai.key')),
            'image_generation' => filled(config('services.openai.key')) && (bool) config('services.openai.generate_image'),
            'max_upload_kb' => AiConsultationController::MAX_UPLOAD_KB,
            'allowed_types' => ['jpg', 'jpeg', 'png', 'webp'],
            'face_shapes' => HairConsultationAi::FACE_SHAPES,
            'per_minute' => (int) config('services.openai.per_minute', 5),
        ])->header('Cache-Control', 'no-store');
    }

    // 5. Danh sách bài viết (DY09) - Laravel paginator
    //   keyword, topic, tag (hashtag không dấu #), salon_id, per_page, page
    public function blogs(Request $request)
    {
        $data = $request->validate([
            'keyword' => 'nullable|string|max:255',
            'topic' => ['nullable', Rule::in(Blog::TOPICS)],
            'tag' => 'nullable|string|max:50',
            'salon_id' => 'nullable|integer|min:1',
            'author' => 'nullable|in:me',
            'per_page' => 'nullable|integer|min:1|max:50',
        ]);

        $query = Blog::with(['author:id,full_name,role', 'salon:id,name,district,image,status'])
            ->latest()
            ->orderByDesc('id');

        if (! empty($data['keyword'])) {
            $keyword = $data['keyword'];
            $query->where(function ($q) use ($keyword) {
                $q->where('title', 'like', "%{$keyword}%")
                    ->orWhere('content', 'like', "%{$keyword}%");
            });
        }
        if (! empty($data['topic'])) {
            $query->where('topic', $data['topic']);
        }
        if (! empty($data['tag'])) {
            $tag = ltrim(trim($data['tag']), '#');
            $query->where('content', 'like', '%#'.str_replace(['%', '_'], ['\%', '\_'], $tag).'%');
        }
        if (! empty($data['salon_id'])) {
            $query->where('salon_id', $data['salon_id']);
        }
        if (($data['author'] ?? null) === 'me') {
            $query->where('author_id', $request->user()?->id ?? 0);
        }

        return response()->json(
            $query->paginate($data['per_page'] ?? 10)->withQueryString()
        );
    }

    // 6. Chi tiết bài viết (DY10)
    public function blogDetail($id)
    {
        $blog = ctype_digit((string) $id)
            ? Blog::with(['author:id,full_name,role', 'salon:id,name,district,image,status'])->find($id)
            : null;

        if (! $blog) {
            return response()->json([
                'message' => 'Không tìm thấy bài viết hoặc bài viết đã bị xóa.',
            ], 404);
        }

        return response()->json($blog);
    }

    // 7. Danh sách tin tuyển mẫu tóc (DY12)
    // Chỉ tin đã được Admin duyệt (open), còn hạn ứng tuyển và thuộc salon đang hoạt động.
    public function hairModels(Request $request)
    {
        $data = $request->validate([
            'salon_id' => 'nullable|integer|min:1',
            'keyword' => 'nullable|string|max:255',
            'per_page' => 'nullable|integer|min:1|max:50',
        ]);
        $userId = $request->user()?->id;

        $query = HairModel::query()
            ->publiclyVisible()
            ->with('salon:id,name,address,district,image,salon_type')
            ->withCount([
                'applications as approved_count' => fn ($q) => $q->where('status', 'approved'),
                'applications as total_applications_count',
            ])
            ->when($data['salon_id'] ?? null, fn ($q, $salonId) => $q->where('salon_id', $salonId))
            ->when($data['keyword'] ?? null, fn ($q, $kw) => $q->where(fn ($w) => $w
                ->where('title', 'like', "%{$kw}%")
                ->orWhere('service_name', 'like', "%{$kw}%")
                ->orWhere('requirement', 'like', "%{$kw}%")));

        if ($userId) {
            $query->with([
                'applications' => fn ($q) => $q->where('user_id', $userId)->select('id', 'hair_model_id', 'user_id', 'status'),
            ]);
        }

        $hairModels = $query->orderBy('deadline')->latest()->paginate($data['per_page'] ?? 12)->withQueryString();

        $hairModels->getCollection()->transform(function ($item) use ($userId) {
            $remaining = $item->slots !== null
                ? max(0, (int) $item->slots - (int) $item->approved_count)
                : null;
            $myApp = $userId ? $item->applications->first() : null;

            $item->remaining_slots = $remaining;
            $item->is_full = $remaining !== null && $remaining <= 0;
            $item->has_applied = $myApp !== null;
            $item->my_application_status = $myApp?->status;
            $item->makeHidden(['applications', 'reviewed_by', 'reject_reason']);

            return $item;
        });

        return response()->json($hairModels);
    }
}
