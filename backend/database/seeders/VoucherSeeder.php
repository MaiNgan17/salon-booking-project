<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class VoucherSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $rows = [
            ['salon_id' => null, 'code' => 'SALONBOOK10', 'name' => 'Giảm 10% cho lần đặt lịch online',
             'discount_type' => 'percent', 'discount_value' => 10, 'max_discount' => 50000, 'min_order_value' => 300000,
             'usage_limit' => 500, 'starts_at' => $now->copy()->subDays(10), 'expires_at' => $now->copy()->addDays(60), 'status' => 'active'],
            ['salon_id' => 3, 'code' => 'KHANHHAIR30K', 'name' => 'Khánh Hair giảm 30K',
             'discount_type' => 'fixed', 'discount_value' => 30000, 'max_discount' => null, 'min_order_value' => 150000,
             'usage_limit' => 100, 'starts_at' => $now->copy()->subDays(5), 'expires_at' => $now->copy()->addDays(30), 'status' => 'active'],
            ['salon_id' => null, 'code' => 'CUOITUAN20', 'name' => 'Cuối tuần làm đẹp -20%',
             'discount_type' => 'percent', 'discount_value' => 20, 'max_discount' => 100000, 'min_order_value' => 500000,
             'usage_limit' => null, 'starts_at' => $now->copy()->subDays(1), 'expires_at' => $now->copy()->addDays(14), 'status' => 'active'],
            ['salon_id' => null, 'code' => 'KHAITRUONG50K', 'name' => 'Ưu đãi khai trương nền tảng',
             'discount_type' => 'fixed', 'discount_value' => 50000, 'max_discount' => null, 'min_order_value' => 200000,
             'usage_limit' => 200, 'starts_at' => $now->copy()->subDays(60), 'expires_at' => $now->copy()->subDays(30), 'status' => 'active'],
            ['salon_id' => 1, 'code' => 'HAIRSPACE15', 'name' => 'The Hair Space -15% (tạm ngưng)',
             'discount_type' => 'percent', 'discount_value' => 15, 'max_discount' => 80000, 'min_order_value' => 0,
             'usage_limit' => 50, 'starts_at' => $now->copy()->subDays(3), 'expires_at' => $now->copy()->addDays(20), 'status' => 'inactive'],
        ];

        $rows = array_map(function ($row) {
            // Tên trường theo ERD FINAALL, đồng thời giữ tên cũ cho logic hiện tại.
            $row['start_date'] = $row['starts_at'];
            $row['end_date'] = $row['expires_at'];
            return $row;
        }, $rows);

        DB::table('vouchers')->insert(array_map(fn ($r) => $r + [
            'used_count' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ], $rows));
    }
}
