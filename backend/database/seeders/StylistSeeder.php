<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Đổ danh sách stylist của từng salon. "8 năm" -> experience_years = 8.
 * Chạy được cả trên database mới lẫn database đã có dữ liệu:
 *  - chưa có stylist (theo salon_id + name) -> tạo mới;
 *  - đã có -> chỉ cập nhật kinh nghiệm và giờ làm, không tạo trùng.
 */
class StylistSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();

        foreach (SeedData::json('salons') as $salon) {
            foreach ($salon['stylists'] as $st) {
                $key = ['salon_id' => $salon['id'], 'name' => $st['name']];
                $values = [
                    'experience_years' => (int) filter_var($st['experience'], FILTER_SANITIZE_NUMBER_INT) ?: null,
                    'available_hours' => json_encode($st['availableHours'] ?? [], JSON_UNESCAPED_UNICODE),
                    'updated_at' => $now,
                ];

                if (DB::table('stylists')->where($key)->exists()) {
                    DB::table('stylists')->where($key)->update($values);
                } else {
                    DB::table('stylists')->insert($key + $values + [
                        'phone' => null,
                        'avatar' => null,
                        'created_at' => $now,
                    ]);
                }
            }
        }
    }
}
