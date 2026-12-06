<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Đổi phương thức thanh toán hợp lệ: cash | payos -> cash | vnpay.
 * Dùng DROP CONSTRAINT (chạy được trên cả MySQL 8.0.19+ và MariaDB của XAMPP);
 * cú pháp DROP CHECK cũ chỉ chạy trên MySQL nên cài mới bằng XAMPP bị lỗi 1064.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            return;
        }

        $this->replaceMethodCheck("'cash', 'vnpay'");
    }

    public function down(): void
    {
        if (DB::table('payments')->where('method', 'vnpay')->exists()) {
            throw new \RuntimeException('Khong the rollback khi da co giao dich VNPAY.');
        }

        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            $this->replaceMethodCheck("'cash', 'payos'");
        }
    }

    private function replaceMethodCheck(string $values): void
    {
        $exists = DB::table('information_schema.TABLE_CONSTRAINTS')
            ->whereRaw('CONSTRAINT_SCHEMA = DATABASE()')
            ->where('TABLE_NAME', 'payments')
            ->where('CONSTRAINT_NAME', 'chk_payments_method')
            ->exists();

        if ($exists) {
            DB::statement('ALTER TABLE payments DROP CONSTRAINT chk_payments_method');
        }

        DB::statement("ALTER TABLE payments ADD CONSTRAINT chk_payments_method CHECK (method IN ({$values}))");
    }
};
