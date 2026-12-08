# NG15 - Payment API và quy tắc tích hợp SalonBook

## 1. Phạm vi

- Phụ trách: Ngân.
- Bàn giao: Hân Văn, Duyên, Hân Nguyễn, Thông.
- Source đối chiếu: main tại commit e10bc78. Cập nhật ngày 08/12/2026.
- NG13 đã merge qua PR #22.
- NG14 đã merge qua PR #21.

Tài liệu phân biệt API hiện có và nghiệp vụ cần hoàn thiện.
Không coi chức năng chưa tích hợp hoặc chưa nghiệm thu online là đã PASS.

## 2. Quy ước tích hợp

- Sử dụng API Client chung tại js/api.js.
- API sử dụng Laravel session và CSRF.
- Các endpoint dưới đây không có prefix /api.
- Customer sử dụng role customer.
- Owner sử dụng role salon_owner.
- Admin sử dụng role admin.
- Request JSON sử dụng Accept: application/json.
- Request thay đổi dữ liệu cần CSRF token hợp lệ.
- GET /csrf-token trả về csrf_token.
- Không lưu trạng thái thanh toán giả trong localStorage.
- Không hardcode localhost khi deploy.
- ID trong /my-bookings/{id} là Booking ID, không phải Payment ID.

## 3. Danh sách API hiện có

| Method | Endpoint | Quyền | Chức năng |
|---|---|---|---|
| GET | /booking | Customer | Dữ liệu đặt lịch |
| POST | /booking | Customer | Tạo Booking |
| GET | /my-bookings | Customer | Danh sách Booking |
| GET | /my-bookings/{id} | Customer | Chi tiết Booking |
| POST | /my-bookings/{id}/cancel | Customer | Hủy Booking |
| GET | /my-bookings/{id}/payment | Customer | Thông tin thanh toán |
| POST | /my-bookings/{id}/cash | Customer | Chọn tiền mặt |
| POST | /my-bookings/{id}/vnpay | Customer | Tạo giao dịch VNPAY |
| GET | /payments/vnpay/return | Public callback | Hiển thị kết quả |
| GET | /payments/vnpay/ipn | Public callback | Xác nhận giao dịch |
| GET | /owner/dashboard | Owner | Dashboard Owner |
| PATCH | /owner/bookings/{id}/status | Owner | Cập nhật Booking |
| GET | /admin/dashboard | Admin | Dashboard Admin |

Public callback không yêu cầu đăng nhập nhưng phải xác thực chữ ký VNPAY.

## 4. GET /my-bookings/{id}/payment

### Request

Không cần request body.
Customer phải đăng nhập và sở hữu Booking.

### Response HTTP 200

Các trường cấp cao nhất:

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| booking | Object | Booking và dữ liệu liên quan |
| payment_methods | Array | ["cash", "vnpay"] |
| vnpay_available | Boolean | Đã cấu hình VNPAY hay chưa |
| hold_minutes | Integer | Thời gian giữ chỗ cấu hình |
| csrf_token | String | CSRF token |

booking bao gồm các quan hệ salon, stylist, services, voucher, payments.

vnpay_available không phải kết quả kiểm tra kết nối gateway trực tiếp.

hold_minutes mặc định là 30, không phải số phút còn lại.
Frontend phải đọc expires_at để tính thời gian còn lại.

### Frontend

const result = await API.get(`/my-bookings/${bookingId}/payment`);
const booking = result.booking;
const payments = booking.payments || [];

Không tự tạo Payment khi chỉ mở trang checkout.

## 5. POST /my-bookings/{id}/cash

### Request

Không yêu cầu amount hoặc payment_method trong body.

const result = await API.post(`/my-bookings/${bookingId}/cash`, {});

### Điều kiện

- Booking thuộc Customer hiện tại.
- Booking có status pending.
- Booking chưa hết hạn giữ chỗ.
- Chưa đến giờ thực hiện dịch vụ.
- Không có giao dịch khác đã được tạo.

### Response

HTTP 201 khi tạo mới.
HTTP 200 khi trả lại giao dịch cash pending đã tồn tại,
với điều kiện Booking vẫn vượt qua validation.

Ví dụ rút gọn:

{
  "message": "Đã chọn thanh toán tại salon.",
  "booking": {
    "id": 22,
    "status": "pending",
    "expires_at": null
  },
  "payment": {
    "id": 5,
    "booking_id": 22,
    "method": "cash",
    "payment_method": "cash",
    "amount": "550000.00",
    "status": "pending",
    "expires_at": null,
    "paid_at": null
  }
}

ID và số tiền chỉ là ví dụ.

Chọn tiền mặt không đồng nghĩa đã thu tiền.
Booking vẫn pending.
Payment vẫn pending.
Booking.expires_at được đặt null.

Không hiển thị "Đã thanh toán" sau khi chọn tiền mặt.

## 6. POST /my-bookings/{id}/vnpay

### Request

Không yêu cầu amount hoặc payment_method trong body.

const result = await API.post(`/my-bookings/${bookingId}/vnpay`, {});
window.location.assign(result.checkout_url);

Chỉ chuyển hướng sau khi API thành công và có checkout_url hợp lệ.

### Điều kiện

- Booking thuộc Customer hiện tại.
- Booking pending, chưa hết hạn và chưa đến giờ hẹn.
- Số tiền lấy từ Booking.total_price.
- Số tiền phải dương và là số nguyên VND.
- Thời hạn thanh toán phải trước giờ hẹn.
- VNPAY phải được cấu hình đúng.

### Response

HTTP 201 khi tạo mới.
HTTP 200 khi sử dụng lại giao dịch VNPAY pending còn hiệu lực.

Ví dụ rút gọn:

{
  "message": "Tạo giao dịch VNPAY thành công.",
  "booking_id": 18,
  "payment_id": 1,
  "order_code": "1",
  "amount": "550000.00",
  "status": "pending",
  "checkout_url": "<URL do backend trả về>",
  "expires_at": "<ISO-8601 datetime>"
}

order_code có thể được serialize thành string hoặc integer.
Frontend không dùng order_code thay Booking ID.

Backend cập nhật expires_at của cả Booking và Payment.
Nếu Booking đã có expires_at thì sử dụng thời hạn đó.
Nếu chưa có, backend sử dụng thời hạn cấu hình VNPAY.

Không tự gia hạn bằng cách tạo giao dịch mới.
Không tự thay đổi amount, order_code hoặc checkout_url.
Không đưa VNPAY hash secret vào JavaScript.

## 7. VNPAY Return URL

GET /payments/vnpay/return

Nhận query parameters do VNPAY gửi về.
Backend xác thực chữ ký, merchant, mã giao dịch và số tiền.

Response HTTP 200 gồm:

- message
- booking_id
- payment_id
- payment_status
- response_code
- transaction_status
- gateway_success

Return URL chỉ đọc dữ liệu, không cập nhật Payment hoặc Booking.

gateway_success = true không đồng nghĩa Payment đã paid.
Nếu gateway báo thành công nhưng Payment chưa paid,
hiển thị "Đang chờ hệ thống xác nhận thanh toán".

HTTP 400: chữ ký, dữ liệu hoặc số tiền không hợp lệ.
HTTP 404: không tìm thấy giao dịch.

Hiện tại Return URL trả JSON.
Giao diện kết quả thanh toán thân thiện cần phối hợp Hân Văn.
Không tự sửa query callback hoặc gọi IPN từ frontend.

## 8. VNPAY IPN

GET /payments/vnpay/ipn

Đây là callback dành cho gateway, không phải API để Customer
tự xác nhận thanh toán.

Backend kiểm tra chữ ký, merchant, mã giao dịch và số tiền.
Khóa Booking trước Payment trong database transaction.

Response JSON:

{
  "RspCode": "00",
  "Message": "Confirm success"
}

| RspCode | Ý nghĩa |
|---|---|
| 00 | Đã tiếp nhận và xử lý kết quả |
| 01 | Không tìm thấy giao dịch |
| 02 | Giao dịch đã được xử lý |
| 04 | Sai số tiền |
| 97 | Chữ ký hoặc dữ liệu không hợp lệ |
| 99 | Lỗi hoặc cần xác minh thêm |

RspCode là string, không phải HTTP status.
RspCode 00 không nhất thiết đồng nghĩa Payment paid:
IPN có thể đã xử lý một giao dịch thất bại hợp lệ.

Chỉ xác nhận thanh toán thành công khi:
- vnp_ResponseCode = "00".
- vnp_TransactionStatus = "00".
- Dữ liệu callback và thời điểm thanh toán hợp lệ.

Giao dịch chưa rõ trạng thái không được tự kết luận thất bại.

## 9. Trường dữ liệu dùng chung

### Booking

| Field | Ý nghĩa |
|---|---|
| id | Booking ID |
| user_id | Customer sở hữu lịch |
| salon_id | Salon |
| stylist_id | Stylist |
| voucher_id | Voucher nếu có |
| booking_date | Ngày hẹn |
| start_time | Giờ bắt đầu |
| end_time | Giờ kết thúc |
| total_price | Tổng tiền cuối cùng |
| status | Trạng thái Booking |
| expires_at | Thời hạn giữ chỗ hoặc null |

### Payment

| Field | Ý nghĩa |
|---|---|
| id | Payment ID |
| booking_id | Booking liên quan |
| method | cash hoặc vnpay |
| payment_method | Trường tương thích phương thức thanh toán |
| amount | Số tiền VND |
| status | Trạng thái Payment |
| order_code | Mã giao dịch VNPAY |
| transaction_ref | Mã giao dịch phía gateway |
| checkout_url | URL thanh toán |
| expires_at | Thời hạn giao dịch |
| paid_at | Thời điểm thanh toán thành công |

Sử dụng method làm trường chính để xác định phương thức.
payment_method cần đồng bộ với method khi tạo Payment mới.

amount có thể là chuỗi decimal, ví dụ "550000.00".
Frontend chuyển đổi phù hợp khi hiển thị tiền.

VNPAY vnp_Amount = amount * 100.
Không nhân 100 khi hiển thị số tiền trong database.

Giờ đặt lịch được xử lý theo Asia/Ho_Chi_Minh.
Datetime có timezone phải được chuyển đổi trước khi hiển thị.

## 10. Trạng thái Booking

| Status | Hiển thị |
|---|---|
| pending | Chờ xác nhận |
| confirmed | Đã xác nhận |
| completed | Đã hoàn thành |
| cancelled | Đã hủy |

## 11. Trạng thái Payment

| Status | Hiển thị |
|---|---|
| pending | Chờ thanh toán |
| paid | Đã thanh toán |
| failed | Thanh toán thất bại |
| cancelled | Giao dịch đã hủy |
| expired | Giao dịch hết hạn |

Không tự thêm status refunded vào frontend hoặc database.
Hiện chưa có quy trình hoàn tiền tự động.

## 12. Bảng trạng thái kết hợp

| Nghiệp vụ | Booking | Payment | Tình trạng |
|---|---|---|---|
| Tạo lịch mới | pending | Chưa có | Có backend |
| Chọn tiền mặt | pending | pending | Có backend |
| Owner xác nhận lịch tiền mặt | confirmed | pending | Cần nghiệm thu tích hợp |
| Owner thu tiền và hoàn thành dịch vụ | completed | paid | Duyên cần hoàn thiện |
| Tạo giao dịch VNPAY | pending | pending | Có backend |
| VNPAY thành công đúng điều kiện | confirmed | paid | PASS local |
| VNPAY thất bại đã xác minh | cancelled | failed | PASS local |
| VNPAY xác nhận khách hủy | cancelled | cancelled | PASS local |
| QueryDR xác minh hết hạn và thất bại | cancelled | expired | PASS mock/local |
| Thanh toán muộn khi Booking đã hủy | cancelled | paid | Kiểm tra thủ công |
| Thanh toán quá hạn khi Booking còn pending | pending | paid | Kiểm tra thủ công |
| Giao dịch chưa xác định | Không tự đổi | pending | Tiếp tục xác minh |

Bảng mô tả các luồng nghiệp vụ chính, không phải mọi tổ hợp
trạng thái đều hợp lệ hoặc được phép chuyển tự do.

Payment paid không tự động có nghĩa Booking confirmed.
Booking cancelled cũng không chứng minh chưa nhận tiền.

## 13. Hủy Booking và Voucher

POST /my-bookings/{id}/cancel hiện cho phép Customer hủy khi:

- Booking thuộc Customer.
- Booking pending hoặc confirmed.
- Còn tối thiểu 2 giờ trước giờ hẹn.
- Chưa phát sinh bất kỳ Payment nào.

Nếu đã có Payment, API hiện trả HTTP 422 và yêu cầu liên hệ hỗ trợ.

Khi hủy hợp lệ, backend hoàn lượt sử dụng Voucher nếu có.
Không tự giảm used_count từ frontend.

Hân Văn chịu trách nhiệm xử lý Booking giữ chỗ hết hạn
chưa phát sinh Payment.

Booking có Payment VNPAY phải xác minh gateway trước
khi giải phóng slot.

Không hủy Payment paid để giả lập hoàn tiền.
Không tự khôi phục Booking cancelled.

## 14. Quy tắc Owner - bàn giao Duyên

API hiện có:

PATCH /owner/bookings/{id}/status

API này chưa phải API xác nhận thu tiền mặt hoàn chỉnh.

Duyên cần bổ sung hoặc hoàn thiện nghiệp vụ để:

- Owner chỉ thao tác Booking thuộc salon của mình.
- Xác nhận lịch cash không đồng nghĩa thu tiền.
- Khi thực sự thu tiền, cập nhật Payment paid và paid_at.
- Đồng bộ trạng thái Booking và Payment bằng transaction.
- Không cho Owner tự đánh dấu VNPAY paid.
- Không hủy nhầm lịch đã thanh toán.
- Không hoàn Voucher nhiều lần.
- Kiểm tra xung đột với IPN và QueryDR.

Thứ tự khóa chung: Booking trước, Payment sau, Voucher khi cần.

Endpoint xác nhận thu tiền cụ thể cần Duyên bàn giao
sau khi triển khai, không giả định endpoint chưa tồn tại.

## 15. Doanh thu - bàn giao Hân Nguyễn và Duyên

Quy ước đề xuất để thống nhất:

- Tổng tiền thực thu: SUM(payments.amount) với status = paid.
- Thống kê theo thời điểm thu tiền sử dụng paid_at.
- Doanh thu theo salon liên kết qua bookings.salon_id.
- Không cộng Payment pending, failed, cancelled, expired.
- Không dùng toàn bộ Booking.total_price làm tiền thực thu.
- Không cộng trùng khi join nhiều dịch vụ của một Booking.

Cần tách giao dịch paid nhưng Booking cancelled hoặc bất thường
để kiểm tra thủ công.

Tổng tiền thực thu không đồng nghĩa doanh thu thuần sau hoàn tiền.
Hiện chưa có quy trình hoàn tiền hoàn chỉnh.

Dashboard hiện tại cần Hân Nguyễn và Duyên cập nhật và nghiệm thu.
Không coi quy ước đề xuất này là API đã triển khai.

## 16. Lịch sử - bàn giao Thông

GET /my-bookings trả danh sách Booking có phân trang.
GET /my-bookings/{id} trả chi tiết Booking.

Cả hai API đã eager-load payments với các trường:
- id
- booking_id
- status

Frontend profile.js đã đọc booking.payments và hiển thị:
- pending: Chờ thanh toán.
- paid: Đã thanh toán.
- failed: Thất bại.
- cancelled: Đã hủy giao dịch.
- expired: Hết hạn.

Không suy ra trạng thái Payment từ Booking.status.

Nếu cần thông tin thanh toán đầy đủ, sử dụng:
GET /my-bookings/{id}/payment

Customer không được tự hủy Booking đã phát sinh Payment.
Backend trả HTTP 422 và yêu cầu liên hệ hỗ trợ.

Review phải tuân thủ điều kiện nghiệp vụ Booking completed.

Trạng thái: đã xác nhận tích hợp ở mức source code.
Cần nghiệm thu giao diện và luồng nghiệp vụ thực tế trong NG16.

## 17. Xử lý lỗi frontend

| HTTP | Hướng xử lý |
|---|---|
| 401 | Yêu cầu đăng nhập |
| 403 | Không có quyền |
| 404 | Không tìm thấy dữ liệu hoặc không sở hữu Booking |
| 419 | CSRF/session hết hạn, sử dụng cơ chế refresh của API Client |
| 422 | Hiển thị lỗi validation từ backend |
| 500 | Thông báo lỗi hệ thống, không báo thành công giả |

ValidationException thường trả message và errors khi yêu cầu JSON.
Một số API trả message mà không có errors.

Khi mất mạng hoặc timeout, đọc lại trạng thái Booking/Payment
trước khi quyết định thử lại.

Không tự chuyển Payment thành paid trên frontend.

## 18. NG13 - Đối soát VNPAY

Command kiểm tra danh sách ứng viên:

php artisan payments:reconcile-vnpay --dry-run

Scheduler được cấu hình chạy mỗi 5 phút,
có withoutOverlapping và điều kiện bật cấu hình.

Giữ VNPAY_RECONCILE_ENABLED=false
cho đến khi xác minh được QueryDR thực tế.

Feature flag này chỉ chặn đối soát tự động,
không vô hiệu hóa xử lý IPN.

Kết quả QueryDR không xác thực được hoặc chưa rõ trạng thái
không được dùng để hủy Booking.

Thanh toán đến muộn được ghi nhận nếu dữ liệu hợp lệ,
nhưng không tự khôi phục Booking đã hủy.

Các trường hợp bất thường cần đọc log và xử lý thủ công.
Chưa có hệ thống hoàn tiền tự động hoặc hàng đợi
xử lý hoàn tiền bền vững.

Xem thêm docs/NG13-VNPAY-Reconciliation.md.

## 19. Trạng thái kiểm thử và hạn chế

- NG13: 9 Unit Test, 32 SQLite Feature Test,
  32 MySQL Feature Test đã PASS local.
- Tổng: 73 lượt test, 390 assertions.
- Đã kiểm tra cạnh tranh giữa IPN và QueryDR bằng hai process.
- QueryDR Sandbox thực tế trả lỗi 99 và thiếu chữ ký.
- Chưa xác định nguyên nhân lỗi gateway.
- NG10: IPN thực tế qua public HTTPS chưa nghiệm thu.
- NG12: Customer cash đã test; Owner thu tiền chưa nghiệm thu.
- NG24: Scheduler hosting chưa nghiệm thu.
- Chưa nghiệm thu toàn bộ frontend và backend tích hợp.

Không sử dụng dữ liệu test làm bằng chứng thanh toán thật.

- Kiểm thử hồi quy ngày 08/12/2026:
  - 76 tests PASS, 393 assertions, 0 failed.
  - 32 MySQL tests được skip có chủ đích.
  - 22/22 migrations đã chạy.
  - 52 routes được load thành công.
  - PHP Syntax PASS sau khi sửa PublicController.
  - Booking 22 và Payment 5 vẫn pending sau kiểm thử.
  - Chưa thay thế nghiệm thu frontend và hosting.

## 20. Checklist bàn giao NG15

| Người nhận | Nội dung | Trạng thái |
|---|---|---|
| Hân Văn | Checkout, cash, VNPAY, Return, expires_at | Chờ xác nhận |
| Duyên | Cash pending, thu tiền, hủy lịch, Voucher | Chờ xác nhận |
| Hân Nguyễn | Payment status, paid_at, doanh thu | Chờ xác nhận |
| Thông | Lịch sử, trạng thái Payment, hủy Booking | Đã tích hợp source; chờ xác nhận bàn giao và NG16 |

Tiêu chí nghiệm thu NG15:

- Các thành viên dùng chung endpoint và tên trường.
- Không tự định nghĩa trạng thái trái với database.
- Các quy tắc Booking/Payment được thống nhất.
- Các chức năng chưa triển khai được ghi rõ.
- Có xác nhận bàn giao từ các thành viên liên quan.

Tài liệu không thay thế kiểm thử tích hợp NG16.
