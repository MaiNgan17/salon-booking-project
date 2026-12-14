# Phụ lục H. Nhật ký sử dụng AI (AI Usage Log)

**Thành viên:** Diệp Hiển Thông  
**Dự án:** SalonBook – Nhóm 03

## H.1. Công cụ và mục đích sử dụng

ChatGPT hỗ trợ phân tích yêu cầu, hiện thực chức năng khách hàng, xây dựng test case, rà soát mã nguồn, phân tích lỗi và tổng hợp kết quả. Các đề xuất được đối chiếu với mã nguồn và kết quả thực thi trên môi trường phát triển.

## H.2. Nhật ký sử dụng AI

| STT | Nội dung yêu cầu AI hỗ trợ | Kết quả hỗ trợ | Cách kiểm chứng |
| --- | --- | --- | --- |
| 1 | Phân tích chức năng Customer | Xác định yêu cầu và phạm vi nghiệp vụ | Đối chiếu yêu cầu dự án |
| 2 | Rà soát xác thực và phân quyền | Kiểm tra Session, role, trạng thái tài khoản | AuthRoleStatusTest |
| 3 | Xây dựng test case Customer | Hỗ trợ viết ThongCustomerFeatureTest | 20 test PASS |
| 4 | Xây dựng test bảo mật | Hỗ trợ viết ThongSecurityTest | 8 test PASS |
| 5 | Kiểm thử CSRF | Hướng dẫn kiểm thử HTTP bằng cURL | HTTP 419, 419, 200 |
| 6 | Phân tích lỗi HTTP 500 | Xác định sự cố kết nối MySQL | Khởi động MySQL và kiểm thử lại |
| 7 | Kiểm thử hiển thị HTML an toàn | Đề xuất dữ liệu thử nghiệm Profile và Review | Kiểm tra trên trình duyệt |
| 8 | Kiểm tra tài khoản demo | Phân tích lỗi đăng nhập, đề xuất xử lý tài khoản local | Đăng nhập thành công |
| 9 | Kiểm thử tích hợp Booking | Hướng dẫn luồng Customer – Owner | Booking #20 |
| 10 | Kiểm thử Notification | Kiểm tra các sự kiện tự động tạo thông báo | Giao diện thông báo |
| 11 | Kiểm thử Review | Kiểm tra gửi đánh giá và lưu dữ liệu | Review ID 13 |
| 12 | Tổng hợp báo cáo | Chuẩn hóa nội dung và bảng kết quả kiểm thử | Đối chiếu minh chứng thực tế |
| 13 | Phân tích hồi quy và khôi phục mật khẩu | Phân biệt log mail/SMTP; phân tích GD và 5 lỗi còn lại | 61 test hồi quy; 225 test tổng thể |

## H.3. Prompt tiêu biểu

Các yêu cầu dưới đây được tóm lược theo nội dung trao đổi.

| Mã | Prompt tóm lược | Mục đích |
| --- | --- | --- |
| AI01 | Kiểm tra source code SalonBook và xác định các chức năng Customer cần kiểm thử. | Phân tích yêu cầu |
| AI02 | Xây dựng full code kiểm thử Profile, Review và Notification. | Kiểm thử chức năng |
| AI03 | Hướng dẫn kiểm thử CSRF, XSS và SQL Injection trên localhost. | Kiểm thử bảo mật |
| AI04 | Phân tích lỗi HTTP 500 khi kiểm thử CSRF và hướng xử lý. | Debug |
| AI05 | Tổng hợp kết quả kiểm thử và báo cáo theo giới hạn 11 trang. | Hoàn thiện tài liệu |

## H.4. Đánh giá hiệu quả

AI hỗ trợ xác định nguyên nhân lỗi, mở rộng phạm vi kiểm thử và tổ chức tài liệu. Thành viên đối chiếu các đề xuất với mã nguồn, điều chỉnh khi cần và xác nhận kết quả bằng việc thực thi trên hệ thống. Kết quả hồi quy ghi nhận 61/61 test, 281 assertions; quá trình kiểm thử và minh chứng được trình bày tại Phụ lục G.

Nguồn: Nhóm tác giả.