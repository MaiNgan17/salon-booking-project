<?php

namespace App\Services;

use App\Models\Salon;
use Illuminate\Support\Collection;

/**
 * DY06 - Ghép gợi ý kiểu tóc với salon & dịch vụ THẬT trong MySQL.
 * Điều kiện: salon đang hoạt động (status = active), phục vụ đúng đối tượng (nam/nữ/unisex)
 * và có dịch vụ thuộc nhóm phù hợp kiểu tóc (services.category). Ưu tiên điểm đánh giá cao, rồi giá thấp.
 */
class HairSalonMatcher
{
    /**
     * Gắn danh sách salon vào từng kiểu tóc gợi ý.
     *
     * @param  array  $styles  [['style_id' => ..., 'name' => ...], ...]
     * @param  string|null  $gender  nu | nam | null
     */
    public function attach(array $styles, ?string $gender, int $perStyle = 3): array
    {
        $cache = [];

        return array_map(function (array $style) use ($gender, $perStyle, &$cache) {
            $styleGender = HairConsultationAi::styleGender($style['style_id'] ?? '') ?? $gender;
            $category = HairConsultationAi::styleCategory($style['style_id'] ?? '');
            $key = "{$category}|{$styleGender}";
            $cache[$key] ??= $this->find($category, $styleGender, $perStyle);

            $style['salons'] = $cache[$key]->map(fn (array $s) => $s + [
                'booking_url' => 'product-detail.html?id='.$s['id'].'&from=tuvan'
                    .(($style['style_id'] ?? 'other') !== 'other' ? '&style='.urlencode($style['style_id']) : ''),
            ])->values()->all();

            return $style;
        }, $styles);
    }

    public function find(string $category, ?string $gender, int $limit = 3): Collection
    {
        // Kiểu tóc nam không gợi ý salon chỉ phục vụ nữ và ngược lại
        $excluded = match ($gender) {
            'nam' => 'nu',
            'nu' => 'nam',
            default => null,
        };

        return Salon::query()
            ->where('status', 'active')
            ->when($excluded, fn ($q) => $q->where('salon_type', '!=', $excluded))
            ->whereHas('services', fn ($q) => $q->where('category', $category))
            ->with(['services' => fn ($q) => $q->where('category', $category)->orderBy('price')])
            ->withAvg('reviews', 'rating')
            ->withCount('reviews')
            ->withMin(['services as match_price' => fn ($q) => $q->where('category', $category)], 'price')
            ->orderByRaw('reviews_avg_rating IS NULL, reviews_avg_rating DESC')
            ->orderBy('match_price')
            ->limit($limit)
            ->get()
            ->map(function (Salon $salon) {
                $service = $salon->services->first();

                return [
                    'id' => $salon->id,
                    'name' => $salon->name,
                    'district' => $salon->district,
                    'address' => $salon->address,
                    'image' => $salon->image,
                    'salon_type' => $salon->salon_type,
                    'rating' => $salon->reviews_avg_rating !== null ? round((float) $salon->reviews_avg_rating, 1) : null,
                    'reviews_count' => (int) $salon->reviews_count,
                    'service' => $service ? [
                        'id' => $service->id,
                        'name' => $service->name,
                        'price' => (float) $service->price,
                        'duration' => (int) $service->duration,
                    ] : null,
                ];
            });
    }
}
