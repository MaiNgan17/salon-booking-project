# Tư vấn kiểu tóc bằng AI — cách chạy

Nút **"Bắt đầu tư vấn với AI"** ở `tuvan.html` gửi ảnh chân dung (tải lên hoặc chụp) cùng yêu cầu của khách
tới Back-end Laravel. Back-end gọi OpenAI với câu lệnh soạn sẵn và trả về bảng
**Phân tích kiểu tóc cá nhân**: loại khuôn mặt, đặc điểm nổi bật, gợi ý tổng quan và 3 tầng
**Phù hợp nhất / Khá phù hợp / Không phù hợp** (mỗi tầng 4 kiểu, kèm ảnh minh hoạ AI tạo trên chính khuôn mặt khách).

> "Thử màu nhuộm AR" là tính năng riêng, chỉ dùng camera trực tiếp và chạy hoàn toàn trên trình duyệt; ảnh tải / chụp ở thẻ 01 chỉ dùng để gửi cho AI.

## Luồng xử lý

```
tuvan.html ──POST /api/consultation/ai (ảnh, prompt, gender, selected_style, consent)──▶ AiConsultationController
                                                                                         │
                         HairConsultationAi::analyze()  ── GPT (đọc ảnh, trả JSON 3 tầng) ┤
                         HairConsultationAi::illustrate() ─ gpt-image-1 (3 ảnh, chạy song song)
                                                                                         │
                         lưu bảng ai_consultations + ảnh vào storage/app/private ◀────────┘
```

| File | Vai trò |
|---|---|
| `backend/app/Services/HairConsultationAi.php` | Prompt gửi AI, JSON schema, ghép kiểu tóc lên mặt thật (`/v1/images/edits`, gpt-image-1.5), gợi ý thủ công |
| `backend/app/Services/HairSalonMatcher.php` | Ghép kiểu tóc với salon/dịch vụ thật trong MySQL |
| `backend/app/Services/AiServiceException.php` | Phân loại lỗi AI (429, timeout, 503…) |
| `backend/app/Http/Controllers/AiConsultationController.php` | Kiểm tra dữ liệu, gọi service, lưu lịch sử |
| `backend/routes/api.php`, `routes/web.php` | `POST /api/consultation/ai` (session + CSRF, giới hạn `AI_CONSULT_PER_MINUTE`), `/consultation/suggestions`, `/consultation/history`, ảnh riêng tư |
| `backend/config/services.php`, `config/cors.php` | Cấu hình OpenAI và các trang được phép gọi API |
| `js/tuvan.js` | Gửi ảnh bằng FormData qua `js/api.js`, hiển thị kết quả AI thật; AI lỗi thì hiện lý do + **chọn dáng mặt thủ công** (không còn kết quả mô phỏng) |

## Chạy thử

1. Trong `backend/.env` điền (KHÔNG commit key):
   ```
   OPENAI_API_KEY=sk-...
   OPENAI_MODEL=gpt-4o-mini
   OPENAI_ENABLE_IMAGE_GEN=true
   OPENAI_IMAGE_MODEL=gpt-image-1.5
   OPENAI_IMAGE_QUALITY=low
   OPENAI_INPUT_FIDELITY=high
   AI_CONSULT_PER_MINUTE=5
   ```
2. `cd backend && php artisan migrate && php artisan serve`.
3. Mở **cùng origin** `http://127.0.0.1:8000/tuvan.html` (không dùng Live Server :5500 để session/CSRF hoạt động), tải ảnh, tick đồng ý, bấm **Bắt đầu tư vấn với AI**.

Kịch bản demo & test case đầy đủ: `docs/DY_DEMO_TESTCASE.md`.

## Bảo mật & chi phí

- Khoá API chỉ nằm ở `.env` phía máy chủ; Front-end không bao giờ thấy khoá.
- Khách phải tick đồng ý gửi ảnh tới dịch vụ AI; ảnh lưu ở `storage/app/private`, chỉ xem qua `/consultation/{id}/image/{kind}` khi đúng chủ sở hữu (hoặc đúng phiên guest); khách tự xóa được.
- Mỗi lượt tư vấn tốn 1 lần gọi GPT (ảnh `detail: low`) và 1 lần ghép ảnh (`quality` theo `OPENAI_IMAGE_QUALITY`).

## Gương thử màu nhuộm AR (js/hair-tryon.js)

- Dùng mô hình **MediaPipe Hair Segmenter** (Google, ~0,8 MB) tách vùng tóc thật trên từng khung hình camera, chạy ngay trên trình duyệt bằng WebGL/WASM, không gửi hình lên máy chủ, không tốn phí API.
- Chỉ nhuộm lại điểm ảnh thuộc vùng tóc: giữ vân tóc và độ bóng gốc, dời độ sáng chung về độ sáng của màu nhuộm rồi phủ sắc màu. Viền tóc được làm mềm và loại các điểm ảnh nền lẫn vào.
- 12 màu: 10 màu một tông + Highlight caramel (sợi sáng kiểu balayage) + Ombre xám khói (chân tối, ngọn sáng). Có thanh "Độ đậm màu", nút giữ để xem tóc gốc, chụp và tải ảnh.
- Cần mở trang qua **https** (GitHub Pages) hoặc **localhost** để trình duyệt cho dùng camera; cần Internet để tải thư viện từ cdn.jsdelivr.net và mô hình từ storage.googleapis.com.
- Thử **kiểu tóc** do phần Tư vấn AI đảm nhận (ảnh minh hoạ do AI tạo), vì vẽ tóc giả lên mặt không đủ chân thật.
