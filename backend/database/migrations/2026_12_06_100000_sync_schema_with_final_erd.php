<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Đồng bộ các trường còn thiếu theo ERD FINAALL.
     * Giữ lại các cột và dữ liệu đã tồn tại.
     */
    public function up(): void
    {
        // 1. Bảng salons
        if (!Schema::hasColumn('salons', 'slug')) {
            Schema::table('salons', function (Blueprint $table) {
                $table->string('slug')->nullable()->after('name');
            });
        }

        if (!Schema::hasColumn('salons', 'district')) {
            Schema::table('salons', function (Blueprint $table) {
                $table->string('district')->nullable()->after('slug');
            });
        }

        if (!Schema::hasColumn('salons', 'image')) {
            Schema::table('salons', function (Blueprint $table) {
                $table->string('image')->nullable()->after('description');
            });
        }

        if (!Schema::hasColumn('salons', 'latitude')) {
            Schema::table('salons', function (Blueprint $table) {
                $table->decimal('latitude', 10, 7)
                    ->nullable()
                    ->after('image');
            });
        }

        if (!Schema::hasColumn('salons', 'longitude')) {
            Schema::table('salons', function (Blueprint $table) {
                $table->decimal('longitude', 10, 7)
                    ->nullable()
                    ->after('latitude');
            });
        }

        // Chỉ tạo unique index nếu chưa tồn tại
        if (!Schema::hasIndex('salons', ['slug'], 'unique')) {
            Schema::table('salons', function (Blueprint $table) {
                $table->unique('slug');
            });
        }

        // 2. Bảng services
        if (!Schema::hasColumn('services', 'category')) {
            Schema::table('services', function (Blueprint $table) {
                $table->string('category')
                    ->nullable()
                    ->after('salon_id');
            });
        }

        // 3. Bảng stylists
        if (!Schema::hasColumn('stylists', 'experience_years')) {
            Schema::table('stylists', function (Blueprint $table) {
                $table->unsignedInteger('experience_years')
                    ->nullable()
                    ->after('avatar');
            });
        }

        // 4. Bảng vouchers
        if (!Schema::hasColumn('vouchers', 'start_date')) {
            Schema::table('vouchers', function (Blueprint $table) {
                $table->timestamp('start_date')
                    ->nullable()
                    ->after('used_count');
            });
        }

        if (!Schema::hasColumn('vouchers', 'end_date')) {
            Schema::table('vouchers', function (Blueprint $table) {
                $table->timestamp('end_date')
                    ->nullable()
                    ->after('start_date');
            });
        }

        // 5. Bảng bookings
        if (!Schema::hasColumn('bookings', 'expires_at')) {
            Schema::table('bookings', function (Blueprint $table) {
                $table->timestamp('expires_at')
                    ->nullable()
                    ->after('status');
            });
        }

        // 6. Bảng hair_models
        if (!Schema::hasColumn('hair_models', 'slots')) {
            Schema::table('hair_models', function (Blueprint $table) {
                $table->unsignedInteger('slots')
                    ->nullable()
                    ->after('image');
            });
        }

        if (!Schema::hasColumn('hair_models', 'deadline')) {
            Schema::table('hair_models', function (Blueprint $table) {
                $table->date('deadline')
                    ->nullable()
                    ->after('slots');
            });
        }

        // 7. Bảng payments
        if (!Schema::hasColumn('payments', 'payment_method')) {
            Schema::table('payments', function (Blueprint $table) {
                $table->string('payment_method', 20)
                    ->nullable()
                    ->after('amount');
            });
        }

        // 8. Đồng bộ dữ liệu voucher
        // Chỉ cập nhật các trường chưa có giá trị
        DB::table('vouchers')
            ->whereNull('start_date')
            ->update([
                'start_date' => DB::raw('starts_at'),
            ]);

        DB::table('vouchers')
            ->whereNull('end_date')
            ->update([
                'end_date' => DB::raw('expires_at'),
            ]);

        // 9. Đồng bộ dữ liệu thanh toán
        DB::table('payments')
            ->whereNull('payment_method')
            ->update([
                'payment_method' => DB::raw('method'),
            ]);
    }

    public function down(): void
    {
        // Không tự động xóa cột vì một số cột
        // có thể đã tồn tại từ các migration trước.
        // Cần đánh giá thủ công trước khi rollback.
        throw new \RuntimeException(
            'Migration dong bo ERD khong ho tro rollback tu dong.'
        );
    }
};