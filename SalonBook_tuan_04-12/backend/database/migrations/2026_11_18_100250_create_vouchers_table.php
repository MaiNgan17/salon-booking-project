<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Bảng vouchers — mã giảm giá áp dụng khi đặt lịch.
     * Chạy SAU salons (FK salon_id) và TRƯỚC bookings (bookings.voucher_id tham chiếu bảng này).
     */
    public function up(): void
    {
        Schema::create('vouchers', function (Blueprint $table) {
            $table->id();
            // NULL = voucher toàn sàn; có giá trị = voucher riêng của một salon
            $table->foreignId('salon_id')->nullable()->constrained('salons')->cascadeOnDelete();
            $table->string('code', 30)->unique();                     // Mã khách nhập, VD SALON20
            $table->string('name');                                   // Tên hiển thị của chương trình
            $table->string('discount_type', 20);                      // percent | fixed
            $table->decimal('discount_value', 12, 2);                 // % (1–100) hoặc số tiền VND
            $table->decimal('max_discount', 12, 2)->nullable();       // Mức giảm tối đa cho voucher %
            $table->decimal('min_order_value', 12, 2)->default(0);    // Giá trị đơn tối thiểu
            $table->unsignedInteger('usage_limit')->nullable();       // NULL = không giới hạn lượt dùng
            $table->unsignedInteger('used_count')->default(0);        // Số lượt đã dùng
            $table->dateTime('starts_at');
            $table->dateTime('expires_at');
            $table->string('status', 20)->default('active');          // active | inactive
            $table->timestamps();

            // Tra cứu voucher còn hiệu lực khi khách nhập mã
            $table->index(['status', 'starts_at', 'expires_at']);
        });

        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            DB::statement("ALTER TABLE vouchers
                ADD CONSTRAINT chk_vouchers_type CHECK (discount_type IN ('percent', 'fixed')),
                ADD CONSTRAINT chk_vouchers_value CHECK (discount_value > 0
                    AND (discount_type <> 'percent' OR discount_value <= 100)),
                ADD CONSTRAINT chk_vouchers_min_order CHECK (min_order_value >= 0),
                ADD CONSTRAINT chk_vouchers_usage CHECK (usage_limit IS NULL OR used_count <= usage_limit),
                ADD CONSTRAINT chk_vouchers_period CHECK (expires_at > starts_at),
                ADD CONSTRAINT chk_vouchers_status CHECK (status IN ('active', 'inactive'))");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('vouchers');
    }
};
