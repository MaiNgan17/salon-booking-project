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
