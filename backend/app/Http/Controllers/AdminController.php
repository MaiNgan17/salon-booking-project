<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Salon;
use App\Models\Booking;
use App\Models\Blog;
use App\Models\Review;
use App\Models\HairModel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminController extends Controller
{
    // 1. Dashboard quản trị hệ thống
    public function dashboard()
    {
        // NG33 - Refund financial summary.
        $financial = Payment::query()
            ->where('payments.status', 'paid')
            ->leftJoin('refunds', function ($join) {
                $join->on('refunds.payment_id', '=', 'payments.id')
                    ->where('refunds.status', '=', 'succeeded');
            })
            ->selectRaw(
                'COALESCE(SUM(payments.amount), 0) AS gross_amount'
            )
            ->selectRaw(
                'COALESCE(SUM(refunds.amount), 0) AS refunded_amount'
            )
            ->selectRaw(
                'COALESCE(SUM(payments.amount - COALESCE(refunds.amount, 0)), 0) AS net_amount'
            )
            ->first();

        return response()->json([
            'total_users' => User::count(),

            'total_customers' => User::where(
                'role',
                'customer'
            )->count(),

            'total_salon_owners' => User::where(
                'role',
                'salon_owner'
            )->count(),

            'total_salons' => Salon::count(),

            'total_bookings' => Booking::count(),

            'pending_bookings' => Booking::where(
                'status',
                'pending'
            )->count(),

            'completed_bookings' => Booking::where(
                'status',
                'completed'
            )->count(),

            'total_reviews' => Review::count(),

            'total_blogs' => Blog::count(),
'total_revenue' => (float) $financial->net_amount,
            'gross_received' => (float) $financial->gross_amount,
            'total_refunded' => (float) $financial->refunded_amount,

            'total_hair_models' => HairModel::count(),

            'pending_hair_models' => HairModel::where(
                'status',
                HairModel::STATUS_PENDING
            )->count(),

            'users' => User::select(
                'id',
                'full_name',
                'email',
                'role',
                'status',
                'created_at'
            )->latest()->paginate(20)
        ]);
    }

    // 2. Khóa hoặc mở khóa tài khoản
    public function toggleUser(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $user = User::query()->lockForUpdate()->findOrFail($id);

            // Không cho phép tự khóa tài khoản quản trị.
            if ((int) $user->id === (int) $request->user()->id) {
                return response()->json([
                    'message' => 'Không thể tự khóa tài khoản.'
                ], 422);
            }

            if (!in_array($user->status, ['active', 'locked'], true)) {
                return response()->json([
                    'message' => 'Trạng thái tài khoản không hợp lệ.'
                ], 422);
            }

            $user->status = $user->status === 'active' ? 'locked' : 'active';
            $user->save();

            return response()->json([
                'message' => $user->status === 'locked'
                    ? 'Đã khóa tài khoản.'
                    : 'Đã mở khóa tài khoản.',
                'user' => $user
            ]);
        });
    }

    // 3. Cập nhật trạng thái salon
    public function updateSalonStatus(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:pending,active,locked'
        ]);

        return DB::transaction(function () use ($id, $data) {
            $salon = Salon::query()->lockForUpdate()->findOrFail($id);
            $salon->update(['status' => $data['status']]);

            return response()->json([
                'message' => 'Cập nhật trạng thái salon thành công.',
                'salon' => $salon
            ]);
        });
    }

    // 4a. Danh sách tin tuyển mẫu để kiểm duyệt (mặc định: chờ duyệt)
    public function hairModels(Request $request)
    {
        $data = $request->validate([
            'status' => ['nullable', 'in:all,'.implode(',', HairModel::STATUSES)],
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);
        $status = $data['status'] ?? HairModel::STATUS_PENDING;

        $query = HairModel::with(['salon:id,name,district,status'])
            ->withCount('applications')
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->latest();

        return response()->json([
            'counts' => HairModel::selectRaw('status, count(*) as total')->groupBy('status')->pluck('total', 'status'),
            'status_labels' => HairModel::STATUS_LABELS,
            'items' => $query->paginate($data['per_page'] ?? 20)->withQueryString(),
        ])->header('Cache-Control', 'no-store');
    }

    // 4b. Kiểm duyệt tin tuyển mẫu tóc (DY15 / BUG11)
    //   pending  -> open | rejected
    //   open     -> closed | rejected
    //   rejected -> open
    //   closed   -> open (mở lại nếu còn hạn)
    public function moderateHairModel(Request $request, $id)
    {
        $data = $request->validate([
            'status' => 'required|in:open,rejected,closed',
            'reject_reason' => 'required_if:status,rejected|nullable|string|max:500',
        ], [
            'status.in' => 'Trạng thái chỉ nhận open (duyệt), rejected (từ chối) hoặc closed (đóng).',
            'reject_reason.required_if' => 'Vui lòng nhập lý do từ chối để chủ salon chỉnh sửa.',
        ]);

        $transitions = [
            HairModel::STATUS_PENDING => [HairModel::STATUS_OPEN, HairModel::STATUS_REJECTED],
            HairModel::STATUS_OPEN => [HairModel::STATUS_CLOSED, HairModel::STATUS_REJECTED],
            HairModel::STATUS_REJECTED => [HairModel::STATUS_OPEN],
            HairModel::STATUS_CLOSED => [HairModel::STATUS_OPEN],
        ];

        return DB::transaction(function () use ($request, $id, $data, $transitions) {
            $hairModel = HairModel::with('salon:id,status')->lockForUpdate()->findOrFail($id);
            $from = $hairModel->status;
            $to = $data['status'];

            if (! in_array($to, $transitions[$from] ?? [], true)) {
                return response()->json([
                    'message' => 'Không thể chuyển tin từ "'.(HairModel::STATUS_LABELS[$from] ?? $from)
                        .'" sang "'.(HairModel::STATUS_LABELS[$to] ?? $to).'".',
                ], 422);
            }

            if ($to === HairModel::STATUS_OPEN) {
                if ($hairModel->is_expired) {
                    return response()->json(['message' => 'Tin đã quá hạn ứng tuyển, không thể duyệt mở.'], 422);
                }
                if ($hairModel->salon?->status !== 'active') {
                    return response()->json(['message' => 'Salon của tin chưa hoạt động, không thể duyệt mở.'], 422);
                }
            }

            $hairModel->update([
                'status' => $to,
                'reject_reason' => $to === HairModel::STATUS_REJECTED ? trim((string) $data['reject_reason']) : null,
                'reviewed_at' => now(),
                'reviewed_by' => $request->user()->id,
            ]);

            return response()->json([
                'message' => match ($to) {
                    HairModel::STATUS_OPEN => 'Đã duyệt, tin tuyển mẫu đang hiển thị công khai.',
                    HairModel::STATUS_REJECTED => 'Đã từ chối tin tuyển mẫu.',
                    default => 'Đã đóng tin tuyển mẫu.',
                },
                'hair_model' => $hairModel->fresh(),
            ]);
        });
    }

    // 5. Xóa bài viết
    public function destroyBlog($id)
    {
        $blog = Blog::findOrFail($id);

        $blog->delete();

        return response()->json([
            'message' => 'Xóa bài viết thành công.'
        ]);
    }

    // 6. Xóa đánh giá vi phạm
    public function destroyReview($id)
    {
        $review = Review::findOrFail($id);

        $review->delete();

        return response()->json([
            'message' => 'Xóa đánh giá thành công.'
        ]);
    }

// 7. Danh sách người dùng (HN03)
public function users(Request $request)
{
    $users = User::select('id', 'full_name', 'email', 'phone', 'role', 'status', 'created_at')
        ->when($request->role, fn($q, $role) => $q->where('role', $role))
        ->when($request->status, fn($q, $status) => $q->where('status', $status))
        ->latest()
        ->paginate(20);

    return response()->json($users);
}

// 8. Danh sách Salon toàn hệ thống (HN05)
public function salons(Request $request)
{
    $salons = Salon::with(['owner:id,full_name,email', 'services'])
        ->when($request->status, fn($q, $status) => $q->where('status', $status))
        ->latest()
        ->paginate(20);

    return response()->json($salons);
}

// 9. Danh sách Booking toàn sàn có lọc (HN07)
public function bookings(Request $request)
{
    $bookings = Booking::with(['user:id,full_name,email', 'salon:id,name', 'stylist:id,name'])
        ->when($request->salon_id, fn($q, $salonId) => $q->where('salon_id', $salonId))
        ->when($request->status, fn($q, $status) => $q->where('status', $status))
        ->when($request->date, fn($q, $date) => $q->whereDate('booking_date', $date))
        ->latest()
        ->paginate(20);

    return response()->json($bookings);
}

// 10. Danh sách Payment toàn sàn (HN08)
public function payments(Request $request)
{
    $payments = Payment::with([
        'booking.user:id,full_name,email',
        'booking.salon:id,name',
        'refund:id,payment_id,amount,status,refunded_at'
    ])
        ->when($request->status, fn($q, $status) => $q->where('status', $status))
        ->when($request->method, fn($q, $method) => $q->where('method', $method))
        ->latest()
        ->paginate(20);

    return response()->json($payments);
}

// 11. Danh sách tin tuyển mẫu tóc (HN10)
public function hairModels(Request $request)
{
    $hairModels = HairModel::with(['salon:id,name'])
        ->when($request->status, fn($q, $status) => $q->where('status', $status))
        ->latest()
        ->paginate(20);

    return response()->json($hairModels);
}

// 12. Danh sách bài Blog (HN12)
public function blogs()
{
    $blogs = Blog::with(['author:id,full_name'])
        ->latest()
        ->paginate(20);

    return response()->json($blogs);
}

// 13. Danh sách đánh giá Review (HN13)
public function reviews()
{
    $reviews = Review::with(['user:id,full_name', 'salon:id,name'])
        ->latest()
        ->paginate(20);

    return response()->json($reviews);
}
}
