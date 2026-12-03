# Hướng dẫn thử Trozy trên web của nhóm

Mở [Trozy public](https://trozy.nhom11.workers.dev). Bộ dữ liệu ngày 03/12/2026 dùng tên cơ sở bắt đầu bằng **[QA Sprint 5]**. Nhóm giữ thông tin đăng nhập trong tệp riêng. Mỗi người thử nên dùng hai cửa sổ trình duyệt riêng hoặc một cửa sổ thường và một cửa sổ ẩn danh.

| Tài khoản nhóm cấp | Dữ liệu để thử |
| --- | --- |
| Chủ trọ QA | Chọn Nhà trọ An Nhiên để xem phòng 101, hóa đơn, ảnh công tơ, phiếu hỗ trợ và biên nhận. Chuyển sang Bình Minh để so sánh bộ lọc cơ sở. |
| Người thuê phòng 101 | Mở Hóa đơn tháng 11/2026, xem các khoản tiền và lịch sử thanh toán. Vào Điện & nước để gửi ảnh cho kỳ tháng 12. |
| Người thuê đã trả phòng | Từ Tổng quan, mở Xem hóa đơn hoặc Xem tài liệu. Phòng 201 có bốn hóa đơn lịch sử và một phụ lục. |
| Người thuê chưa liên kết | Thử đổi mật khẩu trong Tài khoản. Từ Tổng quan, nhập mã mời chủ trọ tạo cho người thuê phòng 102. Sau khi liên kết, tài khoản này chuyển sang trạng thái mới. |
| Chủ trọ cơ sở riêng | Đăng nhập ở một cửa sổ khác. Tài khoản chỉ thấy cơ sở riêng của mình. |

## Ba luồng có thể thử ngay

1. **Chốt điện nước.** Chủ trọ mở ảnh điện đang chờ của phòng 101, kỳ 12/2026. Phóng to ảnh gốc rồi xác minh hoặc yêu cầu chụp lại. Người thuê có thể gửi thêm ảnh nước. Khi đã đủ bằng chứng và chỉ số, chủ trọ chốt kỳ, xem trước các dòng tiền rồi phát hành hóa đơn.
2. **Đối chiếu thu tiền.** Phòng 101 có báo chuyển khoản mô phỏng 125.000 đồng cho hóa đơn tháng 11. Chủ trọ mở mục Thanh toán, đối chiếu và xác nhận khoản thử. Sau đó đối chiếu số dư hóa đơn, biên nhận của người thuê và dòng thu trong sổ. Tài khoản ngân hàng toàn số 0 chỉ dùng để thử hiển thị VietQR.
3. **Trao đổi giữa hai vai trò.** Người thuê mở phiếu về phí dịch vụ rồi gửi phản hồi. Chủ trọ đọc thông báo, trả lời và đánh dấu đã giải quyết. Người thuê kiểm tra lý do, thông báo và thao tác mở lại. Có thể dùng chức năng Bảo trì để thử quy trình phiếu sửa chữa riêng.

Các thay đổi trên bộ QA được lưu giữa các lần đăng nhập. Khi bắt đầu lượt thử mới, hãy kiểm tra trạng thái hiện tại của ảnh, báo chuyển khoản và phiếu.
