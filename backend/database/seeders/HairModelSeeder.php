<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Tin tuyển mẫu tóc theo luồng thống nhất (DY15 / BUG11): pending | open | rejected | closed.
 * - 4 tin "open" lấy từ hair_models.json, hạn tính tương đối theo ngày chạy seed để demo luôn còn hạn.
 * - Thêm 1 tin chờ duyệt, 1 tin bị từ chối, 1 tin đã đóng, 1 tin open nhưng đã hết hạn
 *   để kiểm thử: không hiển thị công khai và không nhận hồ sơ (DY12, DY14).
 * - 2 hồ sơ ứng tuyển mẫu có đủ trường F04 (dữ liệu giả, không phải thông tin cá nhân thật).
 */
class HairModelSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $today = now('Asia/Ho_Chi_Minh')->startOfDay();
        $adminId = DB::table('users')->where('email', 'admin@salonbook.test')->value('id');

        $rows = [];
        foreach (SeedData::json('hair_models') as $i => $hm) {
            $rows[] = [
                'salon_id' => $hm['salonId'],
                'title' => $hm['title'],
                'description' => null,
                'service_name' => $hm['serviceName'],
                'requirement' => $hm['requirement'],
                'benefit' => $hm['cost'],
                'slots' => $hm['slots'],
                'deadline' => $today->copy()->addDays(10 + $i * 4)->toDateString(),
                'status' => 'open',
                'reject_reason' => null,
                'reviewed_at' => $now,
                'reviewed_by' => $adminId,
            ];
        }

        // Các trạng thái còn lại để kiểm thử luồng Owner -> Admin -> Customer
        $rows[] = [
            'salon_id' => 1, 'title' => 'Tuyển mẫu nam cắt Two Block chụp lookbook',
            'description' => null, 'service_name' => 'Cắt & tạo kiểu',
            'requirement' => 'Nam 18-30 tuổi, tóc dài tối thiểu 5cm.', 'benefit' => 'Miễn phí 100%',
            'slots' => 2, 'deadline' => $today->copy()->addDays(20)->toDateString(),
            'status' => 'pending', 'reject_reason' => null, 'reviewed_at' => null, 'reviewed_by' => null,
        ];
        $rows[] = [
            'salon_id' => 2, 'title' => 'Tuyển mẫu tẩy tóc 3 lần',
            'description' => null, 'service_name' => 'Nhuộm tóc',
            'requirement' => 'Không yêu cầu.', 'benefit' => 'Liên hệ',
            'slots' => 1, 'deadline' => $today->copy()->addDays(15)->toDateString(),
            'status' => 'rejected', 'reject_reason' => 'Thiếu thông tin chi phí và cam kết an toàn hóa chất.',
            'reviewed_at' => $now, 'reviewed_by' => $adminId,
        ];
        $rows[] = [
            'salon_id' => 3, 'title' => 'Tuyển mẫu uốn Hippie (đã đủ người)',
            'description' => null, 'service_name' => 'Cắt & tạo kiểu',
            'requirement' => 'Tóc dài trên 10cm.', 'benefit' => 'Miễn phí 100%',
            'slots' => 3, 'deadline' => $today->copy()->addDays(5)->toDateString(),
            'status' => 'closed', 'reject_reason' => null, 'reviewed_at' => $now, 'reviewed_by' => $adminId,
        ];
        $rows[] = [
            'salon_id' => 1, 'title' => 'Tuyển mẫu phục hồi keratin (đã hết hạn)',
            'description' => null, 'service_name' => 'Phục hồi tóc',
            'requirement' => 'Tóc khô xơ sau uốn nhuộm.', 'benefit' => 'Giảm 70%',
            'slots' => 2, 'deadline' => $today->copy()->subDays(3)->toDateString(),
            'status' => 'open', 'reject_reason' => null, 'reviewed_at' => $now, 'reviewed_by' => $adminId,
        ];

        foreach ($rows as $row) {
            DB::table('hair_models')->insert($row + ['image' => null, 'created_at' => $now, 'updated_at' => $now]);
        }

        $customer = DB::table('users')->where('email', 'customer@salonbook.test')->first(['id', 'full_name', 'email', 'phone']);
        $firstTwo = DB::table('hair_models')->orderBy('id')->limit(2)->pluck('id');

        foreach ([[$firstTwo[0], 'pending'], [$firstTwo[1], 'approved']] as [$hairModelId, $status]) {
            DB::table('hair_model_applications')->insert([
                'hair_model_id' => $hairModelId,
                'user_id' => $customer->id,
                'full_name' => $customer->full_name,
                'phone' => $customer->phone,
                'email' => $customer->email,
                'hair_photo' => null,   // dữ liệu mẫu không có ảnh thật
                'note' => 'Hồ sơ mẫu phục vụ demo.',
                'status' => $status,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }
}
