<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * DY13 / DY14 / DY15 / BUG11 - Thống nhất luồng tuyển mẫu tóc (F04).
 *
 * 1) hair_models.status: active|closed  ->  pending | open | rejected | closed
 *      pending  : Owner vừa đăng / vừa sửa, chờ Admin duyệt (KHÔNG hiển thị công khai)
 *      open     : Admin đã duyệt, đang nhận hồ sơ (hiển thị công khai nếu còn hạn và salon active)
 *      rejected : Admin từ chối (kèm lý do reject_reason)
 *      closed   : Owner/Admin đóng tin (hết nhận hồ sơ)
 *    Dữ liệu cũ: active -> open, closed giữ nguyên.
 * 2) hair_models bổ sung: service_name, requirement, benefit, reject_reason, reviewed_at, reviewed_by.
 * 3) hair_model_applications bổ sung form F04: full_name, phone, email, hair_photo (ảnh lưu ổ private), note.
 *    Giữ unique(hair_model_id, user_id) có sẵn -> chặn ứng tuyển trùng ở mức CSDL.
 */
return new class extends Migration
{
    private function isMysql(): bool
    {
        return in_array(DB::getDriverName(), ['mysql', 'mariadb'], true);
    }

    private function constraintExists(string $table, string $name): bool
    {
        return DB::table('information_schema.TABLE_CONSTRAINTS')
            ->whereRaw('CONSTRAINT_SCHEMA = DATABASE()')
            ->where('TABLE_NAME', $table)
            ->where('CONSTRAINT_NAME', $name)
            ->exists();
    }

    public function up(): void
    {
        // ---------- 1. Bỏ CHECK cũ (active, closed) trước khi đổi dữ liệu ----------
        if ($this->isMysql() && $this->constraintExists('hair_models', 'chk_hair_models_status')) {
            // DROP CONSTRAINT chạy được trên MariaDB (XAMPP) và MySQL >= 8.0.19
            DB::statement('ALTER TABLE hair_models DROP CONSTRAINT chk_hair_models_status');
        }

        // ---------- 2. Cột mới cho tin tuyển mẫu ----------
        Schema::table('hair_models', function (Blueprint $table) {
            if (! Schema::hasColumn('hair_models', 'service_name')) {
                $table->string('service_name', 100)->nullable()->after('description');
            }
            if (! Schema::hasColumn('hair_models', 'requirement')) {
                $table->text('requirement')->nullable()->after('service_name');
            }
            if (! Schema::hasColumn('hair_models', 'benefit')) {
                $table->string('benefit', 255)->nullable()->after('requirement');   // Chi phí / quyền lợi
            }
            if (! Schema::hasColumn('hair_models', 'reject_reason')) {
                $table->string('reject_reason', 500)->nullable()->after('status');
            }
            if (! Schema::hasColumn('hair_models', 'reviewed_at')) {
                $table->timestamp('reviewed_at')->nullable()->after('reject_reason');
            }
            if (! Schema::hasColumn('hair_models', 'reviewed_by')) {
                $table->foreignId('reviewed_by')->nullable()->after('reviewed_at')
                    ->constrained('users')->nullOnDelete();
            }
        });

        // ---------- 3. Chuyển dữ liệu & mặc định trạng thái ----------
        DB::table('hair_models')->where('status', 'active')->update(['status' => 'open']);
        DB::table('hair_models')
            ->whereNotIn('status', ['pending', 'open', 'rejected', 'closed'])
            ->update(['status' => 'closed']);

        Schema::table('hair_models', function (Blueprint $table) {
            $table->string('status', 20)->default('pending')->change();
        });

        if ($this->isMysql() && ! $this->constraintExists('hair_models', 'chk_hair_models_status')) {
            DB::statement("ALTER TABLE hair_models
                ADD CONSTRAINT chk_hair_models_status
                CHECK (status IN ('pending', 'open', 'rejected', 'closed'))");
        }

        // ---------- 4. Form ứng tuyển F04 ----------
        Schema::table('hair_model_applications', function (Blueprint $table) {
            if (! Schema::hasColumn('hair_model_applications', 'full_name')) {
                $table->string('full_name', 100)->nullable()->after('user_id');
            }
            if (! Schema::hasColumn('hair_model_applications', 'phone')) {
                $table->string('phone', 20)->nullable()->after('full_name');
            }
            if (! Schema::hasColumn('hair_model_applications', 'email')) {
                $table->string('email', 255)->nullable()->after('phone');
            }
            if (! Schema::hasColumn('hair_model_applications', 'hair_photo')) {
                // Đường dẫn trên ổ "local" (storage/app/private) - không public
                $table->string('hair_photo')->nullable()->after('email');
            }
            if (! Schema::hasColumn('hair_model_applications', 'note')) {
                $table->string('note', 500)->nullable()->after('hair_photo');
            }
        });
    }

    public function down(): void
    {
        if ($this->isMysql() && $this->constraintExists('hair_models', 'chk_hair_models_status')) {
            DB::statement('ALTER TABLE hair_models DROP CONSTRAINT chk_hair_models_status');
        }

        DB::table('hair_models')->where('status', 'open')->update(['status' => 'active']);
        DB::table('hair_models')->whereIn('status', ['pending', 'rejected'])->update(['status' => 'closed']);

        Schema::table('hair_models', function (Blueprint $table) {
            $table->string('status', 20)->default('active')->change();
            $table->dropConstrainedForeignId('reviewed_by');
            $table->dropColumn(['service_name', 'requirement', 'benefit', 'reject_reason', 'reviewed_at']);
        });

        if ($this->isMysql()) {
            DB::statement("ALTER TABLE hair_models
                ADD CONSTRAINT chk_hair_models_status CHECK (status IN ('active', 'closed'))");
        }

        Schema::table('hair_model_applications', function (Blueprint $table) {
            $table->dropColumn(['full_name', 'phone', 'email', 'hair_photo', 'note']);
        });
    }
};
