# Hướng dẫn chạy SalonBook trên máy cá nhân

Phụ trách: Phi (PH01–PH04). Làm theo đúng thứ tự, khoảng 15 phút cho lần đầu.

Sau khi chạy xong, **mở web tại http://127.0.0.1:8000** (không mở bằng Live Server). Laravel trả luôn các trang HTML/CSS/JS, nên giao diện và API dùng chung một địa chỉ: đăng nhập, session, CSRF và giỏ hàng hoạt động như khi deploy thật.

---

## 1. Cần cài trước

| Phần mềm | Phiên bản | Ghi chú |
| --- | --- | --- |
| PHP | **8.3 trở lên** | Laravel 13 không chạy trên PHP 8.2. XAMPP cũ đi kèm PHP 8.2: tải XAMPP bản PHP 8.3+, hoặc dùng Laragon / Herd |
| Composer | 2.x | https://getcomposer.org |
| MySQL hoặc MariaDB | MySQL 8 / MariaDB 10.6+ | MySQL trong XAMPP/Laragon dùng được |
| Git | bất kỳ | |

Kiểm tra nhanh trong terminal:

```bash
php -v          # phải thấy PHP 8.3.x hoặc 8.4.x
composer -V
```

PHP cần bật các extension: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `curl`, `zip` (trong XAMPP: mở `php.ini`, bỏ dấu `;` trước `extension=...`).

## 2. Lấy source

```bash
git clone https://github.com/philipng09/salon-booking-project.git
cd salon-booking-project
git checkout -b feature/<module-cua-ban>     # mỗi người làm trên branch riêng
```

## 3. Cài backend

```bash
cd backend
composer install
cp .env.example .env          # Windows PowerShell: copy .env.example .env
php artisan key:generate
```

Mở `backend/.env`, sửa phần database cho đúng máy mình:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=salonbook
DB_USERNAME=root
DB_PASSWORD=
```

Tạo database rỗng tên `salonbook` (phpMyAdmin → New → `salonbook`, collation `utf8mb4_unicode_ci`), hoặc:

```sql
CREATE DATABASE salonbook CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 4. Tạo bảng và dữ liệu mẫu

**Database mới tạo (rỗng):**

```bash
php artisan migrate --seed
```

**Database đã có từ trước, chỉ cần cập nhật bảng mới:**

```bash
php artisan migrate
```

> ⚠️ Không chạy `php artisan migrate:fresh` trên database đang dùng chung của nhóm: lệnh này **xóa sạch** dữ liệu. Muốn thử cài lại từ đầu thì tạo một database riêng (vd `salonbook_test`), đổi `DB_DATABASE` rồi mới chạy `migrate:fresh --seed`.

Sau khi seed sẽ có: 10 salon, 37 dịch vụ, 21 stylist, 25 tài khoản, 16 lịch hẹn, 16 thanh toán (cash/vnpay), 11 đánh giá, 6 blog, 4 tin tuyển mẫu, 5 voucher.

**Tài khoản mẫu**, mật khẩu chung `password` (chỉ dùng khi chạy local):

| Vai trò | Email |
| --- | --- |
| Admin | `admin@salonbook.test` |
| Chủ salon (salon 1–10) | `owner1@salonbook.test` … `owner10@salonbook.test` |
| Khách hàng | `customer@salonbook.test`, `customer2@salonbook.test` |
| Khách bị khóa (test lỗi 403) | `locked@salonbook.test` |

## 5. Chạy web

```bash
php artisan serve
```

Mở **http://127.0.0.1:8000** → trang chủ, http://127.0.0.1:8000/products.html → danh sách salon…

Kiểm tra API đọc được MySQL:

```bash
curl -H "Accept: application/json" http://127.0.0.1:8000/salons
```

## 6. Gọi API từ giao diện: dùng `js/api.js`

Nạp file (đã có sẵn trên các trang khách hàng):

```html
<script src="js/api.js"></script>
```

```js
// Đọc dữ liệu
const page    = await API.get('/salons', { district: 'quan-1', page: 2 });
const salons  = API.items(page);            // mảng salon trong paginator Laravel
const profile = await API.get('/profile');

// Ghi dữ liệu: tự gửi cookie session + CSRF, không cần tự thêm token
const booking = await API.post('/booking', { salon_id: 1, service_ids: [1, 2], stylist_id: 1 });
await API.put('/profile', { full_name: 'Nguyễn Văn A' });
await API.patch(`/owner/bookings/${id}/status`, { status: 'confirmed' });
await API.delete(`/owner/services/${id}`);

// Upload ảnh
const form = new FormData(); form.append('image', file);
await API.upload('/consultation/ai', form);

// Xử lý lỗi
try {
  await API.post('/login', { email, password });
} catch (e) {
  if (e.status === 422) API.showFieldErrors(formEl, e.errors);   // lỗi theo từng ô nhập
  else if (e.status === 401) API.redirectToLogin();
  else alert(e.message);                                          // thông báo tiếng Việt sẵn
}
```

| Mã lỗi | `e.message` mặc định | Nên làm |
| --- | --- | --- |
| 401 | Bạn cần đăng nhập để tiếp tục | `API.redirectToLogin()` |
| 403 | Không có quyền / tài khoản bị khóa | Báo lỗi, không cho thao tác |
| 404 | Không tìm thấy dữ liệu | Hiện trạng thái rỗng |
| 419 | Phiên hết hạn | `api.js` đã tự lấy token mới và gửi lại 1 lần |
| 422 | Lỗi đầu tiên của Laravel | `API.showFieldErrors(form, e.errors)` |
| 429 | Thao tác quá nhanh | Yêu cầu đợi |
| 500 | Hệ thống đang gặp lỗi | Xem `backend/storage/logs/laravel.log` |

**Sau khi đăng nhập / đăng xuất**: Laravel tự đổi CSRF token qua cookie, `api.js` đọc lại ở mỗi request nên không cần làm gì thêm.

**Không lưu vào localStorage**: mật khẩu, role dùng để phân quyền, booking đã xác nhận, trạng thái thanh toán, doanh thu, review/blog/tin tuyển mẫu (phải lấy từ backend). Giỏ hàng chưa đặt, bộ lọc, chế độ sáng/tối thì được lưu.

## 7. Dữ liệu salon dùng chung: `js/salon-store.js`

Trang nào đang đọc mảng `products` thì nạp thêm, **ngay sau** `products.js`:

```html
<script src="js/products.js"></script>
<script src="js/api.js"></script>
<script src="js/salon-store.js"></script>
```

- Có Laravel: `products` được thay bằng salon thật trong MySQL, giữ nguyên cấu trúc cũ (`servicesList`, `stylists`, `reviewsList`, `openingHours`…), nên code cũ không phải sửa.
- Không có Laravel (GitHub Pages): giữ dữ liệu tĩnh `products.js` như trước.
- Trang vẽ trước khi API trả về thì nghe sự kiện để vẽ lại:

```js
window.addEventListener('salonbook:salons-loaded', e => {
  if (e.detail.source === 'api') renderLaiTrangCuaBan();
});
```

**ID bàn giao cho đặt lịch (PH11)**, khi dữ liệu lấy từ API:

| Trường trong `products` | Là cột | Gửi Booking API |
| --- | --- | --- |
| `salon.id` | `salons.id` | `salon_id: salon.id` |
| `service.id` (chuỗi), `service.dbId` (số) | `services.id` | `service_ids: [Number(service.id)]` |
| `stylist.id` (chuỗi), `stylist.dbId` (số) | `stylists.id` | `stylist_id: Number(stylist.id)` |
| `service.value` | `services.category` | |

Giỏ hàng cũ còn mã tĩnh `s1_1`, `st1_1` sẽ được `salon-store.js` tự đổi sang ID thật. Khi cần tự đổi:

```js
SalonStore.toBookingIds(salonId, ['s1_1', '2'], 'st1_1');
// -> { salon_id: 1, service_ids: [1, 2], stylist_id: 1 }
```

## 8. API salon công khai (Phi phụ trách)

| Route | Mô tả |
| --- | --- |
| `GET /` (Accept: application/json) | 8 salon nổi bật + 3 blog mới. Mở bằng trình duyệt thì trả `index.html` |
| `GET /salons` | Danh sách salon `status = active`, có `services`, `stylists`, `reviews_avg_rating`, `reviews_count`, `min_price`, phân trang |
| `GET /salons/{id}` | Chi tiết: dịch vụ (theo giá), stylist, đánh giá (kèm tên khách). Không tồn tại / bị khóa → 404 tiếng Việt |
| `GET /csrf-token` | `{ csrf_token }` cho `api.js` |

Tham số của `GET /salons` (đều không bắt buộc, nhiều giá trị cách nhau bằng dấu phẩy):

| Tham số | Ví dụ | Ý nghĩa |
| --- | --- | --- |
| `keyword` | `hair` | Tên hoặc địa chỉ |
| `district` | `quan-1,khac` | Mã quận như ô lọc; `khac` = quận ngoài danh sách |
| `salon_type` | `nam,unisex` | Đối tượng phục vụ |
| `category` | `nhuom-toc,phuc-hoi-toc` | Salon phải có **đủ** các nhóm dịch vụ |
| `price_range` | `under-100` · `100-300` · `300-500` · `over-500` | Có dịch vụ phù hợp trong khoảng giá |
| `min_price`, `max_price` | `100000` | Khoảng giá tự nhập |
| `rating_min` | `4.5` | Điểm trung bình tối thiểu |
| `sort` | `name` · `name-desc` · `rating-desc` · `price-asc` · `price-desc` | Mặc định: mới nhất |
| `page`, `per_page` | `2`, `12` | `per_page` tối đa 50 |

## 9. Lỗi thường gặp

| Lỗi | Cách xử lý |
| --- | --- |
| `Your PHP version (8.2.x) does not satisfy...` | Cài PHP 8.3+ |
| `could not find driver` | Bật `extension=pdo_mysql` trong `php.ini` |
| `SQLSTATE[HY000] [1049] Unknown database` | Chưa tạo database `salonbook` |
| `SQLSTATE[HY000] [2002]` | MySQL chưa chạy (bật MySQL trong XAMPP) |
| `No application encryption key` | `php artisan key:generate` |
| Trang trắng / thiếu CSS | Mở http://127.0.0.1:8000, không mở `file://` hoặc Live Server |
| Đổi `.env` mà không thấy tác dụng | `php artisan config:clear` |
| Lỗi 419 khi gửi form | Gọi qua `API.post(...)`, không tự `fetch` thiếu CSRF |

## 10. Trước khi tạo Pull Request

- Pull `main` mới nhất, chạy lại `php artisan migrate` và kiểm tra trang của mình.
- Không lỗi đỏ trong Console, không lỗi cú pháp PHP (`php -l file.php`).
- Không commit `.env`, API key, VNPAY HashSecret, mật khẩu thật, thư mục `vendor/`.
- Muốn thêm route vào `routes/web.php`: gửi Phi đoạn route cần thêm, không chép đè cả file.
- PR ghi rõ đã làm mã việc nào, kèm ảnh minh chứng.
