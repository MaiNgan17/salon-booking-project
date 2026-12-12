<?php

namespace Tests\Feature;

use App\Models\AiConsultation;
use App\Models\Blog;
use App\Models\HairModel;
use App\Models\HairModelApplication;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Kiểm thử DY01 – DY16 & BUG11: tư vấn AI (OpenAI giả lập bằng Http::fake), Blog, Tuyển mẫu tóc.
 * Chạy trên SQLite in-memory (phpunit.xml) với dữ liệu seed đầy đủ.
 */
class AiBlogHairModelTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
    }

    private function user(string $email): User
    {
        return User::where('email', $email)->firstOrFail();
    }

    private function json200(): array
    {
        return ['Accept' => 'application/json'];
    }

    // =====================================================================
    // TUYỂN MẪU TÓC - DY12 → DY15, BUG11
    // =====================================================================

    public function test_public_list_only_shows_open_unexpired_active_salon_posts(): void
    {
        $res = $this->getJson('/hair-models')->assertOk()
            ->assertJsonStructure(['data', 'current_page', 'last_page', 'total']);

        $statuses = collect($res->json('data'))->pluck('status')->unique()->values()->all();
        $this->assertSame(['open'], $statuses);
        $this->assertSame(4, $res->json('total'));   // 4 tin open còn hạn; tin open hết hạn bị loại

        // Salon bị khóa -> tin biến mất khỏi danh sách công khai
        HairModel::find(1)->salon->update(['status' => 'locked']);
        $this->assertNotContains(1, collect($this->getJson('/hair-models')->json('data'))->pluck('id')->all());
    }

    public function test_full_flow_owner_post_admin_approve_customer_apply(): void
    {
        $owner = $this->user('owner1@salonbook.test');
        $admin = $this->user('admin@salonbook.test');
        $customer = $this->user('customer2@salonbook.test');

        // Owner đăng tin -> pending, không công khai
        $id = $this->actingAs($owner)->postJson('/owner/hair-models', [
            'title' => 'Tuyển mẫu nữ uốn sóng nước',
            'service_name' => 'Cắt & tạo kiểu',
            'requirement' => 'Tóc dài ngang vai',
            'benefit' => 'Miễn phí 100%',
            'slots' => 2,
            'deadline' => now('Asia/Ho_Chi_Minh')->addDays(7)->toDateString(),
        ])->assertCreated()->assertJsonPath('hair_model.status', 'pending')->json('hair_model.id');

        $this->assertNotContains($id, collect($this->getJson('/hair-models?per_page=50')->json('data'))->pluck('id')->all());

        // Customer không ứng tuyển được tin chờ duyệt
        $this->actingAs($customer)->post("/hair-models/{$id}/apply", $this->applyPayload(), $this->json200())
            ->assertStatus(422)->assertJsonPath('code', 'hair_model_unavailable');

        // Admin duyệt -> open, hiển thị công khai
        $this->actingAs($admin)->patchJson("/admin/hair-models/{$id}/status", ['status' => 'open'])
            ->assertOk()->assertJsonPath('hair_model.status', 'open');
        $this->assertContains($id, collect($this->getJson('/hair-models?per_page=50')->json('data'))->pluck('id')->all());

        // Customer ứng tuyển với đủ trường F04 + ảnh tóc
        $this->actingAs($customer)->post("/hair-models/{$id}/apply", $this->applyPayload(), $this->json200())
            ->assertCreated()->assertJsonMissingPath('application.hair_photo');

        $application = HairModelApplication::where('hair_model_id', $id)->where('user_id', $customer->id)->firstOrFail();
        $this->assertSame('Trần Minh Anh', $application->full_name);
        $this->assertSame('0912345678', $application->phone);
        Storage::disk('local')->assertExists($application->hair_photo);

        // Ứng tuyển lần 2 -> chặn
        $this->actingAs($customer)->post("/hair-models/{$id}/apply", $this->applyPayload(), $this->json200())
            ->assertStatus(422)->assertJsonPath('code', 'duplicate_application');
        $this->assertSame(1, HairModelApplication::where('hair_model_id', $id)->count());

        // Ảnh tóc: người gửi & chủ salon xem được, khách khác thì không
        $this->actingAs($customer)->get("/hair-model-applications/{$application->id}/photo")->assertOk();
        $this->actingAs($owner)->get("/hair-model-applications/{$application->id}/photo")->assertOk();
        $this->actingAs($this->user('customer@salonbook.test'))
            ->getJson("/hair-model-applications/{$application->id}/photo")->assertNotFound();
        $this->actingAs($this->user('owner2@salonbook.test'))
            ->getJson("/hair-model-applications/{$application->id}/photo")->assertNotFound();

        // Owner chọn ứng viên, thấy hồ sơ trong danh sách quản lý
        $this->actingAs($owner)->getJson('/owner/hair-models')->assertOk()
            ->assertJsonFragment(['full_name' => 'Trần Minh Anh']);
        $this->actingAs($owner)->patchJson("/owner/hair-model-applications/{$application->id}/status", ['status' => 'approved'])
            ->assertOk();

        // Owner sửa tin đang mở -> về pending
        $this->actingAs($owner)->putJson("/owner/hair-models/{$id}", [
            'title' => 'Tuyển mẫu nữ uốn sóng nước (cập nhật)',
            'slots' => 3,
            'deadline' => now('Asia/Ho_Chi_Minh')->addDays(9)->toDateString(),
        ])->assertOk()->assertJsonPath('hair_model.status', 'pending');

        // Owner khác không sửa được
        $this->actingAs($this->user('owner2@salonbook.test'))->patchJson("/owner/hair-models/{$id}/close")->assertNotFound();
    }

    public function test_apply_is_blocked_for_expired_closed_rejected_posts_and_validates_fields(): void
    {
        $customer = $this->user('customer2@salonbook.test');

        foreach (HairModel::whereIn('status', ['rejected', 'closed'])->pluck('id') as $id) {
            $this->actingAs($customer)->post("/hair-models/{$id}/apply", $this->applyPayload(), $this->json200())
                ->assertStatus(422)->assertJsonPath('code', 'hair_model_unavailable');
        }

        $expired = HairModel::where('status', 'open')->whereDate('deadline', '<', now('Asia/Ho_Chi_Minh')->toDateString())->firstOrFail();
        $this->actingAs($customer)->post("/hair-models/{$expired->id}/apply", $this->applyPayload(), $this->json200())
            ->assertStatus(422)->assertJsonPath('message', 'Tin tuyển mẫu đã hết hạn ứng tuyển.');

        // Thiếu trường / sai định dạng -> 422 theo từng trường
        $this->actingAs($customer)->post('/hair-models/1/apply', [
            'full_name' => '',
            'phone' => '123',
            'email' => 'khong-hop-le',
            'hair_photo' => UploadedFile::fake()->create('toc.gif', 100, 'image/gif'),
        ], $this->json200())->assertStatus(422)
            ->assertJsonValidationErrors(['full_name', 'phone', 'email', 'hair_photo']);

        // Guest -> 401, sai vai trò -> 403
        auth()->logout();
        $this->postJson('/hair-models/1/apply')->assertUnauthorized();
        $this->actingAs($this->user('owner1@salonbook.test'))->postJson('/hair-models/1/apply')->assertForbidden();
    }

    public function test_admin_moderation_rules(): void
    {
        $admin = $this->user('admin@salonbook.test');
        $pending = HairModel::where('status', 'pending')->firstOrFail();

        $this->actingAs($admin)->getJson('/admin/hair-models')->assertOk()
            ->assertJsonPath('items.data.0.status', 'pending');

        $this->actingAs($admin)->patchJson("/admin/hair-models/{$pending->id}/status", ['status' => 'rejected'])
            ->assertStatus(422)->assertJsonValidationErrors('reject_reason');

        $this->actingAs($admin)->patchJson("/admin/hair-models/{$pending->id}/status", ['status' => 'closed'])
            ->assertStatus(422);   // pending -> closed không hợp lệ

        $this->actingAs($admin)->patchJson("/admin/hair-models/{$pending->id}/status", [
            'status' => 'rejected', 'reject_reason' => 'Thiếu mô tả chi phí',
        ])->assertOk()->assertJsonPath('hair_model.reject_reason', 'Thiếu mô tả chi phí');

        $expired = HairModel::where('status', 'open')->whereDate('deadline', '<', now('Asia/Ho_Chi_Minh')->toDateString())->firstOrFail();
        $this->actingAs($admin)->patchJson("/admin/hair-models/{$expired->id}/status", ['status' => 'closed'])->assertOk();
        $this->actingAs($admin)->patchJson("/admin/hair-models/{$expired->id}/status", ['status' => 'open'])
            ->assertStatus(422);   // hết hạn -> không mở lại
    }

    private function applyPayload(): array
    {
        return [
            'full_name' => 'Trần Minh Anh',
            'phone' => '0912345678',
            'email' => 'customer2@salonbook.test',
            'hair_photo' => UploadedFile::fake()->image('toc-hien-tai.jpg', 600, 800),
            'note' => 'Rảnh cuối tuần',
        ];
    }

    // =====================================================================
    // BLOG - DY09 → DY11
    // =====================================================================

    public function test_blog_list_detail_and_filters_use_mysql(): void
    {
        $this->getJson('/blogs?per_page=2')->assertOk()
            ->assertJsonStructure(['data' => [['id', 'title', 'content', 'image_url', 'topic', 'created_at', 'author' => ['full_name']]], 'current_page', 'last_page', 'total'])
            ->assertJsonPath('per_page', 2)
            ->assertJsonPath('last_page', 3);

        $this->assertSame(2, $this->getJson('/blogs?topic='.urlencode('Chăm sóc tóc'))->json('total'));
        $this->assertSame(1, $this->getJson('/blogs?tag=review')->json('total'));

        $this->getJson('/blogs/1')->assertOk()->assertJsonPath('id', 1);
        $this->getJson('/blogs/99999')->assertNotFound()->assertJsonPath('message', 'Không tìm thấy bài viết hoặc bài viết đã bị xóa.');
        $this->getJson('/blogs/abc')->assertNotFound();
    }

    public function test_customer_submits_blog_with_image_and_validation(): void
    {
        $this->postJson('/blogs/submit', ['content' => 'abc'])->assertUnauthorized();

        $customer = $this->user('customer@salonbook.test');
        $this->actingAs($customer)->post('/blogs/submit', ['content' => 'ngắn'], $this->json200())
            ->assertStatus(422)->assertJsonValidationErrors(['content', 'topic']);

        $res = $this->actingAs($customer)->post('/blogs/submit', [
            'content' => 'Vừa cắt layer ở JUNO, rất hài lòng! #layer',
            'topic' => 'Review salon',
            'salon_id' => 2,
            'image' => UploadedFile::fake()->image('toc.webp', 800, 800),
        ], $this->json200())->assertCreated();

        $blog = Blog::findOrFail($res->json('blog.id'));
        $this->assertSame($customer->id, $blog->author_id);
        $this->assertSame('Review salon', $blog->topic);
        Storage::disk('public')->assertExists($blog->image);
        $this->assertStringStartsWith('/storage/blogs/', $res->json('blog.image_url'));

        // Không xóa được bài người khác, xóa được bài của mình
        $this->actingAs($this->user('customer2@salonbook.test'))->deleteJson("/blogs/{$blog->id}")->assertForbidden();
        $this->actingAs($customer)->deleteJson("/blogs/{$blog->id}")->assertOk();
        $this->assertNull(Blog::find($blog->id));

        // Chủ salon / admin không dùng form Customer
        $this->actingAs($this->user('owner1@salonbook.test'))->postJson('/blogs/submit', [])->assertForbidden();
    }

    // =====================================================================
    // TƯ VẤN AI - DY01 → DY08
    // =====================================================================

    private function configureAi(bool $imageGen = true): void
    {
        config([
            'services.openai.key' => 'sk-test-not-real',
            'services.openai.base_url' => 'https://api.openai.test/v1',
            'services.openai.model' => 'gpt-4o-mini',
            'services.openai.image_model' => 'gpt-image-1.5',
            'services.openai.generate_image' => $imageGen,
            'services.openai.per_minute' => 50,
        ]);
    }

    private function fakeAnalysis(bool $face = true): array
    {
        $item = fn ($id, $name, $score) => ['style_id' => $id, 'name' => $name, 'short_desc' => 'gọn gàng', 'reason' => 'Hợp gò má.', 'score' => $score];

        return [
            'face_detected' => $face,
            'face_shape' => $face ? 'round' : 'unknown',
            'face_shape_label' => $face ? 'Mặt tròn' : '',
            'features' => ['Gò má đầy'],
            'overall_tips' => ['Tạo chiều cao'],
            'summary' => 'ok',
            'best' => $face ? [$item('quiff', 'Textured Quiff', 92), $item('side-part', 'Side Part', 88), $item('undercut', 'Undercut', 84), $item('two-block', 'Two Block', 80)] : [],
            'good' => $face ? [$item('textured-crop', 'Textured Crop', 70)] : [],
            'unsuitable' => $face ? [$item('buzz-cut', 'Buzz Cut', 30)] : [],
            'selected_style_review' => null,
            'prompt_notes' => [],
            'care_tips' => [],
        ];
    }

    private function portrait(): UploadedFile
    {
        return UploadedFile::fake()->image('chan-dung.jpg', 640, 800);
    }

    public function test_ai_not_configured_returns_503_with_fallback_flag(): void
    {
        config(['services.openai.key' => null]);

        $this->post('/api/consultation/ai', ['image' => $this->portrait(), 'consent' => '1', 'gender' => 'nam'], $this->json200())
            ->assertStatus(503)->assertJsonPath('code', 'ai_not_configured')->assertJsonPath('fallback', true);
    }

    public function test_ai_consultation_success_saves_history_links_salons_and_protects_images(): void
    {
        $this->configureAi();
        Http::fake([
            'api.openai.test/v1/chat/completions' => Http::response([
                'choices' => [['message' => ['content' => json_encode($this->fakeAnalysis())], 'finish_reason' => 'stop']],
            ]),
            'api.openai.test/v1/images/edits' => Http::response(['data' => [['b64_json' => base64_encode('fake-jpeg-bytes')]]]),
        ]);

        $customer = $this->user('customer@salonbook.test');
        $res = $this->actingAs($customer)->post('/api/consultation/ai', [
            'image' => $this->portrait(), 'consent' => '1', 'gender' => 'nam', 'prompt' => 'Muốn tóc gọn đi làm',
        ], $this->json200())->assertCreated();

        $best = $res->json('analysis.best');
        $this->assertGreaterThanOrEqual(3, count($best));
        $this->assertLessThanOrEqual(5, count($best));
        $this->assertNotEmpty($best[0]['salons']);
        $this->assertStringStartsWith('product-detail.html?id=', $best[0]['salons'][0]['booking_url']);
        // Kiểu tóc nam không gợi ý salon chỉ phục vụ nữ
        $this->assertNotContains('nu', collect($best)->pluck('salons')->flatten(1)->pluck('salon_type')->all());
        $this->assertSame('ok', $res->json('illustration.status'));
        $this->assertIsInt($res->json('processing_time_ms'));

        // Response không lộ API key hay đường dẫn file thật
        $this->assertStringNotContainsString('sk-test-not-real', $res->getContent());
        $this->assertStringNotContainsString('consultations/', (string) json_encode($res->json('analysis')));

        $consultation = AiConsultation::findOrFail($res->json('consultation_id'));
        $this->assertSame($customer->id, $consultation->user_id);
        $this->assertSame('round', $consultation->face_shape);
        $this->assertNotNull($consultation->processing_time_ms);
        Storage::disk('local')->assertExists($consultation->uploaded_image);
        Storage::disk('local')->assertExists($consultation->result_image);

        // Đã gọi /images/edits với gpt-image-1.5 + input_fidelity=high
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/images/edits')
            && collect($request->data())->contains(fn ($part) => ($part['name'] ?? null) === 'model' && $part['contents'] === 'gpt-image-1.5')
            && collect($request->data())->contains(fn ($part) => ($part['name'] ?? null) === 'input_fidelity' && $part['contents'] === 'high'));

        // Lịch sử + ảnh: chủ sở hữu xem được, người khác 404
        $this->actingAs($customer)->getJson('/consultation/history')->assertOk()->assertJsonPath('data.0.id', $consultation->id);
        $this->actingAs($customer)->get("/consultation/{$consultation->id}/image/uploaded")->assertOk();
        $this->actingAs($customer)->get("/consultation/{$consultation->id}/image/result")->assertOk();
        $this->actingAs($this->user('customer2@salonbook.test'))
            ->getJson("/consultation/{$consultation->id}/image/uploaded")->assertNotFound();

        // Xoá lượt tư vấn -> xoá cả ảnh
        $this->actingAs($customer)->deleteJson("/consultation/{$consultation->id}")->assertOk();
        Storage::disk('local')->assertMissing($consultation->uploaded_image);
    }

    public function test_ai_errors_are_mapped_to_friendly_status_codes(): void
    {
        $this->configureAi(false);
        $payload = fn () => ['image' => $this->portrait(), 'consent' => '1', 'gender' => 'nu'];

        Http::fake(['*' => Http::sequence()
            ->push(['error' => ['type' => 'requests', 'code' => 'rate_limit_exceeded', 'message' => 'slow down']], 429)
            ->push(['error' => ['type' => 'insufficient_quota', 'code' => 'insufficient_quota', 'message' => 'quota']], 429)
            ->pushFailedConnection('cURL error 28: Operation timed out after 45000 milliseconds')
            ->push(['error' => ['message' => 'down']], 503)
            ->push(['choices' => [['message' => ['content' => json_encode($this->fakeAnalysis(false))]]]]),
        ]);

        $this->post('/api/consultation/ai', $payload(), $this->json200())
            ->assertStatus(429)->assertJsonPath('code', 'ai_rate_limited')->assertJsonPath('fallback', true);
        $this->post('/api/consultation/ai', $payload(), $this->json200())
            ->assertStatus(429)->assertJsonPath('code', 'ai_quota');
        $this->post('/api/consultation/ai', $payload(), $this->json200())
            ->assertStatus(504)->assertJsonPath('code', 'ai_timeout');
        $this->post('/api/consultation/ai', $payload(), $this->json200())
            ->assertStatus(503)->assertJsonPath('code', 'ai_unavailable');
        $this->post('/api/consultation/ai', $payload(), $this->json200())
            ->assertStatus(422)->assertJsonPath('code', 'no_face')->assertJsonPath('fallback', true);

        $this->assertSame(0, AiConsultation::whereNotNull('processing_time_ms')->count());
    }

    public function test_ai_upload_validation_and_manual_fallback(): void
    {
        $this->configureAi(false);

        $this->post('/api/consultation/ai', [
            'image' => UploadedFile::fake()->create('anh.gif', 50, 'image/gif'), 'consent' => '1',
        ], $this->json200())->assertStatus(422)->assertJsonValidationErrors('image');

        $this->post('/api/consultation/ai', [
            'image' => UploadedFile::fake()->image('lon.jpg', 800, 800)->size(6000), 'consent' => '1',
        ], $this->json200())->assertStatus(422)->assertJsonValidationErrors('image');

        $this->post('/api/consultation/ai', ['image' => $this->portrait()], $this->json200())
            ->assertStatus(422)->assertJsonValidationErrors('consent');

        $res = $this->getJson('/consultation/suggestions?face_shape=square&gender=nu')->assertOk()
            ->assertJsonPath('source', 'manual');
        $this->assertGreaterThanOrEqual(3, count($res->json('suggestions')));
        $this->assertNotEmpty($res->json('suggestions.0.salons'));

        $this->getJson('/consultation/suggestions?face_shape=tam-giac&gender=nu')->assertStatus(422);
    }

    public function test_ai_rate_limit_returns_429_json(): void
    {
        $this->configureAi(false);
        config(['services.openai.per_minute' => 1]);
        Http::fake(['*' => Http::response(['choices' => [['message' => ['content' => json_encode($this->fakeAnalysis())]]]])]);

        $payload = fn () => ['image' => $this->portrait(), 'consent' => '1', 'gender' => 'nam'];
        $this->post('/api/consultation/ai', $payload(), $this->json200())->assertCreated();
        $this->post('/api/consultation/ai', $payload(), $this->json200())
            ->assertStatus(429)->assertJsonPath('code', 'too_many_requests')->assertHeader('Retry-After');
    }
}
