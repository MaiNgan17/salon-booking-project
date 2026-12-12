<?php

namespace App\Http\Controllers;

use App\Models\HairModelApplication;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * Xem ảnh tóc trong hồ sơ ứng tuyển (F04). Ảnh nằm ở ổ private, chỉ 2 người được xem:
 *  - Khách hàng đã gửi hồ sơ
 *  - Chủ salon sở hữu tin tuyển mẫu
 * (Admin không cần ảnh cá nhân này để kiểm duyệt tin.)
 */
class HairModelApplicationController extends Controller
{
    public function photo(Request $request, $id)
    {
        $user = $request->user();
        $application = HairModelApplication::with('hairModel.salon:id,owner_id')->find($id);

        $allowed = $application && (
            (int) $application->user_id === (int) $user->id
            || ($user->role === 'salon_owner' && (int) $application->hairModel?->salon?->owner_id === (int) $user->id)
        );

        if (! $allowed || ! $application->hair_photo || ! Storage::disk('local')->exists($application->hair_photo)) {
            return response()->json(['message' => 'Không tìm thấy ảnh.'], 404);
        }

        return Storage::disk('local')->response($application->hair_photo, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
