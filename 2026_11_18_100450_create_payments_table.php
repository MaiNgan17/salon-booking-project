<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Bảng payments — giao dịch thanh toán của lịch hẹn (tiền mặt tại salon hoặc PayOS).
     * Một booking có thể có nhiều giao dịch (thanh toán lại trong thời gian giữ slot 30 phút).
     * Chạy SAU bookings.
     */
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            // RESTRICT: không xóa lịch hẹn đã phát sinh giao dịch, giữ lịch sử tài chính
            $table->foreignId('booking_id')->constrained('bookings')->restrictOnDelete();
            $table->string('method', 20);                             // cash | payos
            $table->decimal('amount', 12, 2);                         // Số tiền của giao dịch
            $table->string('status', 20)->default('pending');         // pending | paid | failed | cancelled | expired
            $table->unsignedBigInteger('order_code')->nullable()->unique(); // Mã đơn gửi sang PayOS
            $table->string('transaction_ref', 100)->nullable();       // Mã giao dịch do cổng thanh toán trả về
            $table->string('checkout_url')->nullable();               // Link trang thanh toán PayOS
            $table->dateTime('expires_at')->nullable();               // Hết hạn giữ slot (tạo + 30 phút)
            $table->dateTime('paid_at')->nullable();
            $table->timestamps();

            $table->index(['booking_id', 'status']);
        });

        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            DB::statement("ALTER TABLE payments
                ADD CONSTRAINT chk_payments_method CHECK (method IN ('cash', 'payos')),
                ADD CONSTRAINT chk_payments_amount CHECK (amount >= 0),
                ADD CONSTRAINT chk_payments_status
                    CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'expired')),
                ADD CONSTRAINT chk_payments_paid CHECK (status <> 'paid' OR paid_at IS NOT NULL)");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
