# DY01 – DY16 & BUG11 — Kịch bản demo và test case (AI tư vấn, Blog, Tuyển mẫu tóc)

> Nhánh: `feature/ai-blog-hairmodels`. Môi trường: Windows, PHP 8.3, XAMPP MySQL (CSDL `salonbook`), Laravel chạy `php artisan serve` tại `http://127.0.0.1:8000`.
> Frontend và API chạy **cùng origin**, mở trang qua `http://127.0.0.1:8000/...` (không mở bằng Live Server :5500).

## 0. Chuẩn bị

```bash
cd backend
composer install
copy .env.example .env          # lần đầu; nếu đã có .env thì chỉ bổ sung các biến OPENAI_* bên dưới
php artisan key:generate        # lần đầu
php artisan migrate:fresh --seed
php artisan storage:link        # cần cho ảnh bài viết blog (ổ public)
php artisan serve
```

Biến `.env` cho AI (KHÔNG commit key thật):

```
OPENAI_API_KEY=sk-...           # key thật của nhóm
OPENAI_MODEL=gpt-4o-mini
OPENAI_ENABLE_IMAGE_GEN=true
OPENAI_IMAGE_MODEL=gpt-image-1.5
OPENAI_IMAGE_QUALITY=low        # low nhanh/rẻ nhất; medium/high đẹp hơn nhưng chậm hơn
OPENAI_INPUT_FIDELITY=high      # giữ nét mặt thật khi ghép kiểu tóc
AI_CONSULT_PER_MINUTE=5
```

Tài khoản mẫu (mật khẩu chung `password`):

| Vai trò | Email |
| :--- | :--- |
| Admin | admin@salonbook.test |
| Customer | customer@salonbook.test, customer2@salonbook.test |
| Customer bị khóa | locked@salonbook.test |
| Owner salon 1 (The Hair Space) | owner1@salonbook.test |
| Owner salon 2 (JUNO) | owner2@salonbook.test |

Dữ liệu seed tuyển mẫu: 4 tin `open` còn hạn, 1 `pending`, 1 `rejected`, 1 `closed`, 1 `open` đã hết hạn.

## 1. Kịch bản demo

### 1.1 Tư vấn kiểu tóc AI (F03 – DY01 → DY08)

1. Mở `/tuvan.html` (khách vãng lai hoặc đã đăng nhập).
2. Tải ảnh chân dung JPG/PNG/WEBP ≤ 5MB (hoặc chụp camera), nhập yêu cầu (VD "muốn tóc dễ chăm, đi làm"), tích ô đồng ý.
3. Bấm **Bắt đầu tư vấn với AI** → thanh tiến trình chạy.
4. Kết quả: badge "KẾT QUẢ TỪ AI", dáng mặt, đặc điểm, gợi ý; **ảnh thử kiểu tóc trên chính khuôn mặt** (gpt-image-1.5 qua `/v1/images/edits`); **3–5 kiểu phù hợp nhất**, mỗi kiểu có lý do và 3 salon thật (MySQL) → bấm salon để sang `product-detail.html?id=...`.
5. Dòng "Thời gian xử lý trên máy chủ" hiển thị `processing_time_ms` đo ở backend.
6. Mục **Lịch sử tư vấn gần đây** đọc từ bảng `ai_consultations`; bấm "Xóa" để xóa cả ảnh.
7. Fallback: bấm "Không muốn gửi ảnh? Chọn dáng mặt thủ công" (hoặc khi AI lỗi 429/timeout/không nhận diện được mặt) → chọn Tóc nữ/nam + dáng mặt → 3–5 gợi ý + salon, ghi rõ **KHÔNG DÙNG AI**.

### 1.2 Blog (DY09 → DY11)

1. Mở `/blog.html` → bài viết tải từ `GET /blogs` (paginator). Lọc chủ đề / bấm #hashtag → gọi lại API có `topic`/`tag`. "Xem thêm" tải trang kế tiếp.
2. Bấm một bài → `/blog-detail.html?id=1`. Thử `?id=99999` → giao diện "Không tìm thấy bài viết".
3. Đăng nhập `customer@salonbook.test` → mở ô đăng bài, nhập nội dung có #hashtag, chọn chủ đề, gắn salon, chọn ảnh → **Đăng bài** → bài mới nằm đầu bảng tin, ảnh lưu ở `storage/app/public/blogs`.

### 1.3 Tuyển mẫu tóc — luồng Owner → Admin → Customer (DY12 → DY15, BUG11)

1. **Owner**: đăng nhập `owner1@salonbook.test` → `/salon-owner.html` → mục "Tin tuyển mẫu tóc" → **+ Đăng tin** → tin mới có badge **Chờ duyệt** (`pending`), chưa hiện ở trang salon.
2. **Admin**: đăng nhập `admin@salonbook.test` → `/admin-dashboard.html` → tab **Tin tuyển mẫu** → lọc "Chờ duyệt" → **Duyệt mở** (`open`) hoặc **Từ chối** (bắt buộc nhập lý do, `rejected`).
3. **Customer**: `/product-detail.html?id=1` → mục "Tuyển mẫu tóc tại salon" chỉ hiện tin `open` còn hạn của salon active → **Ứng tuyển làm mẫu** → form: họ tên, SĐT, email, ảnh tóc hiện tại, ghi chú → Gửi → nút đổi thành "Đã ứng tuyển · chờ salon xét".
4. **Owner** quay lại → bảng "Hồ sơ ứng tuyển" có ảnh tóc (chỉ owner của tin và người gửi xem được) → **Chọn** / **Từ chối**. Owner sửa tin đang mở → tin quay về **Chờ duyệt**. **Đóng tin** → `closed`.

## 2. Bảng trạng thái tuyển mẫu đã thống nhất (BUG11)

| Giá trị DB (`hair_models.status`) | Giao diện | Ai chuyển | Hiển thị công khai / nhận hồ sơ |
| :--- | :--- | :--- | :--- |
| pending | Chờ duyệt | Owner tạo hoặc sửa tin | Không |
| open | Đang mở | Admin duyệt (pending/rejected/closed → open, phải còn hạn & salon active) | Có (nếu còn hạn) |
| rejected | Bị từ chối | Admin (pending/open → rejected, kèm `reject_reason`) | Không |
| closed | Đã đóng | Owner hoặc Admin (open → closed) | Không |

Ràng buộc DB: `CHECK (status IN ('pending','open','rejected','closed'))`, mặc định `pending`. Hồ sơ: `unique(hair_model_id, user_id)`, trạng thái `pending | approved | rejected`.

## 3. Test case

Cột **Actual** và **PASS/FAIL** để QA điền khi chạy trên máy thật.

| Mã TC | Tên ca kiểm thử | Bước thực hiện | Expected Result | Actual | PASS/FAIL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| TC-AI-01 | Cấu hình AI qua .env | Để trống `OPENAI_API_KEY`, mở `/tuvan.html` | Hiện thông báo AI chưa bật + mở sẵn chế độ chọn thủ công; gửi ảnh → 503 `ai_not_configured` | | |
| TC-AI-02 | Không lộ API key | Gọi tư vấn thành công, xem response (DevTools) và `storage/logs/laravel.log` | Không có chuỗi key trong response/log; không có đường dẫn file ảnh thật | | |
| TC-AI-03 | Upload sai định dạng | Chọn file .gif / .pdf | Frontend báo "Chỉ chấp nhận ảnh JPG, JPEG, PNG hoặc WEBP"; nếu bỏ qua frontend, backend trả 422 trường `image` | | |
| TC-AI-04 | Upload quá 5MB | Chọn ảnh 6MB | Frontend báo ảnh quá lớn; backend 422 "Ảnh tối đa 5MB" | | |
| TC-AI-05 | Chưa tích đồng ý | Có ảnh, không tích consent | Nút tư vấn bị khóa; API trả 422 trường `consent` | | |
| TC-AI-06 | Tư vấn thành công | Ảnh chân dung rõ mặt + consent → Bắt đầu | Badge "KẾT QUẢ TỪ AI", dáng mặt, 3–5 kiểu phù hợp nhất có lý do, ảnh thử kiểu tóc trên mặt khách | | |
| TC-AI-07 | Gọi đúng gpt-image-1.5 | Bật `OPENAI_ENABLE_IMAGE_GEN=true`, tư vấn | Ảnh thử kiểu hiển thị; log `ai.consultation.completed` có `illustration: ok` | | |
| TC-AI-08 | Tắt tạo ảnh | `OPENAI_ENABLE_IMAGE_GEN=false` | Vẫn có phân tích chữ; khối ảnh thử báo "máy chủ đang tắt tính năng tạo ảnh" | | |
| TC-AI-09 | Salon thật theo kiểu tóc | Bấm salon dưới 1 kiểu gợi ý | Chuyển đến `product-detail.html?id=<id salon active>&from=tuvan&style=...`; kiểu nam không gợi ý salon chỉ phục vụ nữ | | |
| TC-AI-10 | Ảnh không có mặt người | Gửi ảnh phong cảnh | 422 `no_face`, thông báo thân thiện + mở chế độ chọn dáng mặt thủ công | | |
| TC-AI-11 | Quá giới hạn lượt | Gửi > `AI_CONSULT_PER_MINUTE` lần trong 1 phút | 429 "Bạn đã dùng hết lượt tư vấn AI trong 1 phút…" + fallback thủ công | | |
| TC-AI-12 | OpenAI 429 / hết quota | (Giả lập) key hết credit | 429 `ai_quota` hoặc `ai_rate_limited`, thông báo rõ, có fallback | | |
| TC-AI-13 | Timeout / mất kết nối AI | Đặt `OPENAI_TIMEOUT=1` hoặc ngắt mạng | 504 `ai_timeout` / 503 `ai_unreachable`, thông báo + fallback | | |
| TC-AI-14 | Fallback thủ công | Chọn "Mặt tròn" + "Tóc nam" | 3–5 kiểu + salon, ghi "không phải kết quả phân tích ảnh bằng AI" | | |
| TC-AI-15 | Lưu lịch sử | Tư vấn khi đã đăng nhập | Bản ghi `ai_consultations` có `user_id`, `face_shape`, `processing_time_ms`; mục Lịch sử hiển thị | | |
| TC-AI-16 | Bảo vệ ảnh | Copy URL `/consultation/{id}/image/uploaded` mở ở trình duyệt khác / tài khoản khác | 404; chủ sở hữu (hoặc đúng phiên guest) xem được | | |
| TC-AI-17 | Xóa lịch sử | Bấm "Xóa" ở một lượt | Bản ghi + file ảnh bị xóa | | |
| TC-AI-18 | CSRF / phiên hết hạn | Xóa cookie phiên rồi gửi tư vấn | api.js tự lấy token mới và thử lại 1 lần; nếu vẫn lỗi hiện "Phiên làm việc đã hết hạn" | | |
| TC-BL-01 | Danh sách blog từ MySQL | Mở `/blog.html` | Bài từ `GET /blogs`; không còn dữ liệu tĩnh `js/blogs.js` | | |
| TC-BL-02 | Phân trang | Có > 6 bài → bấm "Xem thêm" | Gọi `page=2`, nối thêm bài, nút ẩn khi `current_page = last_page` | | |
| TC-BL-03 | Lọc chủ đề / hashtag | Bấm chip "Chăm sóc tóc", bấm #review | URL cập nhật, API nhận `topic`/`tag`, đúng số bài | | |
| TC-BL-04 | Chi tiết bài viết | `/blog-detail.html?id=1` | Đúng tiêu đề, nội dung, ảnh, tác giả, thời gian | | |
| TC-BL-05 | Bài không tồn tại | `?id=99999`, `?id=abc` | Giao diện "Không tìm thấy bài viết" (API 404) | | |
| TC-BL-06 | Đăng bài khi chưa đăng nhập | Guest bấm "Đăng" | Thông báo cần đăng nhập, chuyển `auth.html`; API trả 401 | | |
| TC-BL-07 | Validate đăng bài | Nội dung < 10 ký tự, không chọn chủ đề | Lỗi hiển thị dưới từng ô (frontend & 422 backend) | | |
| TC-BL-08 | Đăng bài thành công | Customer nhập đủ + ảnh WEBP + gắn salon | 201, bài đầu bảng tin, ảnh `/storage/blogs/...` mở được, có chip salon | | |
| TC-BL-09 | Xóa bài | Tác giả bấm "Xóa"; người khác gọi `DELETE /blogs/{id}` | Tác giả xóa được; người khác 403 | | |
| TC-BL-10 | Sai vai trò | Owner/Admin thử đăng bài | Ô đăng bài báo chỉ Khách hàng được đăng; API 403 | | |
| TC-HM-01 | Danh sách công khai | Mở `product-detail.html?id=1` | Chỉ tin `open`, còn hạn, salon active (seed: không thấy tin pending/rejected/closed/hết hạn) | | |
| TC-HM-02 | Salon bị khóa | Admin khóa salon 1 | Tin của salon 1 biến mất khỏi danh sách | | |
| TC-HM-03 | Owner đăng tin | Owner1 → + Đăng tin | Tin trạng thái **Chờ duyệt**, không hiện công khai | | |
| TC-HM-04 | Admin duyệt | Admin → Tin tuyển mẫu → Duyệt mở | Trạng thái **Đang mở**, hiện ở trang salon | | |
| TC-HM-05 | Admin từ chối | Từ chối không nhập lý do / có lý do | Không lý do → 422; có lý do → **Bị từ chối**, owner thấy lý do | | |
| TC-HM-06 | Chuyển trạng thái sai | Gọi pending → closed; mở lại tin hết hạn | 422 kèm thông báo | | |
| TC-HM-07 | Owner sửa tin đang mở | Sửa tiêu đề | Tin quay về **Chờ duyệt** | | |
| TC-HM-08 | Form ứng tuyển F04 | Customer ứng tuyển đủ họ tên, SĐT, email, ảnh tóc | 201; DB lưu đúng `user_id`, `hair_model_id`, các trường form, ảnh ở ổ private | | |
| TC-HM-09 | Validate form | SĐT "123", email sai, ảnh .gif | Lỗi theo từng trường (frontend + 422) | | |
| TC-HM-10 | Ứng tuyển trùng | Gửi lần 2 cùng tin | 422 `duplicate_application` "Bạn đã ứng tuyển tin này rồi."; unique DB chặn khi gửi đồng thời | | |
| TC-HM-11 | Tin không nhận hồ sơ | Gọi apply tin pending / rejected / closed / hết hạn | 422 `hair_model_unavailable` với lý do tương ứng | | |
| TC-HM-12 | Guest / sai vai trò | Guest bấm ứng tuyển; owner gọi API apply | Guest: nút "Đăng nhập để ứng tuyển", API 401; owner: 403 | | |
| TC-HM-13 | Ảnh tóc riêng tư | Mở `/hair-model-applications/{id}/photo` bằng tài khoản khác | 404; người gửi và owner của tin xem được | | |
| TC-HM-14 | Owner xử lý hồ sơ | Chọn / Từ chối ứng viên; chọn quá số suất | Cập nhật trạng thái; quá số suất → 422 | | |
| TC-HM-15 | Owner khác salon | owner2 sửa/đóng tin của salon 1 | 404 | | |
| TC-UI-01 | Responsive mobile | DevTools 390×844: tuvan, blog, blog-detail, product-detail (tuyển mẫu), dialog ứng tuyển | Không tràn ngang; thẻ kiểu tóc 1 cột; nút ≥ 44px | | |
| TC-UI-02 | Responsive desktop | 1366×900 các trang trên | Bố cục 2 cột/lưới như thiết kế, không vỡ | | |
| TC-ERR-01 | Tài khoản bị khóa | Đăng nhập rồi bị khóa, gửi bài/ứng tuyển | 403 "Tài khoản đã bị khóa…" hiển thị trên giao diện | | |
| TC-ERR-02 | Lỗi 500 | Tắt MySQL rồi thao tác | Thông báo "Hệ thống đang gặp lỗi…", lỗi ghi ở `laravel.log` | | |

Kiểm thử tự động: `php artisan test --filter=AiBlogHairModelTest` (11 ca, OpenAI giả lập bằng `Http::fake`).

## 4. Đo hiệu năng F03 ("xử lý ảnh dưới 3 giây")

- Backend đo thời gian thực bằng `hrtime()` cho từng lượt và:
  - trả về trong response: `processing_time_ms` và `timings.analysis_ms`, `timings.image_ms`, `timings.total_ms`;
  - lưu cột `ai_consultations.processing_time_ms`;
  - ghi log `ai.consultation.completed` trong `storage/logs/laravel.log`;
  - hiển thị trên `tuvan.html`: "Thời gian xử lý trên máy chủ: X giây (phân tích …s, ghép ảnh …s)".
- **Chưa có số đo thực tế với OpenAI thật.** Khi phát triển, môi trường không gọi được OpenAI, chỉ chạy với máy chủ OpenAI giả lập (vài chục ms). Số đó **không** dùng để kết luận F03.
- Cách đo cho nhóm: chạy ≥ 10 lượt với ảnh khác nhau, ghi `analysis_ms`, `image_ms`, `total_ms` vào bảng dưới, tính trung bình và p90. Nên đo riêng hai chế độ `OPENAI_ENABLE_IMAGE_GEN=true/false`.
- Lưu ý khi đánh giá: bước ghép ảnh (`/v1/images/edits`) thường tốn nhiều thời gian hơn bước phân tích. Nếu đo thực tế vượt 3 giây, cần ghi rõ trong báo cáo (VD: chỉ tính phần phân tích, hoặc đề xuất `OPENAI_IMAGE_QUALITY=low`, tắt ảnh mặc định).

| Lượt | Ảnh | IMAGE_GEN | analysis_ms | image_ms | total_ms | Ghi chú |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | | | | | | |
| 2 | | | | | | |
| … | | | | | | |
| TB / p90 | | | | | | |

## 5. Giới hạn còn tồn tại

- Lượt thích và trả lời bài viết vẫn lưu trên trình duyệt (localStorage) vì ERD chưa có bảng bình luận/lượt thích; bài viết thì đã lưu hoàn toàn ở MySQL. Giao diện có ghi chú rõ.
- Các kiểu tóc trong danh mục đều thuộc nhóm dịch vụ `cat-tao-kieu`, nên salon gợi ý giữa các kiểu thường giống nhau (đã lọc theo nam/nữ và xếp theo đánh giá, giá). Muốn khớp "tag chuyên môn" chi tiết hơn cần bổ sung cột tag chuyên môn cho salon.
- Trang chi tiết salon (`product-detail.js`) vẫn lấy dịch vụ theo dữ liệu của module khác, nên link từ tư vấn chỉ truyền `id` salon và `style`, không chọn sẵn dịch vụ.
- Bảng điều khiển Owner/Admin còn nhiều phần demo localStorage của thành viên khác; nhánh này chỉ nối API cho phần **tuyển mẫu tóc**.
