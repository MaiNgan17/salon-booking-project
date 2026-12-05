<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Gọi OpenAI để tư vấn kiểu tóc từ ảnh chân dung (giống trend "Phân tích kiểu tóc cá nhân bằng ChatGPT").
 *
 *  1) analyze(): mô hình thị giác đọc ảnh + yêu cầu của khách, trả về JSON có cấu trúc:
 *     loại khuôn mặt, đặc điểm nổi bật, gợi ý tổng quan và 3 tầng kiểu tóc
 *     PHÙ HỢP NHẤT / KHÁ PHÙ HỢP / KHÔNG PHÙ HỢP (mỗi tầng 4 kiểu, kèm mô tả ngắn và lý do).
 *  2) illustrate(): (tuỳ chọn) tạo 3 ảnh hàng ngang, mỗi ảnh 4 khung là CHÍNH khuôn mặt khách
 *     với 4 kiểu tóc của một tầng — gọi song song để giảm thời gian chờ.
 *
 * Mỗi kiểu tóc AI trả về được ánh xạ sang mã kiểu tóc của SalonBook (style_id) để Front-end
 * luôn có ảnh minh hoạ và gợi ý salon tương ứng, kể cả khi không bật tạo ảnh.
 */
class HairConsultationAi
{
    /** Danh mục kiểu tóc của SalonBook — phải khớp HAIRSTYLES trong js/tuvan.js */
    public const CATALOG = [
        'layer-bob' => ['Layer Bob', 'nu', 'tóc ngắn ngang cằm, tỉa tầng nhẹ'],
        'curtain-bangs' => ['Curtain Bangs', 'nu', 'mái thưa rẽ hai bên, tóc dài'],
        'wavy-lob' => ['Wavy Lob', 'nu', 'tóc chấm vai, sóng lơi'],
        'soft-layer' => ['Soft Layer', 'nu', 'tóc dài tỉa tầng mềm'],
        'french-bob' => ['French Bob', 'nu', 'bob ngắn kiểu Pháp, mái ngố'],
        'beach-waves' => ['Beach Waves', 'nu', 'tóc dài sóng biển bồng bềnh'],
        'side-part' => ['Side Part', 'nam', 'rẽ ngôi lệch, mái phồng chải rủ một bên trán, hai bên gọn'],
        'two-block' => ['Two Block', 'nam', 'kiểu Hàn, hai bên ngắn, mái rủ'],
        'undercut' => ['Undercut', 'nam', 'hai bên fade sát, phần trên vuốt ngược'],
        'textured-crop' => ['Textured Crop', 'nam', 'trên ngắn có texture, mái bằng, fade'],
        'quiff' => ['Textured Quiff', 'nam', 'phần trên vuốt dựng rối, hai bên mid skin fade'],
        'buzz-cut' => ['Buzz Cut', 'nam', 'phần trên cắt sát đều, hai bên fade xuống da'],
    ];

    public function isConfigured(): bool
    {
        return filled(config('services.openai.key'));
    }

    /**
     * @param  string  $imageBytes  nội dung file ảnh JPG/PNG
     * @param  string|null  $gender  nu | nam | null (để AI tự nhận định)
     * @param  string|null  $selectedStyle  mã kiểu tóc khách đang quan tâm (để AI nhận xét riêng)
     * @param  string|null  $prompt  yêu cầu khách nhập thêm
     */
    public function analyze(string $imageBytes, string $mime, ?string $gender, ?string $selectedStyle, ?string $prompt): array
    {
        $catalogText = collect(self::CATALOG)
            ->map(fn ($v, $id) => "- {$id}: {$v[0]} ({$v[1]}) — {$v[2]}")
            ->implode("\n");

        $system = <<<TXT
Bạn là stylist tóc chuyên nghiệp của nền tảng đặt lịch salon SalonBook tại Việt Nam.
Nhiệm vụ: nhìn ảnh chân dung, xác định dáng khuôn mặt, đường chân tóc, chất tóc nhìn thấy được,
rồi chia kiểu tóc thành 3 tầng: PHÙ HỢP NHẤT (best), KHÁ PHÙ HỢP (good), KHÔNG PHÙ HỢP (unsuitable),
mỗi tầng đúng 4 kiểu khác nhau. Trả lời hoàn toàn bằng tiếng Việt, ngắn gọn, cụ thể, lịch sự.
Quy tắc:
- Kiểu nào có trong danh mục SalonBook dưới đây thì ghi đúng style_id; kiểu ngoài danh mục ghi style_id "other"
  và đặt tên tiếng Việt quen thuộc ở salon (VD: "Tóc layer dài xoăn sóng", "Tóc mái bay").
- short_desc là 2–4 chữ mô tả cảm giác kiểu tóc (VD: "bồng bềnh, nữ tính").
- features: 3–4 đặc điểm nổi bật của khuôn mặt; overall_tips: 3–4 gợi ý tổng quan khi chọn kiểu tóc.
- Chỉ đề xuất kiểu đúng nhóm giới tính đã cho; nếu không cho, tự nhận định từ ảnh.
- Lý do phải gắn với đặc điểm khuôn mặt nhìn thấy trong ảnh và yêu cầu của khách.
- Không nhận xét về cân nặng, sắc đẹp hay đặc điểm nhạy cảm; chỉ nói về khuôn mặt và tóc.
- Nếu ảnh không có khuôn mặt rõ, đặt face_detected = false và để các danh sách rỗng.
Danh mục kiểu tóc SalonBook:
{$catalogText}
TXT;

        $genderText = match ($gender) {
            'nam' => 'Khách chọn nhóm kiểu tóc NAM.',
            'nu' => 'Khách chọn nhóm kiểu tóc NỮ.',
            default => 'Khách chưa chọn nhóm kiểu tóc.',
        };
        $selectedText = $selectedStyle && isset(self::CATALOG[$selectedStyle])
            ? 'Khách đang quan tâm kiểu: '.self::CATALOG[$selectedStyle][0]." (style_id {$selectedStyle}). Hãy nhận xét riêng kiểu này trong selected_style_review."
            : 'Khách chưa chọn kiểu cụ thể, đặt selected_style_review = null.';
        $promptText = $prompt ? "Yêu cầu thêm của khách: \"{$prompt}\". Phản hồi từng ý trong prompt_notes." : 'Khách không nhập yêu cầu thêm, để prompt_notes rỗng.';

        $user = "Hãy dùng ảnh chân dung này để phân tích kiểu tóc cá nhân cho tôi: loại khuôn mặt, đặc điểm nổi bật, "
            ."gợi ý tổng quan, rồi tạo bảng danh sách 4 kiểu PHÙ HỢP NHẤT, 4 kiểu KHÁ PHÙ HỢP và 4 kiểu KHÔNG PHÙ HỢP, "
            ."kèm mô tả ngắn và lý do cho từng kiểu.\n{$genderText}\n{$selectedText}\n{$promptText}";

        $styleIds = [...array_keys(self::CATALOG), 'other'];
        $item = [
            'type' => 'object',
            'additionalProperties' => false,
            'required' => ['style_id', 'name', 'short_desc', 'reason', 'score'],
            'properties' => [
                'style_id' => ['type' => 'string', 'enum' => $styleIds],
                'name' => ['type' => 'string'],
                'short_desc' => ['type' => 'string'],
                'reason' => ['type' => 'string'],
                'score' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 100],
            ],
        ];
        $tier = ['type' => 'array', 'items' => $item];

        $schema = [
            'type' => 'object',
            'additionalProperties' => false,
            'required' => ['face_detected', 'face_shape', 'face_shape_label', 'features', 'overall_tips', 'summary',
                'best', 'good', 'unsuitable', 'selected_style_review', 'prompt_notes', 'care_tips'],
            'properties' => [
                'face_detected' => ['type' => 'boolean'],
                'face_shape' => ['type' => 'string', 'enum' => ['oval', 'round', 'square', 'long', 'heart', 'diamond', 'unknown']],
                'face_shape_label' => ['type' => 'string'],
                'features' => ['type' => 'array', 'items' => ['type' => 'string']],
                'overall_tips' => ['type' => 'array', 'items' => ['type' => 'string']],
                'summary' => ['type' => 'string'],
                'best' => $tier,
                'good' => $tier,
                'unsuitable' => $tier,
                'selected_style_review' => [
                    'anyOf' => [
                        ['type' => 'null'],
                        [
                            'type' => 'object',
                            'additionalProperties' => false,
                            'required' => ['style_id', 'verdict', 'comment'],
                            'properties' => [
                                'style_id' => ['type' => 'string', 'enum' => $styleIds],
                                'verdict' => ['type' => 'string', 'enum' => ['phu_hop', 'can_nhac', 'khong_phu_hop']],
                                'comment' => ['type' => 'string'],
                            ],
                        ],
                    ],
                ],
                'prompt_notes' => ['type' => 'array', 'items' => ['type' => 'string']],
                'care_tips' => ['type' => 'array', 'items' => ['type' => 'string']],
            ],
        ];

        $dataUrl = 'data:'.$mime.';base64,'.base64_encode($imageBytes);

        $response = $this->client()->post('/chat/completions', [
            'model' => config('services.openai.model'),
            'temperature' => 0.4,
            'messages' => [
                ['role' => 'system', 'content' => $system],
                ['role' => 'user', 'content' => [
                    ['type' => 'text', 'text' => $user],
                    ['type' => 'image_url', 'image_url' => ['url' => $dataUrl, 'detail' => 'low']],
                ]],
            ],
            'response_format' => [
                'type' => 'json_schema',
                'json_schema' => ['name' => 'hair_consultation', 'strict' => true, 'schema' => $schema],
            ],
        ]);

        $this->throwIfFailed($response);

        $content = $response->json('choices.0.message.content');
        $data = json_decode((string) $content, true);
        if (! is_array($data)) {
            throw new RuntimeException('AI trả về dữ liệu không đúng định dạng.');
        }

        return $data;
    }

    /**
     * Tạo ảnh minh hoạ cho 3 tầng (best, good, unsuitable): mỗi ảnh là một hàng ngang 4 khung,
     * mỗi khung là chính khách với một kiểu tóc. 3 yêu cầu chạy song song.
     * Trả về ['best' => base64|null, 'good' => ..., 'unsuitable' => ...]. Lỗi tầng nào thì tầng đó null.
     */
    public function illustrate(string $imageBytes, string $mime, array $analysis): array
    {
        $tiers = ['best', 'good', 'unsuitable'];
        $result = array_fill_keys($tiers, null);
        if (! config('services.openai.generate_image') || ! ($analysis['face_detected'] ?? false)) {
            return $result;
        }

        $ext = $mime === 'image/png' ? 'png' : 'jpg';
        $prompts = [];
        foreach ($tiers as $t) {
            $names = collect($analysis[$t] ?? [])->take(4)->pluck('name')->values();
            if ($names->isEmpty()) {
                continue;
            }
            $labels = $names->map(fn ($n, $i) => ($i + 1).') '.$n)->implode('; ');
            $prompts[$t] = "Ảnh ngang gồm {$names->count()} khung chân dung dọc bằng nhau đặt cạnh nhau từ trái sang phải, "
                ."cách nhau bằng một viền trắng mảnh. Mỗi khung là CHÍNH người trong ảnh gốc (giữ nguyên khuôn mặt, màu da, kính nếu có, "
                ."trang phục, biểu cảm, góc chụp chính diện từ ngực trở lên) với một kiểu tóc theo thứ tự: {$labels}. "
                .'Ảnh chụp salon chân thực, nền trơn sáng, ánh sáng mềm. Không chèn bất kỳ chữ, số hay logo nào.';
        }

        try {
            $responses = Http::pool(fn ($pool) => collect($prompts)->map(fn ($prompt, $t) => $pool->as($t)
                ->baseUrl(rtrim(config('services.openai.base_url'), '/'))
                ->withToken(config('services.openai.key'))
                ->timeout(config('services.openai.timeout'))
                ->attach('image', $imageBytes, "portrait.{$ext}", ['Content-Type' => $mime])
                ->post('/images/edits', [
                    'model' => config('services.openai.image_model'),
                    'prompt' => $prompt,
                    'size' => '1536x1024',
                    'quality' => 'low',
                    'n' => 1,
                ]))->values()->all());
        } catch (\Throwable $e) {
            report($e);

            return $result;
        }

        foreach ($prompts as $t => $_) {
            $res = $responses[$t] ?? null;
            if ($res instanceof \Illuminate\Http\Client\Response && $res->successful()) {
                $result[$t] = $res->json('data.0.b64_json');
            } elseif ($res instanceof \Throwable) {
                report($res);
            }
        }

        return $result;
    }

    private function client()
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('Chưa cấu hình OPENAI_API_KEY trong file .env của Back-end.');
        }

        return Http::baseUrl(rtrim(config('services.openai.base_url'), '/'))
            ->withToken(config('services.openai.key'))
            ->timeout(config('services.openai.timeout'))
            ->acceptJson();
    }

    private function throwIfFailed($response): void
    {
        if ($response->failed()) {
            $message = $response->json('error.message') ?? 'Không gọi được dịch vụ AI.';
            throw new RuntimeException("Lỗi từ dịch vụ AI ({$response->status()}): {$message}");
        }
    }
}
