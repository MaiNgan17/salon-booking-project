# Tư vấn kiểu tóc bằng AI — cách chạy

Nút **"Bắt đầu tư vấn với AI"** ở `tuvan.html` gửi ảnh chân dung (tải lên hoặc chụp) cùng yêu cầu của khách
tới Back-end Laravel. Back-end gọi OpenAI với câu lệnh soạn sẵn và trả về bảng
**Phân tích kiểu tóc cá nhân**: loại khuôn mặt, đặc điểm nổi bật, gợi ý tổng quan và 3 tầng
**Phù hợp nhất / Khá phù hợp / Không phù hợp** (mỗi tầng 4 kiểu, kèm ảnh minh hoạ AI tạo trên chính khuôn mặt khách).

> Gương AR là tính năng riêng, chỉ dùng camera trực tiếp; ảnh tải / chụp ở thẻ 01 chỉ dùng để gửi cho AI.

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
| `backend/app/Services/HairConsultationAi.php` | Câu lệnh (prompt) gửi AI, JSON schema kết quả, tạo ảnh minh hoạ |
| `backend/app/Http/Controllers/AiConsultationController.php` | Kiểm tra dữ liệu, gọi service, lưu lịch sử |
| `backend/routes/api.php` | `POST /api/consultation/ai`, giới hạn 5 lượt/phút/IP |
| `backend/config/services.php`, `config/cors.php` | Cấu hình OpenAI và các trang được phép gọi API |
| `js/tuvan.js` | Gửi ảnh, hiển thị kết quả; không gọi được máy chủ thì dùng kết quả **mô phỏng** |

## Chạy thử

1. Trong `backend/.env` điền:
   ```
   OPENAI_API_KEY=sk-...           # khoá API của nhóm, KHÔNG commit lên GitHub
   AI_GENERATE_IMAGE=true          # false nếu chỉ cần phần chữ (nhanh, rẻ hơn)
   FRONTEND_ORIGINS=http://127.0.0.1:5500,http://localhost:5500,https://philipng09.github.io
   ```
2. `cd backend && php artisan migrate && php artisan serve` (chạy ở `http://127.0.0.1:8000`).
3. Mở `tuvan.html` bằng Live Server (`http://127.0.0.1:5500/tuvan.html`), tải ảnh, tick đồng ý, bấm **Bắt đầu tư vấn với AI**.

Địa chỉ Back-end khai báo ở thẻ `<meta name="salonbook-api">` trong `tuvan.html`.
Khi máy chủ không chạy (ví dụ chỉ mở trang trên GitHub Pages), trang tự hiển thị **kết quả mô phỏng** và ghi rõ là mô phỏng.

## Bảo mật & chi phí

- Khoá API chỉ nằm ở `.env` phía máy chủ; Front-end không bao giờ thấy khoá.
- Khách phải tick đồng ý gửi ảnh tới dịch vụ AI; ảnh lưu ở `storage/app/private` (không công khai).
- Mỗi lượt tư vấn tốn 1 lần gọi GPT (ảnh `detail: low`) và 3 lần tạo ảnh `quality: low`.
