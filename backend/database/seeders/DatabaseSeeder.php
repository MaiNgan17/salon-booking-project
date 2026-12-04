<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Thứ tự gọi tuân theo phụ thuộc khóa ngoại:
     * users -> salons -> services, stylists -> vouchers -> bookings (giỏ dịch vụ, có voucher)
     * -> reviews (kèm lịch completed) -> payments -> blogs -> hair_models -> ai_consultations.
     * Chạy: php artisan migrate:fresh --seed
     */
    public function run(): void
    {
        $this->call([
            UserSeeder::class,
            SalonSeeder::class,
            ServiceSeeder::class,
            StylistSeeder::class,
            VoucherSeeder::class,
            BookingSeeder::class,
            ReviewSeeder::class,
            PaymentSeeder::class,
            BlogSeeder::class,
            HairModelSeeder::class,
            AiConsultationSeeder::class,
        ]);
    }
}
