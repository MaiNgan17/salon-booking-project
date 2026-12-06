<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Đồng bộ các trường còn thiếu theo ERD FINAALL (13 bảng, 126 trường nghiệp vụ).
     * Giữ lại các cột hỗ trợ đang được Model/Seeder sử dụng để tránh làm hỏng luồng hiện tại.
     */
    public function up(): void
    {
        Schema::table('salons', function (Blueprint $table) {
            $table->string('slug')->nullable()->unique()->after('name');
            $table->string('district')->nullable()->after('slug');
            $table->string('image')->nullable()->after('description');
            $table->decimal('latitude', 10, 7)->nullable()->after('image');
            $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
        });

        Schema::table('services', function (Blueprint $table) {
            $table->string('category')->nullable()->after('salon_id');
        });

        Schema::table('stylists', function (Blueprint $table) {
            $table->unsignedInteger('experience_years')->nullable()->after('avatar');
        });

        Schema::table('vouchers', function (Blueprint $table) {
            $table->timestamp('start_date')->nullable()->after('used_count');
            $table->timestamp('end_date')->nullable()->after('start_date');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->timestamp('expires_at')->nullable()->after('status');
        });

        Schema::table('hair_models', function (Blueprint $table) {
            $table->unsignedInteger('slots')->nullable()->after('image');
            $table->date('deadline')->nullable()->after('slots');
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->string('payment_method', 20)->nullable()->after('amount');
        });

        // Sao chép dữ liệu hiện có sang tên trường theo ERD; vẫn giữ các cột cũ
        // (starts_at, expires_at, method) để tương thích với Model/Seeder đang chạy.
        DB::table('vouchers')->update([
            'start_date' => DB::raw('starts_at'),
            'end_date' => DB::raw('expires_at'),
        ]);

        DB::table('payments')->update([
            'payment_method' => DB::raw('method'),
        ]);
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->dropColumn('payment_method');
        });

        Schema::table('hair_models', function (Blueprint $table) {
            $table->dropColumn(['slots', 'deadline']);
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn('expires_at');
        });

        Schema::table('vouchers', function (Blueprint $table) {
            $table->dropColumn(['start_date', 'end_date']);
        });

        Schema::table('stylists', function (Blueprint $table) {
            $table->dropColumn('experience_years');
        });

        Schema::table('services', function (Blueprint $table) {
            $table->dropColumn('category');
        });

        Schema::table('salons', function (Blueprint $table) {
            $table->dropUnique(['slug']);
            $table->dropColumn(['slug', 'district', 'image', 'latitude', 'longitude']);
        });
    }
};
