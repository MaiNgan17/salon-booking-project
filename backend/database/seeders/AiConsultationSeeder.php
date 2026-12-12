<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Lịch sử tư vấn AI mẫu: 1 lượt của khách đã đăng nhập, 1 lượt của Guest (user_id NULL).
 * analysis_result lưu dạng JSON: dáng mặt, độ tin cậy và điểm phù hợp từng kiểu tóc
 * (cùng mã kiểu tóc với trang tuvan.html).
 */
class AiConsultationSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $customer = DB::table('users')->where('email', 'customer@salonbook.test')->value('id');

        DB::table('ai_consultations')->insert([
            [
                'user_id' => $customer,
                'uploaded_image' => 'consultations/demo-customer.jpg',
                'recommended_style' => 'Curtain Bangs',
                'face_shape' => 'oval',
                'processing_time_ms' => null,
                'result_image' => 'consultations/demo-customer-curtain-bangs.jpg',
                'analysis_result' => json_encode([
                    'face_shape' => 'oval',
                    'confidence' => 0.86,
                    'styles' => [
                        ['id' => 'curtain-bangs', 'score' => 92],
                        ['id' => 'layer-bob', 'score' => 88],
                        ['id' => 'wavy-lob', 'score' => 81],
                    ],
                    'note' => 'Dữ liệu seed minh hoạ (không phải kết quả AI thật)',
                    'source' => 'seed',
                ], JSON_UNESCAPED_UNICODE),
                'created_at' => $now->copy()->subDays(2),
                'updated_at' => $now->copy()->subDays(2),
            ],
            [
                'user_id' => null,
                'uploaded_image' => 'consultations/demo-guest.jpg',
                'recommended_style' => 'Soft Layer',
                'face_shape' => 'round',
                'processing_time_ms' => null,
                'result_image' => null,
                'analysis_result' => json_encode([
                    'face_shape' => 'round',
                    'confidence' => 0.79,
                    'styles' => [
                        ['id' => 'soft-layer', 'score' => 90],
                        ['id' => 'beach-waves', 'score' => 84],
                    ],
                    'note' => 'Dữ liệu seed minh hoạ (không phải kết quả AI thật)',
                    'source' => 'seed',
                ], JSON_UNESCAPED_UNICODE),
                'created_at' => $now->copy()->subDay(),
                'updated_at' => $now->copy()->subDay(),
            ],
        ]);
    }
}
