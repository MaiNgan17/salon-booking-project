<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use App\Models\Salon;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\Voucher;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class BookingSupportController extends Controller
{
    private const TIMEZONE = 'Asia/Ho_Chi_Minh';

    /**
     * GET /booking/available-slots
     *
     * Query parameters:
     * salon_id, stylist_id, date, service_ids=1,2,3
     *
     * Returns only start times that are valid for the combined service duration,
     * salon opening hours and active Booking intervals.
     */
    public function availableSlots(Request $request)
    {
        $serviceIds = $request->query('service_ids', []);

        // js/api.js serializes query arrays as comma-separated values.
        if (is_string($serviceIds)) {
            $serviceIds = array_values(array_filter(
                array_map('trim', explode(',', $serviceIds)),
                static fn ($value) => $value !== ''
            ));
        }

        $data = validator([
            'salon_id' => $request->query('salon_id'),
            'stylist_id' => $request->query('stylist_id'),
            'date' => $request->query('date'),
            'service_ids' => $serviceIds,
        ], [
            'salon_id' => 'required|integer|exists:salons,id',
            'stylist_id' => 'required|integer|exists:stylists,id',
            'date' => 'required|date_format:Y-m-d',
            'service_ids' => 'required|array|min:1|max:20',
            'service_ids.*' => 'required|integer|distinct|exists:services,id',
        ])->validate();

        // Lấy salon đang hoạt động
        $salon = Salon::query()
            ->where('status', 'active')
            ->findOrFail($data['salon_id']);

        // Kiểm tra stylist thuộc salon đã chọn
        $stylist = Stylist::query()
            ->where('salon_id', $salon->id)
            ->findOrFail($data['stylist_id']);

        // Chỉ lấy dịch vụ thuộc salon đã chọn
        $services = Service::query()
            ->where('salon_id', $salon->id)
            ->whereIn('id', $data['service_ids'])
            ->get();

        if ($services->count() !== count($data['service_ids'])) {
            throw ValidationException::withMessages([
                'service_ids' => 'Có dịch vụ không thuộc salon đã chọn hoặc không còn tồn tại.',
            ]);
        }

        // Tính tổng thời lượng dịch vụ
        $duration = (int) $services->sum('duration');

        if ($duration <= 0) {
            throw ValidationException::withMessages([
                'service_ids' => 'Tổng thời lượng dịch vụ không hợp lệ.',
            ]);
        }

        // Lấy giờ mở cửa salon
        $openingHours = (string) $salon->opening_hours;

        if (!preg_match(
            '/(\d{2}:\d{2})\s*[-–—]\s*(\d{2}:\d{2})/u',
            $openingHours,
            $matches
        )) {
            throw ValidationException::withMessages([
                'salon_id' => 'Chưa xác định được giờ hoạt động của salon.',
            ]);
        }

        // Xác định thứ trong tuần
        $date = Carbon::createFromFormat(
            'Y-m-d',
            $data['date'],
            self::TIMEZONE
        )->startOfDay();

        $weekdayLabels = [
            0 => 'Chủ Nhật',
            1 => 'Thứ Hai',
            2 => 'Thứ Ba',
            3 => 'Thứ Tư',
            4 => 'Thứ Năm',
            5 => 'Thứ Sáu',
            6 => 'Thứ Bảy',
        ];

        // Kiểm tra ngày nghỉ của salon
        if (preg_match('/\(nghỉ\s+([^)]+)\)/iu', $openingHours, $closed)) {
            $closedDays = array_map(
                'trim',
                explode(',', $closed[1])
            );

            foreach ($closedDays as $closedDay) {
                if (
                    mb_strtolower($closedDay) ===
                    mb_strtolower($weekdayLabels[$date->dayOfWeek])
                ) {
                    return response()->json([
                        'salon_id' => $salon->id,
                        'stylist_id' => $stylist->id,
                        'date' => $data['date'],
                        'duration_minutes' => $duration,
                        'available_slots' => [],
                        'message' => 'Salon nghỉ vào ngày đã chọn.',
                    ]);
                }
            }
        }

        // Lấy lịch làm việc của stylist
        $rawHours = $stylist->available_hours;

        if (is_string($rawHours)) {
            $rawHours = json_decode($rawHours, true);
        }

        // Hỗ trợ danh sách giờ dạng phẳng và dạng phân theo thứ
        if (is_array($rawHours)) {
            $weekdayKeys = [
                0 => ['CN', '0', 'sunday'],
                1 => ['T2', '1', 'monday'],
                2 => ['T3', '2', 'tuesday'],
                3 => ['T4', '3', 'wednesday'],
                4 => ['T5', '4', 'thursday'],
                5 => ['T6', '5', 'friday'],
                6 => ['T7', '6', 'saturday'],
            ];

            $hasNestedHours = collect($rawHours)->contains(
                static fn ($value) => is_array($value)
            );

            if ($hasNestedHours) {
                $dailyHours = [];

                foreach ($weekdayKeys[$date->dayOfWeek] as $key) {
                    if (
                        isset($rawHours[$key]) &&
                        is_array($rawHours[$key])
                    ) {
                        $dailyHours = $rawHours[$key];
                        break;
                    }
                }

                $rawHours = $dailyHours;
            }
        } else {
            $rawHours = [];
        }

        // Chuẩn hóa các khung giờ hợp lệ
        $startTimes = collect($rawHours)
            ->filter(static fn ($time) => is_string($time)
                && preg_match(
                    '/^(?:[01]\d|2[0-3]):[0-5]\d$/',
                    trim($time)
                ))
            ->map(static fn ($time) => trim($time))
            ->unique()
            ->sort()
            ->values();

        // Thời gian mở cửa và đóng cửa
        $open = Carbon::createFromFormat(
            'Y-m-d H:i',
            $data['date'] . ' ' . $matches[1],
            self::TIMEZONE
        );

        $close = Carbon::createFromFormat(
            'Y-m-d H:i',
            $data['date'] . ' ' . $matches[2],
            self::TIMEZONE
        );

        $now = now(self::TIMEZONE);

        $availableSlots = [];

        // Kiểm tra từng khung giờ
        foreach ($startTimes as $time) {
            $start = Carbon::createFromFormat(
                'Y-m-d H:i',
                $data['date'] . ' ' . $time,
                self::TIMEZONE
            );

            $end = $start->copy()->addMinutes($duration);

            // Không cho chọn giờ đã qua hoặc nằm ngoài giờ mở cửa
            if (
                $start->lte($now)
                || $start->lt($open)
                || $end->gt($close)
            ) {
                continue;
            }

            // Kiểm tra lịch trùng của stylist hoặc của chính khách hàng
            // Điều này cũng ngăn khách đặt hai salon cùng thời điểm.
            $conflict = Booking::query()
                ->whereDate('booking_date', $data['date'])
                ->whereIn('status', [
                    'pending',
                    'confirmed',
                ])
                ->where(function ($query) use ($stylist, $request) {
                    $query->where('stylist_id', $stylist->id)
                        ->orWhere('user_id', $request->user()->id);
                })
                ->where(function ($query) use ($now) {
                    $query->where('status', 'confirmed')
                        ->orWhereNull('expires_at')
                        ->orWhere('expires_at', '>', $now)
                        ->orWhereHas('payments', function ($paymentQuery) {
                            $paymentQuery->whereIn('status', [
                                'pending',
                                'paid',
                            ]);
                        });
                })
                ->where(
                    'start_time',
                    '<',
                    $end->format('H:i:s')
                )
                ->where(
                    'end_time',
                    '>',
                    $start->format('H:i:s')
                )
                ->exists();

            // Chỉ trả về khung giờ không bị trùng
            if (!$conflict) {
                $availableSlots[] = [
                    'start_time' => $start->format('H:i'),
                    'end_time' => $end->format('H:i'),
                ];
            }
        }

        return response()->json([
            'salon_id' => $salon->id,
            'stylist_id' => $stylist->id,
            'date' => $data['date'],
            'duration_minutes' => $duration,
            'available_slots' => $availableSlots,
        ]);
    }

    /**
     * POST /booking/voucher-preview
     *
     * Calculates the voucher against current database prices only.
     * This endpoint intentionally does not increment used_count.
     */
    public function previewVoucher(Request $request)
    {
        $data = $request->validate([
            'salon_id' => 'required|integer|exists:salons,id',
            'service_ids' => 'required|array|min:1|max:20',
            'service_ids.*' => 'required|integer|distinct|exists:services,id',
            'voucher_code' => 'required|string|max:30',
        ]);

        // Chỉ cho phép salon đang hoạt động
        $salon = Salon::query()
            ->where('status', 'active')
            ->findOrFail($data['salon_id']);

        // Lấy dịch vụ từ database
        $services = Service::query()
            ->where('salon_id', $salon->id)
            ->whereIn('id', $data['service_ids'])
            ->get();

        if ($services->count() !== count($data['service_ids'])) {
            throw ValidationException::withMessages([
                'service_ids' => 'Có dịch vụ không thuộc salon đã chọn hoặc không còn tồn tại.',
            ]);
        }

        // Tính tổng giá trị dịch vụ từ database
        $originalPrice = (float) $services->sum('price');

        $code = mb_strtoupper(
            trim($data['voucher_code'])
        );

        // Tìm voucher theo mã
        $voucher = Voucher::query()
            ->where('code', $code)
            ->first();

        if (!$voucher) {
            throw ValidationException::withMessages([
                'voucher_code' => 'Mã voucher không tồn tại.',
            ]);
        }

        // Kiểm tra điều kiện áp dụng voucher
        $voucher->validateForBooking(
            (int) $salon->id,
            $originalPrice
        );

        // Tính giảm giá và giá cuối cùng
        $discount = $voucher->calculateDiscount($originalPrice);
        $finalPrice = $voucher->calculateFinalPrice($originalPrice);

        return response()->json([
            'voucher_code' => $voucher->code,
            'pricing' => [
                'original_price' => $originalPrice,
                'discount_amount' => $discount,
                'final_price' => $finalPrice,
            ],
        ]);
    }
}
