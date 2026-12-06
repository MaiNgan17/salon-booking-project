
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Bổ sung trạng thái tài khoản
        if (!Schema::hasColumn('users', 'status')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('status', 20)
                    ->default('active')
                    ->index()
                    ->after('role');
            });
        }

        // 2. Bổ sung trạng thái salon
        if (!Schema::hasColumn('salons', 'status')) {
            Schema::table('salons', function (Blueprint $table) {
                $table->string('status', 20)
                    ->default('pending')
                    ->index()
                    ->after('salon_type');
            });
        }

        // 3. Bổ sung khung giờ làm việc của stylist
        if (!Schema::hasColumn('stylists', 'available_hours')) {
            Schema::table('stylists', function (Blueprint $table) {
                $table->json('available_hours')
                    ->nullable()
                    ->after('avatar');
            });
        }

        // 4. Bổ sung liên kết voucher
        if (!Schema::hasColumn('bookings', 'voucher_id')) {
            Schema::table('bookings', function (Blueprint $table) {
                $table->foreignId('voucher_id')
                    ->nullable()
                    ->after('stylist_id')
                    ->constrained('vouchers')
                    ->nullOnDelete();
            });
        }

        // 5. Bổ sung ghi chú khách hàng
        if (!Schema::hasColumn('bookings', 'customer_note')) {
            Schema::table('bookings', function (Blueprint $table) {
                $table->text('customer_note')
                    ->nullable()
                    ->after('status');
            });
        }

        // 6. Bổ sung ràng buộc trạng thái
        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            $constraints = [
                [
                    'users',
                    'chk_users_status',
                    "status IN ('active', 'locked')"
                ],
                [
                    'salons',
                    'chk_salons_status',
                    "status IN ('pending', 'active', 'locked')"
                ],
            ];

            foreach ($constraints as [$table, $name, $condition]) {
                $exists = DB::table(
                    'information_schema.TABLE_CONSTRAINTS'
                )
                    ->whereRaw('CONSTRAINT_SCHEMA = DATABASE()')
                    ->where('TABLE_NAME', $table)
                    ->where('CONSTRAINT_NAME', $name)
                    ->exists();

                if (!$exists) {
                    DB::statement(
                        "ALTER TABLE {$table}
                        ADD CONSTRAINT {$name}
                        CHECK ({$condition})"
                    );
                }
            }
        }
    }

    public function down(): void
    {
        throw new \RuntimeException(
            'Can kiem tra thu cong truoc khi rollback.'
        );
    }
};
