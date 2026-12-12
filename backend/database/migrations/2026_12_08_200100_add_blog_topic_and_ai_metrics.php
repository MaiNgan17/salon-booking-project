<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * DY08 / DY09 / DY11
 * - blogs: chủ đề (topic) và salon được gắn (salon_id) để bảng tin lọc theo chủ đề & hiện nút đặt lịch.
 * - ai_consultations: dáng mặt (lọc / thống kê) và thời gian xử lý thực tế (đo hiệu năng F03).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('blogs', function (Blueprint $table) {
            if (! Schema::hasColumn('blogs', 'topic')) {
                $table->string('topic', 50)->nullable()->after('image')->index();
            }
            if (! Schema::hasColumn('blogs', 'salon_id')) {
                $table->foreignId('salon_id')->nullable()->after('topic')
                    ->constrained('salons')->nullOnDelete();
            }
        });

        Schema::table('ai_consultations', function (Blueprint $table) {
            if (! Schema::hasColumn('ai_consultations', 'face_shape')) {
                $table->string('face_shape', 20)->nullable()->after('recommended_style');
            }
            if (! Schema::hasColumn('ai_consultations', 'processing_time_ms')) {
                $table->unsignedInteger('processing_time_ms')->nullable()->after('analysis_result');
            }
        });
    }

    public function down(): void
    {
        Schema::table('ai_consultations', function (Blueprint $table) {
            $table->dropColumn(['face_shape', 'processing_time_ms']);
        });

        Schema::table('blogs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('salon_id');
            $table->dropIndex(['topic']);
            $table->dropColumn('topic');
        });
    }
};
