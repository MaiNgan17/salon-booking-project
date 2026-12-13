<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use App\Models\Salon;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\Voucher;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Carbon\Carbon;

class BookingController extends Controller
{
    private const TIMEZONE = 'Asia/Ho_Chi_Minh';

    // 1. Lấy dữ liệu phục vụ đặt lịch
    public function create(Request $request)
    {
        $request->validate([
            'salon_id' => 'required|integer|exists:salons,id',
        ]);

        $salon = Salon::with([
            'services',
            'stylists',
        ])
            ->where('status', 'active')
            ->findOrFail($request->salon_id);

        return response()->json([
            'salon' => $salon,
            'csrf_token' => csrf_token(),
        ]);
    }

    // 2. Xử lý tạo lịch hẹn
    public function store(Request $request)
    {
        $data = $request->validate([
            'salon_id' => 'required|integer|exists:salons,id',
            'stylist_id' => 'required|integer|exists:stylists,id',
            'service_ids' => 'required|array|min:1|max:20',
            'service_ids.*' => 'required|integer|distinct|exists:services,id',
            'booking_date' => 'required|date_format:Y-m-d',
            'start_time' => 'required|date_format:H:i',
            'voucher_code' => 'nullable|string|max:30',
            'customer_note' => 'nullable|string|max:2000',
        ]);

        $result = DB::transaction(function () use ($request, $data) {
                    // Khóa khách hàng để tuần tự hóa các yêu cầu đặt lịch của cùng một người
            DB::table('users')
                ->where('id', $request->user()->id)
                ->lockForUpdate()
                ->first();

            // Kiểm tra và khóa salon
            $salon = Salon::lockForUpdate()
                ->findOrFail($data['salon_id']);

            if ($salon->status !== 'active') {
                throw ValidationException::withMessages([
                    'salon_id' => 'Salon chưa được duyệt hoặc đang bị khóa.',
                ]);
            }

            // Kiểm tra stylist thuộc salon
            $stylist = Stylist::where('id', $data['stylist_id'])
                ->where('salon_id', $salon->id)
                ->lockForUpdate()
                ->first();

            if (!$stylist) {
                throw ValidationException::withMessages([
                    'stylist_id' => 'Stylist không thuộc salon đã chọn.',
                ]);
            }

            // Lấy dịch vụ từ database
            $services = Service::where('salon_id', $salon->id)
                ->whereIn('id', $data['service_ids'])
                ->lockForUpdate()
                ->get();

            if ($services->count() !== count($data['service_ids'])) {
                throw ValidationException::withMessages([
                    'service_ids' => 'Có dịch vụ không thuộc salon đã chọn.',
                ]);
            }

            // Kiểm tra giá và thời lượng dịch vụ
            if ($services->contains(function ($service) {
                return (float) $service->price < 0
                    || (int) $service->duration <= 0;
            })) {
                throw ValidationException::withMessages([
                    'service_ids' => 'Giá hoặc thời lượng dịch vụ không hợp lệ.',
                ]);
            }

            // Tính tổng tiền và thời lượng
            $originalPrice = round(
                $services->sum('price'),
                2
            );

            $totalDuration = (int) $services->sum('duration');

            // Tính thời gian bắt đầu và kết thúc
            $start = Carbon::createFromFormat(
                'Y-m-d H:i',
                $data['booking_date'] . ' ' . $data['start_time'],
                self::TIMEZONE
            )->startOfMinute();

            $end = $start->copy()->addMinutes($totalDuration);

            // Không cho phép đặt lịch trong quá khứ
            if ($start->lessThanOrEqualTo(now(self::TIMEZONE))) {
                throw ValidationException::withMessages([
                    'start_time' => 'Thời gian đặt lịch phải nằm trong tương lai.',
                ]);
            }

            // Không cho lịch kéo dài sang ngày hôm sau
            if (!$start->isSameDay($end)) {
                throw ValidationException::withMessages([
                    'start_time' => 'Lịch hẹn không được kéo dài sang ngày tiếp theo.',
                ]);
            }

            // Kiểm tra giờ mở cửa salon
            $this->validateOpeningHours(
                $salon,
                $start,
                $end
            );

            // Kiểm tra giờ làm việc của stylist
            $this->validateStylistHours(
                $stylist,
                $start
            );

            // Kiểm tra trùng lịch của stylist hoặc của chính khách hàng
            // Hỗ trợ cả trường hợp khách đặt nhiều salon.
            $conflict = Booking::query()
                ->whereDate('booking_date', $data['booking_date'])
                ->whereIn('status', [
                    'pending',
                    'confirmed',
                ])
                ->where(function ($query) use ($stylist, $request) {
                    $query->where('stylist_id', $stylist->id)
                        ->orWhere('user_id', $request->user()->id);
                })
                ->where(function ($query) {
                    $query->where('status', 'confirmed')
                        ->orWhereNull('expires_at')
                        ->orWhere('expires_at', '>', now(self::TIMEZONE))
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
                ->lockForUpdate()
                ->first();

            if ($conflict) {
                throw ValidationException::withMessages([
                    'start_time' => 'Stylist đã có lịch hoặc bạn đã có lịch hẹn trùng thời gian.',
                ]);
            }

            // Khởi tạo thông tin voucher
            $voucher = null;
            $discountAmount = 0;
            $finalPrice = $originalPrice;

            $voucherCode = mb_strtoupper(
                trim($data['voucher_code'] ?? '')
            );

            // Kiểm tra và áp dụng voucher
            if ($voucherCode !== '') {

                $voucher = Voucher::where(
                    'code',
                    $voucherCode
                )
                    ->lockForUpdate()
                    ->first();

                if (!$voucher) {
                    throw ValidationException::withMessages([
                        'voucher_code' => 'Mã voucher không tồn tại.',
                    ]);
                }

                $voucher->validateForBooking(
                    (int) $salon->id,
                    $originalPrice
                );

                $discountAmount = $voucher
                    ->calculateDiscount($originalPrice);

                $finalPrice = $voucher
                    ->calculateFinalPrice($originalPrice);
            }

            // Tạo booking
            $booking = Booking::create([
                'user_id' => $request->user()->id,
                'salon_id' => $salon->id,
                'stylist_id' => $stylist->id,
                'voucher_id' => $voucher?->id,
                'booking_date' => $data['booking_date'],
                'start_time' => $start->format('H:i:s'),
                'end_time' => $end->format('H:i:s'),
                'total_price' => $finalPrice,
                'customer_note' => $data['customer_note'] ?? null,
                'status' => 'pending',
                'expires_at' => now(self::TIMEZONE)->addMinutes(
                    (int) config('vnpay.hold_minutes', 30)
                ),
            ]);

            // Lưu giá và thời lượng dịch vụ tại lúc đặt
            foreach ($services as $service) {
                $booking->services()->attach(
                    $service->id,
                    [
                        'price_at_booking' => $service->price,
                        'duration_at_booking' => $service->duration,
                    ]
                );
            }

            // Tăng lượt sử dụng voucher
            if ($voucher) {
                $voucher->increment('used_count');
            }

            return [
                'booking' => $booking->load([
                    'salon',
                    'stylist',
                    'services',
                    'voucher',
                    'payments:id,booking_id,status',
                ]),
                'pricing' => [
                    'original_price' => $originalPrice,
                    'discount_amount' => $discountAmount,
                    'final_price' => $finalPrice,
                    'voucher_code' => $voucher?->code,
                ],
            ];

        }, 3);

        return response()->json([
            'message' => 'Đặt lịch thành công.',
            'booking' => $result['booking'],
            'pricing' => $result['pricing'],
        ], 201);
    }

    // Kiểm tra giờ mở cửa salon
    private function validateOpeningHours(
        Salon $salon,
        Carbon $start,
        Carbon $end
    ): void {
        $hours = (string) $salon->opening_hours;

        if (!preg_match(
            '/(\d{2}:\d{2})\s*[-–—]\s*(\d{2}:\d{2})/u',
            $hours,
            $matches
        )) {
            throw ValidationException::withMessages([
                'start_time' => 'Chưa xác định được giờ hoạt động của salon.',
            ]);
        }

        $weekdays = [
            0 => 'Chủ Nhật',
            1 => 'Thứ Hai',
            2 => 'Thứ Ba',
            3 => 'Thứ Tư',
            4 => 'Thứ Năm',
            5 => 'Thứ Sáu',
            6 => 'Thứ Bảy',
        ];

        if (preg_match('/\(nghỉ\s+([^)]+)\)/iu', $hours, $closed)) {

            $closedDays = array_map(
                'trim',
                explode(',', $closed[1])
            );

            foreach ($closedDays as $day) {
                if (
                    mb_strtolower($day) ===
                    mb_strtolower($weekdays[$start->dayOfWeek])
                ) {
                    throw ValidationException::withMessages([
                        'booking_date' => 'Salon không hoạt động trong ngày này.',
                    ]);
                }
            }
        }

        if (
            $start->format('H:i') < $matches[1] ||
            $end->format('H:i') > $matches[2]
        ) {
            throw ValidationException::withMessages([
                'start_time' => 'Lịch hẹn nằm ngoài giờ hoạt động của salon.',
            ]);
        }
    }

    // Kiểm tra khung giờ bắt đầu của stylist
    // Hỗ trợ 2 dạng lưu available_hours (đồng bộ với BookingSupportController):
    //   - Dạng phẳng:  ["09:00", "10:30"]  (áp dụng mọi ngày)
    //   - Dạng theo thứ: {"T2": ["09:00"], "T3": [], ..., "CN": []}
    //     (mảng rỗng nghĩa là stylist nghỉ ngày đó)
    private function validateStylistHours(
        Stylist $stylist,
        Carbon $start
    ): void {

        $availableHours = $stylist->available_hours;

        // Hỗ trợ cả JSON dạng chuỗi và Model đã cast array
        if (is_string($availableHours)) {
            $availableHours = json_decode(
                $availableHours,
                true
            );
        }

        // Stylist chưa được cấu hình giờ làm việc
        if (
            !is_array($availableHours) ||
            empty($availableHours)
        ) {
            throw ValidationException::withMessages([
                'stylist_id' => 'Stylist chưa được cấu hình giờ làm việc.',
            ]);
        }

        // Dạng theo thứ trong tuần
        $hasNestedHours = collect($availableHours)->contains(
            static fn ($value) => is_array($value)
        );

        if ($hasNestedHours) {
            $weekdayKeys = [
                0 => ['CN', '0', 'sunday'],
                1 => ['T2', '1', 'monday'],
                2 => ['T3', '2', 'tuesday'],
                3 => ['T4', '3', 'wednesday'],
                4 => ['T5', '4', 'thursday'],
                5 => ['T6', '5', 'friday'],
                6 => ['T7', '6', 'saturday'],
            ];

            $dailyHours = [];

            foreach ($weekdayKeys[$start->dayOfWeek] as $key) {
                if (
                    isset($availableHours[$key]) &&
                    is_array($availableHours[$key])
                ) {
                    $dailyHours = $availableHours[$key];
                    break;
                }
            }

            if (empty($dailyHours)) {
                throw ValidationException::withMessages([
                    'start_time' => 'Stylist nghỉ vào ngày đã chọn.',
                ]);
            }

            $availableHours = $dailyHours;
        }

        // Chuẩn hóa các mốc giờ
        $normalizedHours = [];

        foreach ($availableHours as $hour) {

            if (!is_string($hour)) {
                continue;
            }

            $hour = trim($hour);

            if (preg_match(
                '/^(?:[01]\d|2[0-3]):[0-5]\d$/',
                $hour
            )) {
                $normalizedHours[] = $hour;
            }
        }

        // Kiểm tra giờ khách chọn
        if (!in_array(
            $start->format('H:i'),
            $normalizedHours,
            true
        )) {
            throw ValidationException::withMessages([
                'start_time' => 'Stylist không làm việc tại khung giờ đã chọn.',
            ]);
        }
    }

    // 3. Danh sách lịch hẹn của khách hàng
    public function index(Request $request)
    {
        $data = $request->validate([
            'status' => 'nullable|in:all,pending,confirmed,completed,cancelled',
            'page' => 'nullable|integer|min:1'
        ]);

        $query = Booking::with([
            'salon',
            'stylist',
            'services',
            'voucher',
            'payments:id,booking_id,status',
            'review'
        ])->where('user_id', $request->user()->id);

        if (
            !empty($data['status']) &&
            $data['status'] !== 'all'
        ) {
            $query->where('status', $data['status']);
        }

        return response()->json(
            $query->latest()
                ->paginate(10)
                ->withQueryString()
        );
    }

    // TH10 - Chi tiết lịch hẹn
    public function show(Request $request, $id)
    {
        $booking = Booking::with([
            'salon',
            'stylist',
            'services',
            'voucher',
            'payments:id,booking_id,method,payment_method,amount,status,expires_at,paid_at',
            'review',
        ])
            ->where('user_id', $request->user()->id)
            ->findOrFail($id);

        return response()->json($booking);
    }

    // 5. Hủy lịch hẹn
    public function cancel(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {

            // Kiểm tra quyền sở hữu booking
            $booking = Booking::where(
                    'user_id',
                    $request->user()->id
                )
                ->lockForUpdate()
                ->findOrFail($id);

            // Kiểm tra trạng thái cho phép hủy
            if (!in_array(
                $booking->status,
                ['pending', 'confirmed'],
                true
            )) {
                return response()->json([
                    'message' => 'Lịch hẹn không thể hủy.',
                ], 422);
            }

            // Kiểm tra thời gian lịch hẹn
            $bookingTime = Carbon::parse(
                $booking->booking_date->format('Y-m-d')
                    . ' ' . $booking->start_time,
                self::TIMEZONE
            );

            // Chỉ hủy trước tối thiểu 2 giờ
            if ($bookingTime->lessThan(
                now(self::TIMEZONE)->addHours(2)
            )) {
                return response()->json([
                    'message' => 'Chỉ được hủy lịch trước giờ hẹn tối thiểu 2 giờ.',
                ], 422);
            }
            // NG28: Khóa Payment sau khi đã khóa Booking.
            $payments = $booking->payments()
                ->lockForUpdate()
                ->get();

            // Kiểm tra toàn bộ giao dịch trước khi thay đổi dữ liệu.
            foreach ($payments as $payment) {
                if ($payment->status === 'paid' || $payment->paid_at !== null) {
                    return response()->json([
                        'message' => 'Lịch hẹn đã thanh toán. Vui lòng liên hệ hỗ trợ để xử lý.',
                    ], 422);
                }

                if (
                    $payment->method === 'cash' &&
                    $payment->status === 'pending'
                ) {
                    continue;
                }

                if (
                    in_array($payment->method, ['cash', 'vnpay'], true) &&
                    in_array($payment->status, [
                        'failed',
                        'cancelled',
                        'expired',
                    ], true)
                ) {
                    continue;
                }

                if (
                    $payment->method === 'vnpay' &&
                    $payment->status === 'pending'
                ) {
                    return response()->json([
                        'message' => 'Giao dịch VNPAY đang chờ đối soát. Chưa thể hủy lịch.',
                    ], 422);
                }

                return response()->json([
                    'message' => 'Trạng thái thanh toán chưa cho phép hủy lịch.',
                ], 422);
            }

            // Chỉ hủy giao dịch tiền mặt chưa thu.
            foreach ($payments as $payment) {
                if (
                    $payment->method === 'cash' &&
                    $payment->status === 'pending'
                ) {
                    $payment->update([
                        'status' => 'cancelled',
                        'expires_at' => null,
                    ]);
                }
            }

            // Hoàn lại lượt sử dụng voucher
            if ($booking->voucher_id !== null) {

                $voucher = Voucher::lockForUpdate()
                    ->find($booking->voucher_id);

                if ($voucher && $voucher->used_count > 0) {
                    $voucher->decrement('used_count');
                }
            }

            // Hủy lịch
            $booking->update([
                'status' => 'cancelled',
                'expires_at' => null,
            ]);

            return response()->json([
                'message' => 'Hủy lịch thành công.',
                'booking' => $booking->fresh(),
            ]);

        }, 3);
    }
}
