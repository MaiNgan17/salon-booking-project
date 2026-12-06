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
            'salon_id' => 'required|integer|exists:salons,id'
        ]);

        $salon = Salon::with([
            'services',
            'stylists'
        ])->where('status', 'active')->findOrFail($request->salon_id);

        return response()->json([
            'salon' => $salon,
            'csrf_token' => csrf_token()
        ]);
    }

    // 2. Xử lý tạo lịch hẹn
    public function store(Request $request)
    {
        // Kiểm tra dữ liệu đầu vào
        $data = $request->validate([
            'salon_id' => 'required|integer|exists:salons,id',
            'stylist_id' => 'required|integer|exists:stylists,id',
            'service_ids' => 'required|array|min:1|max:20',
            'service_ids.*' => 'required|integer|distinct|exists:services,id',
            'booking_date' => 'required|date_format:Y-m-d',
            'start_time' => 'required|date_format:H:i',
            'voucher_code' => 'nullable|string|max:30',
            'customer_note' => 'nullable|string|max:2000'
        ]);

        $booking = DB::transaction(function () use ($request, $data) {

            // Khóa salon trong quá trình tạo lịch
            $salon = Salon::lockForUpdate()
                ->findOrFail($data['salon_id']);

            if ($salon->status !== 'active') {
                throw ValidationException::withMessages([
                    'salon_id' => 'Salon chưa được duyệt hoặc đang bị khóa.'
                ]);
            }

            // Kiểm tra stylist thuộc salon đã chọn
            $stylist = Stylist::where('id', $data['stylist_id'])
                ->where('salon_id', $salon->id)
                ->lockForUpdate()
                ->first();

            if (!$stylist) {
                throw ValidationException::withMessages([
                    'stylist_id' => 'Stylist không thuộc salon đã chọn.'
                ]);
            }

            // Lấy dịch vụ từ cơ sở dữ liệu
            $services = Service::where('salon_id', $salon->id)
                ->whereIn('id', $data['service_ids'])
                ->lockForUpdate()
                ->get();

            // Kiểm tra toàn bộ dịch vụ thuộc salon
            if ($services->count() !== count($data['service_ids'])) {
                throw ValidationException::withMessages([
                    'service_ids' => 'Có dịch vụ không thuộc salon đã chọn.'
                ]);
            }

            // Tính tổng giá và thời lượng từ dữ liệu máy chủ
            $totalPrice = round(
                $services->sum('price'),
                2
            );

            $totalDuration = (int) $services->sum('duration');
                        $start = Carbon::createFromFormat(
                'Y-m-d H:i',
                $data['booking_date'] . ' ' . $data['start_time'],
                self::TIMEZONE
            )->startOfMinute();

            $end = $start->copy()->addMinutes($totalDuration);

            // Không cho phép đặt lịch trong quá khứ
            if ($start->lessThanOrEqualTo(now(self::TIMEZONE))) {
                throw ValidationException::withMessages([
                    'start_time' => 'Thời gian đặt lịch phải nằm trong tương lai.'
                ]);
            }

            // Không cho phép lịch kéo dài sang ngày tiếp theo
            if (!$start->isSameDay($end)) {
                throw ValidationException::withMessages([
                    'start_time' => 'Lịch hẹn không được kéo dài sang ngày tiếp theo.'
                ]);
            }

            // Kiểm tra giờ hoạt động của salon
            $this->validateOpeningHours($salon, $start, $end);

            // Kiểm tra lịch trùng của stylist
            $conflict = Booking::where('stylist_id', $stylist->id)
                ->whereDate('booking_date', $data['booking_date'])
                ->whereIn('status', ['pending', 'confirmed'])
                ->where('start_time', '<', $end->format('H:i:s'))
                ->where('end_time', '>', $start->format('H:i:s'))
                ->exists();

            if ($conflict) {
                throw ValidationException::withMessages([
                    'start_time' => 'Stylist đã có lịch trong khung giờ này.'
                ]);
            }

            // Ghi nhận Booking
            $booking = Booking::create([
                'user_id' => $request->user()->id,
                'salon_id' => $salon->id,
                'stylist_id' => $stylist->id,
                'booking_date' => $data['booking_date'],
                'start_time' => $start->format('H:i:s'),
                'end_time' => $end->format('H:i:s'),
                'total_price' => $totalPrice,
                'customer_note' => $data['customer_note'] ?? null,
                'status' => 'pending'
            ]);

            // Ghi nhận giá và thời lượng tại thời điểm đặt
            foreach ($services as $service) {
                $booking->services()->attach($service->id, [
                    'price_at_booking' => $service->price,
                    'duration_at_booking' => $service->duration
                ]);
            }

            return $booking->load([
                'salon',
                'stylist',
                'services'
            ]);
        });

        return response()->json([
            'message' => 'Đặt lịch thành công.',
            'booking' => $booking
        ], 201);
    }

    // Kiểm tra giờ mở cửa theo cấu trúc dữ liệu hiện tại
    private function validateOpeningHours(
        Salon $salon,
        Carbon $start,
        Carbon $end
    ): void {
        $hours = (string) $salon->opening_hours;

        if (!preg_match(
            '/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/',
            $hours,
            $matches
        )) {
            throw ValidationException::withMessages([
                'start_time' => 'Chưa xác định được giờ hoạt động của salon.'
            ]);
        }

        $weekdays = [
            0 => 'Chủ Nhật',
            1 => 'Thứ Hai',
            2 => 'Thứ Ba',
            3 => 'Thứ Tư',
            4 => 'Thứ Năm',
            5 => 'Thứ Sáu',
            6 => 'Thứ Bảy'
        ];

        if (preg_match('/\(nghỉ\s+([^)]+)\)/u', $hours, $closed)) {
            $closedDays = array_map(
                'trim',
                explode(',', $closed[1])
            );

            foreach ($closedDays as $day) {
                if (mb_strtolower($day) ===
                    mb_strtolower($weekdays[$start->dayOfWeek])) {
                    throw ValidationException::withMessages([
                        'booking_date' => 'Salon không hoạt động trong ngày này.'
                    ]);
                }
            }
        }

        if (
            $start->format('H:i') < $matches[1] ||
            $end->format('H:i') > $matches[2]
        ) {
            throw ValidationException::withMessages([
                'start_time' => 'Lịch hẹn nằm ngoài giờ hoạt động của salon.'
            ]);
        }
    }

    // 3. Danh sách lịch hẹn của khách hàng
    public function index(Request $request)
    {
        $bookings = Booking::with([
            'salon',
            'stylist',
            'services'
        ])
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(10);

        return response()->json($bookings);
    }

    // 4. Chi tiết lịch hẹn
    public function show(Request $request, $id)
    {
        $booking = Booking::with([
            'salon',
            'stylist',
            'services',
            'review'
        ])
            ->where('user_id', $request->user()->id)
            ->findOrFail($id);

        return response()->json($booking);
    }

    // 5. Hủy lịch hẹn
    public function cancel(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {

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
                    'message' => 'Lịch hẹn không thể hủy.'
                ], 422);
            }

            $bookingTime = Carbon::parse(
                $booking->booking_date->format('Y-m-d')
                    . ' ' . $booking->start_time,
                self::TIMEZONE
            );

            // Chỉ cho phép hủy trước tối thiểu 2 giờ
            if ($bookingTime->lessThan(
                now(self::TIMEZONE)->addHours(2)
            )) {
                return response()->json([
                    'message' => 'Chỉ được hủy lịch trước giờ hẹn tối thiểu 2 giờ.'
                ], 422);
            }

            $booking->update([
                'status' => 'cancelled'
            ]);

            return response()->json([
                'message' => 'Hủy lịch thành công.',
                'booking' => $booking
            ]);
        });
    }
}
