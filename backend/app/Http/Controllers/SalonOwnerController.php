<?php

namespace App\Http\Controllers;

use App\Models\Salon;
use App\Models\Service;
use App\Models\Booking;
use App\Models\Stylist;
use App\Models\HairModel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SalonOwnerController extends Controller
{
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

    // 1. Dashboard chủ salon
    public function dashboard(Request $request)
    {
        $salons = Salon::where(
            'owner_id',
            $request->user()->id
        )->get();

        $salonIds = $salons->pluck('id');

        $bookings = Booking::whereIn(
            'salon_id',
            $salonIds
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

    // 2. Cập nhật thông tin salon
    public function updateSalon(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'address' => 'required|string|max:255',
            'district' => 'nullable|string|max:50',
            'phone' => 'nullable|string|max:20',
            'description' => 'nullable|string|max:5000',
            'opening_hours' => 'nullable|string|max:255',
            'salon_type' => 'required|in:nam,nu,unisex'
        ]);

        $salon->update($data);

        return response()->json([
            'message' => 'Cập nhật salon thành công.',
            'salon' => $salon
             ]);
    }

    // 3. Thêm dịch vụ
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

    // 4. Cập nhật dịch vụ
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

        $service->update($data);

        return response()->json([
            'message' => 'Cập nhật dịch vụ thành công.',
            'service' => $service
        ]);
    }

    // 5. Xóa dịch vụ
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

    // 6. Thêm stylist
    public function storeStylist(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'phone' => 'nullable|string|max:20',
            'experience_years' => 'nullable|integer|min:0|max:80'
        ]);

        $stylist = $salon->stylists()->create($data);

        return response()->json([
            'message' => 'Thêm stylist thành công.',
            'stylist' => $stylist
        ], 201);
    }

    // 7. Cập nhật trạng thái lịch hẹn
    public function updateBookingStatus(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:confirmed,completed,cancelled'
        ]);

        return DB::transaction(function () use ($request, $id, $data) {

            $booking = Booking::whereHas(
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

            $booking->update([
                'status' => $data['status']
            ]);

            return response()->json([
                'message' => 'Cập nhật trạng thái thành công.',
                'booking' => $booking
            ]);
        });
    }

    // 8. Tạo tin tuyển mẫu tóc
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
}