<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("
            ALTER TABLE payments
            DROP CHECK chk_payments_method,
            ADD CONSTRAINT chk_payments_method
            CHECK (method IN ('cash', 'vnpay'))
        ");
    }

    public function down(): void
    {
        if (DB::table('payments')
            ->where('method', 'vnpay')
            ->exists()) {
            throw new \RuntimeException(
                'Khong the rollback khi da co giao dich VNPAY.'
            );
        }

        DB::statement("
            ALTER TABLE payments
            DROP CHECK chk_payments_method,
            ADD CONSTRAINT chk_payments_method
            CHECK (method IN ('cash', 'payos'))
        ");
    }
};
