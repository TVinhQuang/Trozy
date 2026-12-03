# Kiểm thử lại Sprint 5 ngày 03/12/2026

Bản thử công khai dùng Worker `d0c02657-a29d-4c7d-a5da-f68cf8d386c4`. Hồ sơ PA4 ngày 29/11 lưu kết quả của phiên bản trước. Đợt này tập trung vào 15 ca đã thất bại và ca VietQR bị chặn.

| Lỗi PA4 | Ca kiểm thử | Kết quả trong đợt này |
| --- | --- | --- |
| DEF-01 | UC02-TC07 | Đạt trên Node và Worker mô phỏng. Mở lại liên kết đăng ký còn hạn sau lần xác minh đầu tiên nhận được phản hồi hoàn tất. Lần mở lại không cấp phiên hoặc thực hiện liên kết hồ sơ lần hai. |
| DEF-02 | UC05-TC01 | Đạt trên Node. Người thuê chưa có phòng đổi mật khẩu được, mật khẩu cũ và phiên cũ mất hiệu lực. |
| DEF-03 | UC69-TC02 | Đạt trên giao diện. Kỳ thiếu hiển thị “Chưa có dữ liệu”. |
| DEF-04, DEF-12 | UC11-TC02, UC44-TC02, UC44-TC03 | Đạt trên Chrome cục bộ. Trên bản public, người chưa liên kết thấy ô nhập mã. Người đã trả phòng mở được hóa đơn và phụ lục cũ. |
| DEF-05, DEF-06 | UC56-TC02, UC56-TC03, UC19-TC02, UC51-TC03 | Đạt trên Node. Phản hồi và đổi trạng thái gửi thông báo trong ứng dụng cho bên còn lại theo quyền và tùy chọn thông báo. |
| DEF-07, DEF-08, DEF-09 | UC08-TC06, UC09-TC03, UC23-TC03 | Đạt trên Chrome cục bộ. Khi chặn lưu trữ có danh sách hợp đồng, sau khi lưu nội quy có lựa chọn thông báo, chi tiết hợp đồng sắp hết hạn có thao tác nhắc. |
| DEF-10 | UC61-TC02 | Đạt trên Chrome cục bộ. Khi kín lịch 12–13 giờ, hệ thống đề xuất 13–14 giờ và nhận đặt khung đó. |
| DEF-11 | UC67-TC08 | Đạt trên Node với 12.000 phòng giả. Trả HTTP 202 và mã công việc. Ca hồi quy riêng trên Node và Worker mô phỏng kiểm tra thông báo, tệp hoàn tất, số dòng và quyền tải. |
| Ca VietQR | UC36-TC01 | Đạt với dữ liệu giả. Đọc ảnh do nhà cung cấp trả về cho hóa đơn public phòng 101, đối chiếu ngân hàng 970436, tài khoản giả toàn số 0, số dư 4.037.500 đồng và nội dung chuyển khoản với giao diện. |

Mười bốn ca có bằng chứng từ kịch bản L6 chạy lại trên SQLite trong bộ nhớ. Kịch bản kiểm tra nội quy chờ hộp thoại đề nghị gửi thông báo, và hợp đồng dùng ngày hết hạn tương đối để còn nằm trong khoảng nhắc. UC02-TC07 có ca kiểm tra API riêng. Bộ kiểm thử kỹ thuật chạy 285/285 đạt và kiểm tra render đạt 134 lượt. TypeScript, build production và đóng gói Worker đều thành công. Build còn cảnh báo kích thước gói JavaScript.

## Kiểm tra web public

Năm tài khoản thử đăng nhập thành công qua HTTPS và thấy đúng tập dữ liệu. Chrome kiểm tra luồng đăng nhập của bốn tài khoản, dùng khung nhìn 1366 px cho chủ trọ và 390 px cho người thuê. Người thuê gửi ảnh tháng 12 và báo chuyển khoản mô phỏng. Chủ trọ thấy cả hai ở phía quản lý. Lịch sử hóa đơn, tài liệu sau trả phòng và hướng dẫn nhập mã mời đều mở được trên web. [Hướng dẫn cho nhóm](SPRINT5-PUBLIC-QA.md)

## Điều kiện nghiệm thu còn lại

- **UC01-TC06.** Cần Worker thử nghiệm và hộp thư do nhóm kiểm soát để xác nhận thư được giao và liên kết một lần hoạt động từ hộp thư.
- **UC28-TC07 / NFR-05.** Cần ít nhất 100 ảnh công tơ chất lượng tốt với nhãn độc lập đã chốt trước khi chạy, chấm riêng điện và nước theo đề xuất đầu tiên.
- Kiểm tra điện thoại vật lý và diễn tập demo cuối kỳ thuộc phần nghiệm thu Build 3. Đợt này dùng Chrome máy tính với khung nhìn hẹp cho giao diện di động.
