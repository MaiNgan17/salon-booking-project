<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Voucher mẫu bao phủ các trường hợp nghiệp vụ: giảm theo %, giảm cố định,
 * voucher toàn sàn, voucher riêng một salon, voucher đã hết hạn và voucher tạm ngưng.
 * Phải chạy TRƯỚC BookingSeeder vì lịch hẹn mẫu có áp dụng voucher.
 */
class VoucherSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $rows = [
            // Toàn sàn, giảm 10% tối đa 50.000đ cho đơn từ 300.000đ
            ['salon_id' => null, 'code' => 'SALONBOOK10', 'name' => 'Giảm 10% cho lần đặt lịch online',
             'discount_type' => 'percent', 'discount_value' => 10, 'max_discount' => 50000, 'min_order_value' => 300000,
             'usage_limit' => 500, 'starts_at' => $now->copy()->subDays(10), 'expires_at' => $now->copy()->addDays(60), 'status' => 'active'],
            // Riêng salon Khánh Hair (id 3), giảm cố định 30.000đ cho đơn từ 150.000đ
            ['salon_id' => 3, 'code' => 'KHANHHAIR30K', 'name' => 'Khánh Hair giảm 30K',
             'discount_type' => 'fixed', 'discount_value' => 30000, 'max_discount' => null, 'min_order_value' => 150000,
             'usage_limit' => 100, 'starts_at' => $now->copy()->subDays(5), 'expires_at' => $now->copy()->addDays(30), 'status' => 'active'],
            // Toàn sàn, không giới hạn lượt, giảm 20% tối đa 100.000đ
            ['salon_id' => null, 'code' => 'CUOITUAN20', 'name' => 'Cuối tuần làm đẹp -20%',
             'discount_type' => 'percent', 'discount_value' => 20, 'max_discount' => 100000, 'min_order_value' => 500000,
             'usage_limit' => null, 'starts_at' => $now->copy()->subDays(1), 'expires_at' => $now->copy()->addDays(14), 'status' => 'active'],
            // Đã hết hạn — dùng để kiểm thử từ chối voucher
            ['salon_id' => null, 'code' => 'KHAITRUONG50K', 'name' => 'Ưu đãi khai trương nền tảng',
             'discount_type' => 'fixed', 'discount_value' => 50000, 'max_discount' => null, 'min_order_value' => 200000,
             'usage_limit' => 200, 'starts_at' => $now->copy()->subDays(60), 'expires_at' => $now->copy()->subDays(30), 'status' => 'active'],
            // Tạm ngưng — salon The Hair Space (id 1)
            ['salon_id' => 1, 'code' => 'HAIRSPACE15', 'name' => 'The Hair Space -15% (tạm ngưng)',
             'discount_type' => 'percent', 'discount_value' => 15, 'max_discount' => 80000, 'min_order_value' => 0,
             'usage_limit' => 50, 'starts_at' => $now->copy()->subDays(3), 'expires_at' => $now->copy()->addDays(20), 'status' => 'inactive'],
        ];

        DB::table('vouchers')->insert(array_map(fn ($r) => $r + [
            'used_count' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ], $rows));
    }
}
