<?php

namespace App\Http\Controllers;

use App\Models\Salon;
use App\Models\Service;
use App\Models\Booking;
use App\Models\Stylist;
use App\Models\HairModel;
use App\Models\HairModelApplication;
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

    // =====================================================================
    // TUYỂN MẪU TÓC (F04 - DY15 / BUG11)
    // Owner đăng / sửa tin -> "pending" -> Admin duyệt "open" hoặc "rejected" -> Owner/Admin "closed".
    // =====================================================================

    private function hairModelRules(): array
    {
        return [
            'title' => 'required|string|min:5|max:255',
            'description' => 'nullable|string|max:5000',
            'service_name' => 'nullable|string|max:100',
            'requirement' => 'nullable|string|max:2000',
            'benefit' => 'nullable|string|max:255',
            'slots' => 'required|integer|min:1|max:1000',
            'deadline' => 'required|date_format:Y-m-d|after_or_equal:today',
        ];
    }

    private function hairModelMessages(): array
    {
        return [
            'title.required' => 'Vui lòng nhập tiêu đề tin tuyển mẫu.',
            'title.min' => 'Tiêu đề tối thiểu 5 ký tự.',
            'slots.required' => 'Vui lòng nhập số lượng mẫu cần tuyển.',
            'slots.min' => 'Số lượng mẫu tối thiểu là 1.',
            'deadline.required' => 'Vui lòng chọn hạn ứng tuyển.',
            'deadline.after_or_equal' => 'Hạn ứng tuyển không được ở quá khứ.',
            'deadline.date_format' => 'Hạn ứng tuyển phải có dạng YYYY-MM-DD.',
        ];
    }

    /** Tin tuyển mẫu thuộc một trong các salon của owner đang đăng nhập (không thì 404) */
    private function ownedHairModel(Request $request, $id): HairModel
    {
        return HairModel::whereHas('salon', fn ($q) => $q->where('owner_id', $request->user()->id))
            ->findOrFail($id);
    }

    // 8. Danh sách tin tuyển mẫu + hồ sơ ứng tuyển của salon mình
    public function hairModels(Request $request)
    {
        $salonIds = Salon::where('owner_id', $request->user()->id)->pluck('id');

        $hairModels = HairModel::with([
            'salon:id,name,status',
            'applications' => fn ($q) => $q->latest(),
        ])
            ->whereIn('salon_id', $salonIds)
            ->latest()
            ->get()
            ->map(function (HairModel $model) {
                $model->applications->each(fn ($app) => $app->setAttribute(
                    'photo_url',
                    $app->hair_photo ? "/hair-model-applications/{$app->id}/photo" : null
                ));

                return $model;
            });

        return response()->json([
            'data' => $hairModels,
            'status_labels' => HairModel::STATUS_LABELS,
        ])->header('Cache-Control', 'no-store');
    }

    // 9. Tạo tin tuyển mẫu tóc -> luôn ở trạng thái "pending" chờ Admin duyệt
    public function storeHairModel(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        if ($salon->status !== 'active') {
            return response()->json([
                'message' => 'Salon chưa được Admin duyệt hoặc đang bị khóa, chưa thể đăng tin tuyển mẫu.',
            ], 403);
        }

        $data = $request->validate($this->hairModelRules(), $this->hairModelMessages());
        $data['status'] = HairModel::STATUS_PENDING;

        $hairModel = $salon->hairModels()->create($data);

        return response()->json([
            'message' => 'Đã gửi tin tuyển mẫu. Tin sẽ hiển thị công khai sau khi Admin duyệt.',
            'hair_model' => $hairModel->fresh(),
        ], 201);
    }

    // 10. Sửa tin -> quay về "pending" để Admin duyệt lại nội dung mới
    public function updateHairModel(Request $request, $id)
    {
        $hairModel = $this->ownedHairModel($request, $id);

        if ($hairModel->status === HairModel::STATUS_CLOSED) {
            return response()->json([
                'message' => 'Tin đã đóng không thể sửa. Vui lòng tạo tin tuyển mẫu mới.',
            ], 422);
        }

        $data = $request->validate($this->hairModelRules(), $this->hairModelMessages());

        $hairModel->fill($data);
        if ($hairModel->isDirty()) {
            $hairModel->status = HairModel::STATUS_PENDING;
            $hairModel->reject_reason = null;
            $hairModel->reviewed_at = null;
            $hairModel->reviewed_by = null;
        }
        $hairModel->save();

        return response()->json([
            'message' => $hairModel->wasChanged('status')
                ? 'Đã cập nhật tin. Tin chuyển về trạng thái chờ Admin duyệt lại.'
                : 'Đã lưu tin tuyển mẫu.',
            'hair_model' => $hairModel->fresh(),
        ]);
    }

    // 11. Đóng tin (ngừng nhận hồ sơ)
    public function closeHairModel(Request $request, $id)
    {
        $hairModel = $this->ownedHairModel($request, $id);

        if ($hairModel->status === HairModel::STATUS_CLOSED) {
            return response()->json(['message' => 'Tin tuyển mẫu đã đóng trước đó.'], 422);
        }

        $hairModel->update(['status' => HairModel::STATUS_CLOSED]);

        return response()->json([
            'message' => 'Đã đóng tin tuyển mẫu.',
            'hair_model' => $hairModel->fresh(),
        ]);
    }

    // 12. Xóa tin: chỉ khi chưa có hồ sơ ứng tuyển (đã có hồ sơ thì nên đóng tin để giữ lịch sử)
    public function destroyHairModel(Request $request, $id)
    {
        $hairModel = $this->ownedHairModel($request, $id);

        if ($hairModel->applications()->exists()) {
            return response()->json([
                'message' => 'Tin đã có hồ sơ ứng tuyển, không thể xóa. Hãy đóng tin để ngừng nhận hồ sơ.',
            ], 422);
        }

        $hairModel->delete();

        return response()->json(['message' => 'Đã xóa tin tuyển mẫu.']);
    }

    // 13. Duyệt / từ chối hồ sơ ứng viên (pending -> approved | rejected)
    public function updateHairModelApplication(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:approved,rejected',
        ], [
            'status.in' => 'Trạng thái hồ sơ chỉ nhận approved hoặc rejected.',
        ]);

        return DB::transaction(function () use ($request, $id, $data) {
            $application = HairModelApplication::whereHas(
                'hairModel.salon',
                fn ($q) => $q->where('owner_id', $request->user()->id)
            )->lockForUpdate()->findOrFail($id);

            if ($application->status !== 'pending') {
                return response()->json(['message' => 'Hồ sơ này đã được xử lý trước đó.'], 422);
            }

            if ($data['status'] === 'approved') {
                $hairModel = HairModel::lockForUpdate()->findOrFail($application->hair_model_id);
                $approved = $hairModel->applications()->where('status', 'approved')->count();
                if ($hairModel->slots !== null && $approved >= $hairModel->slots) {
                    return response()->json(['message' => 'Tin đã đủ số lượng mẫu được chọn.'], 422);
                }
            }

            $application->update(['status' => $data['status']]);

            return response()->json([
                'message' => $data['status'] === 'approved' ? 'Đã chọn ứng viên.' : 'Đã từ chối hồ sơ.',
                'application' => $application,
            ]);
        });
    }
}