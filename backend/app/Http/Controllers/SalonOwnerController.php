<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use App\Models\HairModel;
use App\Models\HairModelApplication;
use App\Models\Payment;
use App\Models\Salon;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\Voucher;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SalonOwnerController extends Controller
{
    private const TIMEZONE = 'Asia/Ho_Chi_Minh';

    // ------------------------------------------------------------------
    // Hàm dùng chung
    // ------------------------------------------------------------------

    // Danh sách ID salon thuộc chủ salon đang đăng nhập
    private function ownedSalonIds(Request $request)
    {
        return Salon::where('owner_id', $request->user()->id)->pluck('id');
    }

    // Xác định salon thuộc quyền quản lý
    private function getOwnedSalon(Request $request)
    {
        $request->validate([
            'salon_id' => 'nullable|integer'
        ]);

        $query = Salon::where(
            'owner_id',
            $request->user()->id
        );

        if ($request->filled('salon_id')) {
            return $query->findOrFail($request->salon_id);
        }

        return $query->orderBy('id')->firstOrFail();
    }

    // Chuẩn hóa danh sách giờ làm việc: bỏ trùng, sắp xếp tăng dần
    private function normalizeHours(?array $hours): array
    {
        $hours = array_values(array_unique($hours ?? []));
        sort($hours);

        return $hours;
    }

    // Quy tắc kiểm tra giờ làm việc (HH:MM)
    private function hoursRules(bool $required): array
    {
        return [
            'available_hours' => $required
                ? 'present|array|max:48'
                : 'nullable|array|max:48',
            'available_hours.*' => [
                'string',
                'regex:/^(?:[01]\d|2[0-3]):[0-5]\d$/'
            ],
        ];
    }

    // ------------------------------------------------------------------
    // MY01 - MY02: Dashboard chủ salon
    // ------------------------------------------------------------------
    public function dashboard(Request $request)
    {
        $salons = Salon::where('owner_id', $request->user()->id)
            ->with([
                'services' => fn ($q) => $q->orderBy('id'),
                'stylists' => fn ($q) => $q->orderBy('id'),
            ])
            ->orderBy('id')
            ->get();

        $salonIds = $salons->pluck('id');
        $today = now(self::TIMEZONE)->toDateString();

        $bookings = Booking::whereIn('salon_id', $salonIds);

        // Tiền thực thu: chỉ cộng Payment paid (NG15 mục 15)
        $paid = Payment::where('status', 'paid')
            ->whereHas(
                'booking',
                fn ($q) => $q->whereIn('salon_id', $salonIds)
            );

        return response()->json([
            'salons' => $salons,
            'total_bookings' => (clone $bookings)->count(),
            'pending_bookings' => (clone $bookings)
                ->where('status', 'pending')->count(),
            'confirmed_bookings' => (clone $bookings)
                ->where('status', 'confirmed')->count(),
            'completed_bookings' => (clone $bookings)
                ->where('status', 'completed')->count(),
            'cancelled_bookings' => (clone $bookings)
                ->where('status', 'cancelled')->count(),
            'completed_booking_value' => (clone $bookings)
                ->where('status', 'completed')
                ->sum('total_price'),

            // Bổ sung cho dashboard
            'today_bookings' => (clone $bookings)
                ->whereDate('booking_date', $today)
                ->where('status', '!=', 'cancelled')
                ->count(),
            'cash_to_collect' => (clone $bookings)
                ->where('status', 'confirmed')
                ->whereHas(
                    'payments',
                    fn ($q) => $q->where('method', 'cash')
                        ->where('status', 'pending')
                )
                ->count(),
            'pending_applications' => HairModelApplication::where(
                    'status',
                    'pending'
                )
                ->whereHas(
                    'hairModel',
                    fn ($q) => $q->whereIn('salon_id', $salonIds)
                )
                ->count(),
            'paid_revenue' => (clone $paid)->sum('amount'),
            'paid_revenue_cash' => (clone $paid)
                ->where('method', 'cash')->sum('amount'),
            'paid_revenue_vnpay' => (clone $paid)
                ->where('method', 'vnpay')->sum('amount'),
            'paid_payments_count' => (clone $paid)->count(),

            'upcoming_bookings' => (clone $bookings)
                ->whereIn('status', ['pending', 'confirmed'])
                ->whereDate('booking_date', '>=', $today)
                ->with(['user:id,full_name,phone', 'services'])
                ->orderBy('booking_date')
                ->orderBy('start_time')
                ->limit(5)
                ->get(),

            'bookings' => (clone $bookings)
                ->with([
                    'user:id,full_name,phone',
                    'salon:id,name',
                    'stylist',
                    'services',
                    'voucher',
                    'payments'
                ])
                ->latest()
                ->paginate(20)
        ]);
    }

    // ------------------------------------------------------------------
    // MY10: Danh sách lịch hẹn (lọc + phân trang)
    // ------------------------------------------------------------------
    public function bookings(Request $request)
    {
        $data = $request->validate([
            'status' => 'nullable|in:pending,confirmed,completed,cancelled',
            'payment_status' =>
                'nullable|in:none,pending,paid,failed,cancelled,expired',
            'payment_method' => 'nullable|in:cash,vnpay',
            'date' => 'nullable|date_format:Y-m-d',
            'q' => 'nullable|string|max:100',
            'page' => 'nullable|integer|min:1'
        ]);

        $query = Booking::whereIn(
            'salon_id',
            $this->ownedSalonIds($request)
        )->with([
            'user:id,full_name,phone,email',
            'salon:id,name',
            'stylist:id,salon_id,name',
            'services',
            'voucher:id,code',
            'payments'
        ]);

        if (!empty($data['status'])) {
            $query->where('status', $data['status']);
        }

        if (!empty($data['date'])) {
            $query->whereDate('booking_date', $data['date']);
        }

        if (!empty($data['payment_status'])) {
            if ($data['payment_status'] === 'none') {
                $query->whereDoesntHave('payments');
            } else {
                $status = $data['payment_status'];
                $query->whereHas(
                    'payments',
                    fn ($p) => $p->where('status', $status)
                );
            }
        }

        if (!empty($data['payment_method'])) {
            $method = $data['payment_method'];
            $query->whereHas(
                'payments',
                fn ($p) => $p->where('method', $method)
            );
        }

        if (!empty($data['q'])) {
            $keyword = trim($data['q']);

            $query->where(function ($w) use ($keyword) {
                $w->whereHas('user', function ($u) use ($keyword) {
                    $u->where('full_name', 'like', "%{$keyword}%")
                        ->orWhere('phone', 'like', "%{$keyword}%");
                });

                if (ctype_digit($keyword)) {
                    $w->orWhere('id', (int) $keyword);
                }
            });
        }

        return response()->json(
            $query->orderByDesc('booking_date')
                ->orderByDesc('start_time')
                ->paginate(15)
                ->withQueryString()
        );
    }

    // ------------------------------------------------------------------
    // MY03: Cập nhật thông tin salon
    // ------------------------------------------------------------------
    public function updateSalon(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'address' => 'required|string|max:255',
            'district' => 'nullable|string|max:50',
            'phone' => 'nullable|string|max:20',
            'description' => 'nullable|string|max:5000',
            // BookingController đọc giờ mở cửa bằng mẫu "HH:MM - HH:MM"
            'opening_hours' => [
                'required',
                'string',
                'max:255',
                'regex:/\d{2}:\d{2}\s*[-–—]\s*\d{2}:\d{2}/u'
            ],
            'salon_type' => 'required|in:nam,nu,unisex'
        ], [
            'opening_hours.regex' =>
                'Giờ hoạt động phải có dạng "09:00 - 20:30".'
        ]);

        $salon->update($data);

        return response()->json([
            'message' => 'Cập nhật salon thành công.',
            'salon' => $salon->fresh()
        ]);
    }

    // ------------------------------------------------------------------
    // MY04 - MY06: Dịch vụ
    // ------------------------------------------------------------------
    public function storeService(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'nullable|string|max:50',
            'price' => 'required|numeric|min:0|max:9999999999.99',
            'duration' => 'required|integer|min:1|max:1440',
            'description' => 'nullable|string|max:5000'
        ]);

        $service = $salon->services()->create($data);

        return response()->json([
            'message' => 'Thêm dịch vụ thành công.',
            'service' => $service
        ], 201);
    }

    public function updateService(Request $request, $id)
    {
        $service = Service::whereHas(
            'salon',
            function ($query) use ($request) {
                $query->where(
                    'owner_id',
                    $request->user()->id
                );
            }
        )->findOrFail($id);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'nullable|string|max:50',
            'price' => 'required|numeric|min:0|max:9999999999.99',
            'duration' => 'required|integer|min:1|max:1440',
            'description' => 'nullable|string|max:5000'
        ]);

        // Booking cũ giữ giá cũ vì booking_services lưu price_at_booking
        $service->update($data);

        return response()->json([
            'message' => 'Cập nhật dịch vụ thành công.',
            'service' => $service
        ]);
    }

    public function destroyService(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {

            $service = Service::whereHas(
                'salon',
                function ($query) use ($request) {
                    $query->where(
                        'owner_id',
                        $request->user()->id
                    );
                }
            )
            ->lockForUpdate()
                ->findOrFail($id);

            // Không xóa dịch vụ đã xuất hiện trong Booking
            if ($service->bookingServices()->exists()) {
                return response()->json([
                    'message' => 'Không thể xóa dịch vụ đã có lịch sử đặt lịch.'
                ], 422);
            }

            $service->delete();

            return response()->json([
                'message' => 'Xóa dịch vụ thành công.'
            ]);
        });
    }

    // ------------------------------------------------------------------
    // MY07 - MY09: Stylist và khung giờ làm việc
    // ------------------------------------------------------------------
    public function storeStylist(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'phone' => 'nullable|string|max:20',
            'experience_years' => 'nullable|integer|min:0|max:80',
        ] + $this->hoursRules(false));

        // Stylist chưa có giờ làm sẽ không đặt lịch được,
        // nên mặc định dùng khung giờ chuẩn của hệ thống.
        $hours = $data['available_hours'] ?? [];

        if (count($hours) === 0) {
            $hours = [
                '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
                '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
                '16:00', '16:30', '17:00', '17:30', '18:00', '18:30',
                '19:00'
            ];
        }

        $data['available_hours'] = $this->normalizeHours($hours);

        $stylist = $salon->stylists()->create($data);

        return response()->json([
            'message' => 'Thêm stylist thành công.',
            'stylist' => $stylist
        ], 201);
    }

    public function updateStylist(Request $request, $id)
    {
        $stylist = Stylist::whereHas(
            'salon',
            fn ($q) => $q->where('owner_id', $request->user()->id)
        )->findOrFail($id);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'phone' => 'nullable|string|max:20',
            'experience_years' => 'nullable|integer|min:0|max:80',
        ]);

        $stylist->update($data);

        return response()->json([
            'message' => 'Cập nhật stylist thành công.',
            'stylist' => $stylist->fresh()
        ]);
    }

    // Chỉ cập nhật available_hours, giữ nguyên cấu trúc
    // mảng giờ bắt đầu ["09:00","10:30"] mà BookingController đang đọc.
    public function updateStylistSchedule(Request $request, $id)
    {
        $stylist = Stylist::whereHas(
            'salon',
            fn ($q) => $q->where('owner_id', $request->user()->id)
        )->findOrFail($id);

        $data = $request->validate($this->hoursRules(true));

        $stylist->update([
            'available_hours' =>
                $this->normalizeHours($data['available_hours'])
        ]);

        return response()->json([
            'message' => 'Đã lưu khung giờ làm việc.',
            'stylist' => $stylist->fresh()
        ]);
    }

    public function destroyStylist(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {

            $stylist = Stylist::whereHas(
                'salon',
                fn ($q) => $q->where('owner_id', $request->user()->id)
            )->lockForUpdate()->findOrFail($id);

            if ($stylist->bookings()->exists()) {
                return response()->json([
                    'message' => 'Không thể xóa stylist đã có lịch hẹn. '
                        . 'Hãy bỏ chọn hết khung giờ để ngừng nhận khách.'
                ], 422);
            }

            $stylist->delete();

            return response()->json([
                'message' => 'Xóa stylist thành công.'
            ]);
        });
    }

    // ------------------------------------------------------------------
    // MY11 - MY12: Cập nhật trạng thái lịch hẹn
    // Thứ tự khóa chung của nhóm: Booking -> Payment -> Voucher
    // ------------------------------------------------------------------
    public function updateBookingStatus(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:confirmed,completed,cancelled'
        ]);

        return DB::transaction(function () use ($request, $id, $data) {

            $booking = Booking::whereIn(
                    'salon_id',
                    $this->ownedSalonIds($request)
                )
                ->lockForUpdate()
                ->findOrFail($id);

            $payments = Payment::where('booking_id', $booking->id)
                ->lockForUpdate()
                ->get();

            // Quy tắc chuyển đổi trạng thái
            $transitions = [
                'pending' => ['confirmed', 'cancelled'],
                'confirmed' => ['completed', 'cancelled'],
                'completed' => [],
                'cancelled' => []
            ];

            $allowed = $transitions[$booking->status] ?? [];

            if (!in_array($data['status'], $allowed, true)) {
                return response()->json([
                    'message' => 'Không thể chuyển sang trạng thái yêu cầu.'
                ], 422);
            }

            $hasPaid = $payments->contains('status', 'paid');

            $cashPending = $payments->contains(
                fn ($p) => $p->method === 'cash'
                    && $p->status === 'pending'
            );

            $vnpayPending = $payments->contains(
                fn ($p) => $p->method === 'vnpay'
                    && $p->status === 'pending'
            );

            // ---- Xác nhận lịch ----
            if ($data['status'] === 'confirmed') {

                if ($booking->isHoldExpired()) {
                    return response()->json([
                        'message' => 'Lịch đã hết hạn giữ chỗ.'
                    ], 422);
                }

                if (!$cashPending) {
                    $message = $vnpayPending
                        ? 'Lịch thanh toán VNPAY được hệ thống tự xác nhận '
                            . 'sau khi VNPAY báo thành công.'
                        : 'Khách chưa chọn phương thức thanh toán.';

                    return response()->json([
                        'message' => $message
                    ], 422);
                }

                $booking->update(['status' => 'confirmed']);
            }

            // ---- Hoàn thành lịch ----
            if ($data['status'] === 'completed') {

                if (!$hasPaid) {
                    return response()->json([
                        'message' => 'Chưa ghi nhận thanh toán. Với tiền mặt, '
                            . 'hãy bấm "Thu tiền" trước khi hoàn thành.'
                    ], 422);
                }

                $booking->update(['status' => 'completed']);
            }

            // ---- Hủy lịch ----
            if ($data['status'] === 'cancelled') {

                if ($hasPaid) {
                    return response()->json([
                        'message' => 'Lịch đã được thanh toán nên salon không '
                            . 'thể tự hủy. Vui lòng liên hệ quản trị viên.'
                    ], 422);
                }

                if ($vnpayPending) {
                    return response()->json([
                        'message' => 'Đang có giao dịch VNPAY chờ xác minh. '
                            . 'Chưa thể hủy lịch lúc này.'
                    ], 422);
                }

                // Hủy giao dịch tiền mặt chưa thu
                Payment::where('booking_id', $booking->id)
                    ->where('method', 'cash')
                    ->where('status', 'pending')
                    ->update(['status' => 'cancelled']);

                // Hoàn 1 lượt voucher. Lịch đã hủy không thể hủy lại
                // (bảng chuyển trạng thái ở trên) nên không hoàn nhiều lần.
                if ($booking->voucher_id !== null) {
                    $voucher = Voucher::lockForUpdate()
                        ->find($booking->voucher_id);

                    if ($voucher && $voucher->used_count > 0) {
                        $voucher->decrement('used_count');
                    }
                }

                $booking->update([
                    'status' => 'cancelled',
                    'expires_at' => null
                ]);
            }

            return response()->json([
                'message' => 'Cập nhật trạng thái thành công.',
                'booking' => $booking->fresh(['payments'])
            ]);
        });
    }

    // ------------------------------------------------------------------
    // MY13: Ghi nhận đã thu tiền mặt
    // ------------------------------------------------------------------
    public function markCashPaid(Request $request, $id)
    {
        $data = $request->validate([
            'complete' => 'nullable|boolean'
        ]);

        return DB::transaction(function () use ($request, $id, $data) {

            $booking = Booking::whereIn(
                    'salon_id',
                    $this->ownedSalonIds($request)
                )
                ->lockForUpdate()
                ->findOrFail($id);

            if ($booking->status !== 'confirmed') {
                return response()->json([
                    'message' => 'Chỉ ghi nhận thu tiền cho lịch đã xác nhận.'
                ], 422);
            }

            $payments = Payment::where('booking_id', $booking->id)
                ->lockForUpdate()
                ->get();

            if ($payments->contains('status', 'paid')) {
                return response()->json([
                    'message' => 'Lịch này đã được ghi nhận thanh toán.'
                ], 422);
            }

            $payment = $payments->first(
                fn ($p) => $p->method === 'cash'
                    && $p->status === 'pending'
            );

            if (!$payment) {
                return response()->json([
                    'message' => 'Lịch này không có giao dịch tiền mặt đang chờ thu.'
                ], 422);
            }

            $payment->update([
                'status' => 'paid',
                'paid_at' => now()
            ]);

            if ($request->boolean('complete')) {
                $booking->update(['status' => 'completed']);
            }

            return response()->json([
                'message' => 'Đã ghi nhận thu tiền mặt.',
                'booking' => $booking->fresh(['payments'])
            ]);
        });
    }

    // ------------------------------------------------------------------
    // MY14 - MY15: Tin tuyển mẫu và hồ sơ ứng tuyển
    // ------------------------------------------------------------------
    public function hairModels(Request $request)
    {
        $models = HairModel::whereIn(
                'salon_id',
                $this->ownedSalonIds($request)
            )
            ->withCount('applications')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'hair_models' => $models
        ]);
    }

    public function storeHairModel(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:5000',
            'slots' => 'nullable|integer|min:1|max:65535',
            'deadline' => 'nullable|date_format:Y-m-d|after_or_equal:today'
        ]);

        // Tạm đóng cho đến khi Admin duyệt mở
        $data['status'] = 'closed';

        $hairModel = $salon->hairModels()->create($data);

        return response()->json([
            'message' => 'Đã tạo tin tuyển mẫu. Chờ Admin mở tin.',
            'hair_model' => $hairModel
        ], 201);
    }

    public function hairModelApplications(Request $request, $id)
    {
        $hairModel = HairModel::whereIn(
                'salon_id',
                $this->ownedSalonIds($request)
            )->findOrFail($id);

        $applications = HairModelApplication::where(
                'hair_model_id',
                $hairModel->id
            )
            ->with('user:id,full_name,email,phone')
            ->latest()
            ->get();

        return response()->json([
            'hair_model' => $hairModel,
            'applications' => $applications
        ]);
    }

    public function updateApplicationStatus(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:approved,rejected'
        ]);

        $salonIds = $this->ownedSalonIds($request);

        return DB::transaction(function () use ($salonIds, $id, $data) {

            $application = HairModelApplication::whereHas(
                    'hairModel',
                    fn ($q) => $q->whereIn('salon_id', $salonIds)
                )
                ->lockForUpdate()
                ->findOrFail($id);

            if ($application->status !== 'pending') {
                return response()->json([
                    'message' => 'Hồ sơ này đã được xử lý.'
                ], 422);
            }

            if ($data['status'] === 'approved') {
                $hairModel = HairModel::lockForUpdate()
                    ->find($application->hair_model_id);

                if ($hairModel && $hairModel->slots !== null) {
                    $approved = HairModelApplication::where(
                            'hair_model_id',
                            $hairModel->id
                        )
                        ->where('status', 'approved')
                        ->count();

                    if ($approved >= $hairModel->slots) {
                        return response()->json([
                            'message' => 'Tin tuyển đã đủ số suất.'
                        ], 422);
                    }
                }
            }

            $application->update(['status' => $data['status']]);

            return response()->json([
                'message' => 'Đã cập nhật hồ sơ ứng tuyển.',
                'application' => $application->fresh('user:id,full_name,email,phone')
            ]);
        });
    }
}
