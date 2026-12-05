<?php

namespace App\Http\Controllers;

use App\Models\AiConsultation;
use App\Services\HairConsultationAi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use RuntimeException;

/**
 * POST /api/consultation/ai — nút "Bắt đầu tư vấn với AI" ở trang tuvan.html.
 * Nhận ảnh chân dung + yêu cầu của khách, gọi AI phân tích, lưu lịch sử vào bảng ai_consultations
 * và trả về bảng kiểu tóc 3 tầng kèm ảnh minh hoạ.
 */
class AiConsultationController extends Controller
{
    public function __construct(private HairConsultationAi $ai)
    {
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png', 'max:5120'],
            'prompt' => ['nullable', 'string', 'max:300'],
            'gender' => ['nullable', Rule::in(['nu', 'nam'])],
            'selected_style' => ['nullable', Rule::in(array_keys(HairConsultationAi::CATALOG))],
            'consent' => ['accepted'],   // khách phải đồng ý cho phép gửi ảnh tới dịch vụ AI
        ], [
            'image.required' => 'Vui lòng tải hoặc chụp ảnh chân dung.',
            'image.max' => 'Ảnh tối đa 5MB.',
            'consent.accepted' => 'Bạn cần đồng ý cho phép xử lý ảnh để dùng tư vấn AI.',
        ]);

        if (! $this->ai->isConfigured()) {
            return response()->json([
                'code' => 'ai_not_configured',
                'message' => 'Máy chủ chưa cấu hình khoá API của dịch vụ AI (OPENAI_API_KEY).',
            ], 503);
        }

        $file = $request->file('image');
        $bytes = $file->get();
        $mime = $file->getMimeType() === 'image/png' ? 'image/png' : 'image/jpeg';

        try {
            $analysis = $this->ai->analyze($bytes, $mime, $data['gender'] ?? null,
                $data['selected_style'] ?? null, $data['prompt'] ?? null);
        } catch (RuntimeException $e) {
            report($e);

            return response()->json(['code' => 'ai_error', 'message' => $e->getMessage()], 502);
        }

        if (! ($analysis['face_detected'] ?? false)) {
            return response()->json([
                'code' => 'no_face',
                'message' => 'AI không nhận diện được khuôn mặt rõ trong ảnh. Hãy dùng ảnh chính diện, đủ sáng.',
            ], 422);
        }

        $illustrations = $this->ai->illustrate($bytes, $mime, $analysis);

        // Lưu ảnh vào ổ "local" (storage/app/private) — không công khai ra Internet
        $uploadedPath = $file->store('consultations', 'local');
        $resultPath = null;
        foreach ($illustrations as $tier => $b64) {
            if ($b64) {
                $path = 'consultations/'.pathinfo($uploadedPath, PATHINFO_FILENAME)."-{$tier}.png";
                Storage::disk('local')->put($path, base64_decode($b64));
                $resultPath ??= $path;
            }
        }

        $consultation = AiConsultation::create([
            'user_id' => $request->user('sanctum')?->id,   // Guest được dùng thử nên có thể null
            'uploaded_image' => $uploadedPath,
            'recommended_style' => $analysis['best'][0]['name'] ?? null,
            'result_image' => $resultPath,
            'analysis_result' => $analysis + ['prompt' => $data['prompt'] ?? null],
        ]);

        return response()->json([
            'consultation_id' => $consultation->id,
            'source' => 'ai',
            'analysis' => $analysis,
            'illustrations' => array_map(fn ($b64) => $b64 ? 'data:image/png;base64,'.$b64 : null, $illustrations),
        ]);
    }
}
