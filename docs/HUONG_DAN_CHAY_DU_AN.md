# Hướng dẫn cài đặt và chạy dự án SalonBook

**Nhóm 03 – Đồ án cuối kỳ UEH**

- Website triển khai: [salonbook.id.vn](https://salonbook.id.vn/)
- Mã nguồn: [salon-booking-project](https://github.com/philipng09/salon-booking-project)

Hướng dẫn dưới đây dành cho người muốn cài đặt và kiểm thử dự án trên máy cá nhân. Laravel phục vụ cả giao diện HTML/CSS/JavaScript và API trên cùng địa chỉ; không cần chạy Live Server riêng.

## 1. Yêu cầu môi trường

| Phần mềm | Yêu cầu |
| --- | --- |
| PHP | 8.3 trở lên, tương thích với Composer lock |
| Composer | 2.x |
| MySQL | MySQL 8.x |
| Git | Dùng để tải mã nguồn (có thể tải ZIP thay thế) |

Có thể sử dụng XAMPP hoặc Laragon nếu phiên bản PHP đáp ứng yêu cầu. Bật các extension PHP cần thiết, đặc biệt là `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `curl`, `zip`, `xml`, `dom`. Kiểm thử SQLite cần thêm `pdo_sqlite` và `sqlite3`.

Kiểm tra trong Terminal:

```powershell
php -v
composer -V
```

## 2. Tải mã nguồn và cài đặt Backend

Mở Terminal (PowerShell trên Windows), chạy:

```powershell
git clone https://github.com/philipng09/salon-booking-project.git
cd salon-booking-project/backend
composer install
```

Nếu tải ZIP từ GitHub, giải nén và mở Terminal tại thư mục `backend`, sau đó chạy `composer install`.

Tạo file cấu hình môi trường nếu chưa có:

```powershell
Copy-Item .env.example .env
php artisan key:generate
```

Trên macOS/Linux, dùng `cp .env.example .env` thay cho `Copy-Item`. Không ghi đè `.env` hoặc tạo lại APP_KEY nếu đang sử dụng một bản cài đặt hiện có.

## 3. Cấu hình cơ sở dữ liệu

Khởi động MySQL, tạo database rỗng tên `salonbook` bằng phpMyAdmin hoặc chạy SQL:

```sql
CREATE DATABASE salonbook CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Mở file `backend/.env`, chỉnh các thông số phù hợp với máy cá nhân:

```dotenv
APP_ENV=local
APP_DEBUG=true
APP_URL=http://127.0.0.1:8000

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=salonbook
DB_USERNAME=root
DB_PASSWORD=
```

`root` và mật khẩu trống chỉ là ví dụ cho môi trường local; thay bằng thông tin MySQL thực tế nếu khác.

Tại thư mục `backend`, chạy:

```powershell
php artisan config:clear
php artisan migrate --seed
php artisan storage:link
```

Lệnh `migrate --seed` tạo bảng và dữ liệu mẫu trên database mới. Nếu database đã có dữ liệu, chỉ chạy `php artisan migrate` để cập nhật cấu trúc; không chạy lại seeder tùy tiện. Nếu liên kết storage đã tồn tại, không cần tạo lại.

> Không chạy `migrate:fresh`, `migrate:refresh` hoặc seed dữ liệu mẫu trên database hosting hay database dùng chung có dữ liệu cần giữ.

## 4. Khởi động website

```powershell
php artisan serve
```

Mở trình duyệt tại **[http://127.0.0.1:8000](http://127.0.0.1:8000/)**. Giữ Terminal đang chạy trong thời gian sử dụng website.

Không mở trực tiếp file HTML bằng `file://` hoặc Live Server khi kiểm thử các nghiệp vụ Backend như đăng nhập, đặt lịch và thanh toán.

## 5. Tài khoản kiểm thử local

Các tài khoản dưới đây được tạo bằng `UserSeeder`. Mật khẩu chung: `password`.

| Vai trò | Email |
| --- | --- |
| Customer | `customer@salonbook.test` |
| Customer thứ hai | `customer2@salonbook.test` |
| Salon Owner | `owner1@salonbook.test` |
| Admin | `admin@salonbook.test` |
| Customer bị khóa (kiểm thử phân quyền) | `locked@salonbook.test` |

Đây là tài khoản mẫu dành riêng cho database local, không phải thông tin đăng nhập hosting. Có thể đăng ký tài khoản khách hàng mới để kiểm thử.

## 6. Cấu hình chức năng tích hợp (tùy chọn)

Các chức năng cơ bản không yêu cầu khóa API của dịch vụ bên ngoài. Để kiểm thử đầy đủ AI, VNPAY và gửi email thực tế, cần cấu hình thông tin riêng trong `backend/.env`.

### 6.1. Thanh toán VNPAY Sandbox

```dotenv
VNPAY_TMN_CODE=
VNPAY_HASH_SECRET=
VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNPAY_RETURN_URL="${APP_URL}/payments/vnpay/return"
VNPAY_IPN_URL=
VNPAY_HOLD_MINUTES=30
VNPAY_QUERY_URL=https://sandbox.vnpayment.vn/merchant_webapi/api/transaction
VNPAY_QUERY_IP=127.0.0.1
VNPAY_QUERY_TIMEOUT=15
VNPAY_RECONCILE_ENABLED=false
```

Điền thông tin merchant Sandbox được cấp. IPN cần một địa chỉ HTTPS công khai phù hợp với cấu hình merchant; VNPAY không thể gửi IPN trực tiếp đến localhost. Return URL không tự xác nhận Payment đã thanh toán. Môi trường Sandbox không xử lý tiền thật. Thanh toán tiền mặt không cần cấu hình VNPAY.

### 6.2. AI tư vấn kiểu tóc

```dotenv
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
OPENAI_IMAGE_MODEL=gpt-image-1
AI_GENERATE_IMAGE=true
```

Cần API key hợp lệ và quyền sử dụng model tương ứng. Có thể đặt `AI_GENERATE_IMAGE=false` nếu không cần tạo ảnh minh họa. Không sử dụng khóa API của nhóm khi chưa được cấp quyền; việc gọi API có thể phát sinh chi phí.

### 6.3. Email đặt lại mật khẩu

Mặc định local sử dụng `MAIL_MAILER=log`, chỉ ghi email vào log và không gửi đến hộp thư thật. Để kiểm thử nhận email, dùng tài khoản có địa chỉ nhận thư thực tế và cấu hình SMTP do nhà cung cấp cấp:

```dotenv
MAIL_MAILER=smtp
MAIL_SCHEME=smtps
MAIL_HOST=
MAIL_PORT=465
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM_ADDRESS=
MAIL_FROM_NAME="SalonBook"
```

Đây là mẫu cho SMTP TLS trực tiếp trên cổng 465; điều chỉnh host, cổng và scheme theo dịch vụ thực tế. Không sử dụng thông tin SMTP production của nhóm trên máy cá nhân nếu chưa được phép.

Sau khi thay đổi cấu hình, chạy `php artisan config:clear` và khởi động lại tiến trình đang chạy nếu cần.

## 7. Tác vụ định kỳ và kiểm thử

Để chạy Scheduler tại local, mở Terminal thứ hai trong `backend`:

```powershell
php artisan schedule:list
php artisan schedule:work
```

Scheduler hỗ trợ xử lý lịch chưa thanh toán, nhắc lịch và đối soát VNPAY. Đối soát chỉ được kích hoạt khi `VNPAY_RECONCILE_ENABLED=true` và cấu hình QueryDR hợp lệ. Chỉ bật trên môi trường kiểm thử phù hợp; tác vụ có thể cập nhật dữ liệu lịch hẹn và giao dịch.

Chạy kiểm thử tự động tại local:

```powershell
php artisan config:clear
php artisan test
```

Theo `phpunit.xml`, bộ kiểm thử mặc định sử dụng SQLite in-memory. Kiểm tra cấu hình môi trường test trước khi chạy; không trỏ bộ kiểm thử vào database thật. Một số bài kiểm thử MySQL chuyên biệt cần cấu hình riêng.

## 8. Lỗi thường gặp

| Hiện tượng | Hướng xử lý |
| --- | --- |
| Composer báo sai phiên bản PHP | Kiểm tra `php -v`, cập nhật PHP tương thích |
| `could not find driver` | Bật extension `pdo_mysql` (hoặc `pdo_sqlite` khi test) |
| `Unknown database` | Tạo database và kiểm tra `DB_DATABASE` |
| Không kết nối được MySQL | Kiểm tra MySQL đã chạy, host, port và tài khoản |
| Thiếu bảng dữ liệu | Chạy `php artisan migrate:status`, sau đó `php artisan migrate` nếu cần |
| Thay đổi `.env` chưa có hiệu lực | Chạy `php artisan config:clear` |
| Không nhận email | Kiểm tra mailer, SMTP và log; chế độ `log` không gửi email thật |
| AI hoặc VNPAY không hoạt động | Kiểm tra cấu hình và quyền sử dụng dịch vụ tương ứng |
| Lỗi 500 | Xem lỗi mới nhất trong `backend/storage/logs/` |

**Lưu ý bảo mật:** Không commit `.env`, APP_KEY, API key, VNPAY Hash Secret, mật khẩu SMTP hoặc thông tin database thật lên GitHub. Không chia sẻ log chứa liên kết đặt lại mật khẩu hoặc thông tin nhạy cảm. `APP_DEBUG=true` chỉ dành cho local.

---

[Quay lại README](../README.md)
