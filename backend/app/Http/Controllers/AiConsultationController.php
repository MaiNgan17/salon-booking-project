<?php

namespace App\Http\Controllers;

use App\Models\AiConsultation;
use App\Services\AiServiceException;
use App\Services\HairConsultationAi;
use App\Services\HairSalonMatcher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Tư vấn kiểu tóc bằng AI (F03) - DY01, DY03 → DY08.
 *
 *  POST   /api/consultation/ai           Gửi ảnh (FormData) → phân tích AI + ảnh thử kiểu tóc + salon thật
 *  GET    /consultation/suggestions      Chế độ thủ công: chọn dáng mặt → 3–5 kiểu + salon (fallback DY07)
 *  GET    /consultation/history          Lịch sử tư vấn của người dùng hiện tại
 *  GET    /consultation/{id}/image/{kind} Xem ảnh gốc / ảnh AI (chỉ chủ sở hữu)
 *  DELETE /consultation/{id}             Xoá lịch sử + ảnh của chính mình
 *
 * Ảnh lưu ở ổ "local" (storage/app/private) - không có URL public. Guest chỉ xem được lượt tư vấn
 * nằm trong session hiện tại của mình; người đã đăng nhập xem được lượt có user_id của mình.
 */
class AiConsultationController extends Controller
{
    /** Session key lưu id các lượt tư vấn của khách chưa đăng nhập */
    private const SESSION_KEY = 'ai_consultation_ids';

    public const MAX_UPLOAD_KB = 5120;   // 5MB - khớp MAX_SIZE_BYTES trong js/tuvan.js

    public function __construct(
        private HairConsultationAi $ai,
        private HairSalonMatcher $salons,
    ) {
    }

    // ---------------------------------------------------------------------
    // POST /api/consultation/ai
    // ---------------------------------------------------------------------
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
    if (! $user) {
        return response()->json([
            'code' => 'unauthenticated',
            'message' => 'Vui lòng đăng nhập tài khoản khách hàng để sử dụng tính năng tư vấn AI.',
        ], 401);
    }

    if ($user->role !== 'customer') {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'Chỉ tài khoản khách hàng mới được phép sử dụng tính năng tư vấn AI.',
        ], 403);
    }
        $data = $request->validate([
            'image' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp',
                'max:'.self::MAX_UPLOAD_KB, 'dimensions:min_width=200,min_height=200,max_width=8000,max_height=8000'],
            'prompt' => ['nullable', 'string', 'max:300'],
            'gender' => ['nullable', Rule::in(['nu', 'nam'])],
            'selected_style' => ['nullable', Rule::in(array_keys(HairConsultationAi::CATALOG))],
            'consent' => ['accepted'],   // khách phải đồng ý cho phép gửi ảnh tới dịch vụ AI
        ], [
            'image.required' => 'Vui lòng tải hoặc chụp ảnh chân dung.',
            'image.file' => 'Tệp tải lên không hợp lệ.',
            'image.mimes' => 'Chỉ chấp nhận ảnh JPG, JPEG, PNG hoặc WEBP.',
            'image.mimetypes' => 'Chỉ chấp nhận ảnh JPG, JPEG, PNG hoặc WEBP.',
            'image.max' => 'Ảnh tối đa 5MB.',
            'image.dimensions' => 'Ảnh cần tối thiểu 200×200 pixel để AI nhận diện khuôn mặt.',
            'prompt.max' => 'Mô tả mong muốn tối đa 300 ký tự.',
            'gender.in' => 'Nhóm kiểu tóc chỉ nhận giá trị nam hoặc nữ.',
            'selected_style.in' => 'Kiểu tóc bạn chọn không nằm trong danh mục.',
            'consent.accepted' => 'Bạn cần đồng ý cho phép xử lý ảnh để dùng tư vấn AI.',
        ]);

        if (! $this->ai->isConfigured()) {
            return $this->aiError('ai_not_configured', 'Tính năng tư vấn AI chưa được cấu hình trên máy chủ.', 503);
        }

        $file = $request->file('image');
        $bytes = $file->get();
        $mime = $file->getMimeType();
        $gender = $data['gender'] ?? null;
        $startedAt = hrtime(true);

        // 1. Phân tích ảnh
        try {
            $analysis = $this->ai->analyze($bytes, $mime, $gender, $data['selected_style'] ?? null, $data['prompt'] ?? null);
        } catch (AiServiceException $e) {
            return $this->aiError($e->errorCode, $e->getMessage(), $e->httpStatus, $e->retryAfter);
        }
        $analysisMs = $this->elapsedMs($startedAt);

        if (! ($analysis['face_detected'] ?? false)) {
            return $this->aiError('no_face', 'AI không nhận diện được khuôn mặt rõ trong ảnh. Hãy dùng ảnh chính diện, đủ sáng, chỉ một người - hoặc chọn dáng mặt thủ công.', 422);
        }

        // 2. Ghép kiểu tóc lên khuôn mặt thật (tuỳ chọn, lỗi không làm mất kết quả phân tích)
        $imageStartedAt = hrtime(true);
        $illustration = $this->ai->illustrate($bytes, $mime, $analysis);
        $imageMs = $illustration['status'] === 'disabled' ? 0 : $this->elapsedMs($imageStartedAt);

        // 3. Salon + dịch vụ thật trong MySQL cho từng kiểu phù hợp nhất
        $styleGender = $gender ?? HairConsultationAi::styleGender($analysis['best'][0]['style_id'] ?? '');
        $analysis['best'] = $this->salons->attach($analysis['best'], $styleGender);

        // 4. Lưu ảnh vào ổ private + lịch sử tư vấn
        $baseName = 'consultations/'.now()->format('Y/m').'/'.Str::uuid();
        $uploadedPath = $baseName.'.'.($file->guessExtension() ?: 'jpg');
        Storage::disk('local')->put($uploadedPath, $bytes);

        $resultPath = null;
        if ($illustration['status'] === 'ok') {
            $resultPath = $baseName.'-tryon.'.($illustration['mime'] === 'image/png' ? 'png' : ($illustration['mime'] === 'image/webp' ? 'webp' : 'jpg'));
            Storage::disk('local')->put($resultPath, base64_decode($illustration['image']));
        }

        $totalMs = $this->elapsedMs($startedAt);
        $timings = ['analysis_ms' => $analysisMs, 'image_ms' => $imageMs, 'total_ms' => $totalMs];

        $consultation = AiConsultation::create([
            'user_id' => $request->user()?->id,
            'uploaded_image' => $uploadedPath,
            'recommended_style' => $analysis['best'][0]['name'] ?? null,
            'face_shape' => $analysis['face_shape'] ?? null,
            'result_image' => $resultPath,
            'processing_time_ms' => $totalMs,
            'analysis_result' => $analysis + [
                'source' => 'ai',
                'prompt' => $data['prompt'] ?? null,
                'gender' => $gender,
                'model' => config('services.openai.model'),
                'image_model' => $illustration['status'] === 'ok' ? config('services.openai.image_model') : null,
                'illustration_status' => $illustration['status'],
                'illustration_styles' => $illustration['styles'],
                'timings' => $timings,
            ],
        ]);

        if (! $request->user() && $request->hasSession()) {
            $request->session()->push(self::SESSION_KEY, $consultation->id);
        }

        // Ghi log đo hiệu năng F03 (không chứa ảnh / key / thông tin cá nhân)
        Log::info('ai.consultation.completed', ['consultation_id' => $consultation->id] + $timings + [
            'model' => config('services.openai.model'),
            'illustration' => $illustration['status'],
        ]);

        return response()->json([
            'consultation_id' => $consultation->id,
            'source' => 'ai',
            'analysis' => $analysis,
            'illustration' => [
                'status' => $illustration['status'],
                'message' => $illustration['message'],
                'styles' => $illustration['styles'],
                'url' => $resultPath ? $this->imageUrl($consultation->id, 'result') : null,
            ],
            'processing_time_ms' => $totalMs,
            'timings' => $timings,
        ], 201)->header('Cache-Control', 'no-store');
    }

    // ---------------------------------------------------------------------
    // GET /consultation/suggestions?face_shape=round&gender=nu  (fallback thủ công)
    // ---------------------------------------------------------------------
    public function suggestions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'face_shape' => ['required', Rule::in(array_keys(HairConsultationAi::FACE_SHAPES))],
            'gender' => ['required', Rule::in(['nu', 'nam'])],
        ], [
            'face_shape.required' => 'Vui lòng chọn dáng mặt.',
            'face_shape.in' => 'Dáng mặt không hợp lệ.',
            'gender.required' => 'Vui lòng chọn nhóm kiểu tóc nam hoặc nữ.',
            'gender.in' => 'Nhóm kiểu tóc chỉ nhận giá trị nam hoặc nữ.',
        ]);

        $items = $this->ai->manualSuggestions($data['face_shape'], $data['gender']);

        return response()->json([
            'source' => 'manual',
            'face_shape' => $data['face_shape'],
            'face_shape_label' => HairConsultationAi::FACE_SHAPES[$data['face_shape']],
            'gender' => $data['gender'],
            'suggestions' => $this->salons->attach($items, $data['gender']),
            'note' => 'Gợi ý theo dáng mặt bạn tự chọn (không phải kết quả phân tích ảnh bằng AI).',
        ]);
    }

    // ---------------------------------------------------------------------
    // GET /consultation/history
    // ---------------------------------------------------------------------
    public function history(Request $request): JsonResponse
    {
        $query = AiConsultation::query()->latest()->limit(10);

        if ($user = $request->user()) {
            $query->where('user_id', $user->id);
        } else {
            $ids = (array) $request->session()->get(self::SESSION_KEY, []);
            $query->whereNull('user_id')->whereIn('id', $ids ?: [0]);
        }

        $items = $query->get()->map(function (AiConsultation $c) {
            $a = $c->analysis_result ?? [];

            return [
                'id' => $c->id,
                'created_at' => $c->created_at?->toIso8601String(),
                'face_shape' => $c->face_shape,
                'face_shape_label' => $a['face_shape_label'] ?? (HairConsultationAi::FACE_SHAPES[$c->face_shape] ?? null),
                'recommended_style' => $c->recommended_style,
                'best' => collect($a['best'] ?? $a['styles'] ?? [])->take(5)->map(fn ($s) => [
                    'style_id' => $s['style_id'] ?? $s['id'] ?? null,
                    'name' => $s['name'] ?? HairConsultationAi::styleName($s['style_id'] ?? $s['id'] ?? '') ?? null,
                    'score' => $s['score'] ?? null,
                ])->values(),
                'source' => $a['source'] ?? 'ai',
                'processing_time_ms' => $c->processing_time_ms,
                'has_result_image' => filled($c->result_image),
                // Chỉ trả link khi file thật sự tồn tại (dữ liệu seed không có ảnh)
                'uploaded_image_url' => $this->fileExists($c->uploaded_image) ? $this->imageUrl($c->id, 'uploaded') : null,
                'result_image_url' => $this->fileExists($c->result_image) ? $this->imageUrl($c->id, 'result') : null,
            ];
        });

        return response()->json(['data' => $items])->header('Cache-Control', 'no-store');
    }

    // ---------------------------------------------------------------------
    // GET /consultation/{id}/image/{kind}   kind = uploaded | result
    // ---------------------------------------------------------------------
    public function image(Request $request, int $id, string $kind): StreamedResponse|JsonResponse
    {
        $consultation = $this->ownedOrFail($request, $id);
        $path = $kind === 'result' ? $consultation->result_image : $consultation->uploaded_image;

        if (! $path || ! Storage::disk('local')->exists($path)) {
            return response()->json(['message' => 'Không tìm thấy ảnh.'], 404);
        }

        return Storage::disk('local')->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    // ---------------------------------------------------------------------
    // DELETE /consultation/{id}
    // ---------------------------------------------------------------------
    public function destroy(Request $request, int $id): JsonResponse
    {
        $consultation = $this->ownedOrFail($request, $id);
        Storage::disk('local')->delete(array_filter([$consultation->uploaded_image, $consultation->result_image]));
        $consultation->delete();

        return response()->json(['message' => 'Đã xoá lượt tư vấn và ảnh liên quan.']);
    }

    // ---------------------------------------------------------------------

    /** Lượt tư vấn thuộc người dùng hiện tại (hoặc session guest), nếu không -> 404 để không lộ sự tồn tại */
    private function ownedOrFail(Request $request, int $id): AiConsultation
    {
        $consultation = AiConsultation::find($id);
        $user = $request->user();

        $allowed = $consultation && (
            ($user && (int) $consultation->user_id === (int) $user->id)
            || (! $user && $consultation->user_id === null
                && in_array($consultation->id, (array) $request->session()->get(self::SESSION_KEY, []), true))
        );

        abort_unless($allowed, 404, 'Không tìm thấy lượt tư vấn.');

        return $consultation;
    }

    private function fileExists(?string $path): bool
    {
        return filled($path) && Storage::disk('local')->exists($path);
    }

    private function imageUrl(int $id, string $kind): string
    {
        return "/consultation/{$id}/image/{$kind}";
    }

    private function elapsedMs(int $start): int
    {
        return (int) round((hrtime(true) - $start) / 1e6);
    }

    /** Lỗi AI kèm cờ fallback để Frontend mở chế độ chọn dáng mặt thủ công */
    private function aiError(string $code, string $message, int $status, ?int $retryAfter = null): JsonResponse
    {
        $response = response()->json([
            'code' => $code,
            'message' => $message,
            'fallback' => true,
        ], $status);

        return $retryAfter ? $response->header('Retry-After', (string) $retryAfter) : $response;
    }
}
