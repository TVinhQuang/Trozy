# Báo cáo kiểm thử cá nhân PA5

## 1. Thông tin chung

- Bộ dữ liệu: `[PA5 Cá nhân v1]`
- Web: `https://trozy.nhom11.workers.dev`
- Thiết bị chính: máy tính với tài khoản chủ nhà và điện thoại với tài khoản người thuê
- Tài khoản đối chứng: người thuê 102, người thuê đã trả phòng 201, tài khoản chưa liên kết `moi`, chủ nhà cơ sở Đối chứng
- Nguyên tắc: mỗi lượt chỉ thay đổi dữ liệu QA cần cho lượt đó. Không ghi mật khẩu hoặc mã bí mật vào báo cáo.

## 2. Quy ước kết quả

| Trạng thái | Ý nghĩa |
| --- | --- |
| Đạt | Người kiểm thử đã thao tác và kết quả khớp mong đợi |
| Lỗi | Có kết quả sai hoặc lỗi cần sửa |
| Đã sửa | Đã có thay đổi xử lý lỗi, chờ kiểm tra lại trên public |
| Chờ điều kiện | Chưa thể kiểm tra do email thật, OCR hoặc điều kiện bên ngoài |
| Chưa chạy | Đã có trong kế hoạch nhưng chưa thao tác |

## 3. Nhật ký theo lượt

| Lượt | Nhóm chức năng | Kết quả | Nhận xét của người kiểm thử | Lỗi hoặc điểm cần cải thiện | Cải thiện đã thực hiện | Bằng chứng |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | Đăng nhập, phân vai, giữ phiên, đăng xuất | Đạt theo xác nhận | Người dùng xác nhận đăng nhập và thông tin đúng | Cần tiếp tục kiểm tra sai mật khẩu và giữ phiên độc lập khi cần | Chưa có thay đổi | Ảnh hoặc ghi chú của người dùng |
| 02 | Tổng quan, cơ sở, phòng, bộ lọc | Đạt | Hai cơ sở hiển thị đúng. F5 giữ lựa chọn. Điện thoại không thấy cơ sở Bình Minh | Chưa ghi nhận | Chưa có thay đổi | Ghi nhận lượt 02 |
| 03 | Tạo phòng CANHAN-01 | Đạt | Đã kiểm tra đầu vào sai và lưu phòng hợp lệ | Chưa ghi nhận | Chưa có thay đổi | Ghi nhận lượt 03 |
| 04 | Hồ sơ người thuê | Đạt | CCCD được che và phạm vi hiển thị đúng | Chưa ghi nhận | Chưa có thay đổi | Ghi nhận lượt 04 |
| 05 | Mã mời và liên kết tài khoản | Đạt | Tài khoản `moi` đã liên kết với CANHAN-01 | Bảng từng hiển thị chậm và ẩn hồ sơ khi chưa có hợp đồng | Thẻ hồ sơ, cơ sở, mã phòng và kiểm tra trạng thái liên kết được cập nhật | Ghi nhận lượt 05 |
| 06 | Tạo hợp đồng nháp | Đạt | Hợp đồng CANHAN-01 tạo đúng ngày, tiền thuê và tiền cọc | Chưa ghi nhận | Chưa có thay đổi | Ghi nhận lượt 06 |
| 07–08 | Kích hoạt và xác nhận hợp đồng | Đạt sau sửa | Người thuê xác nhận được hợp đồng | Chủ nhà đang mở chi tiết thấy trạng thái cũ | Thêm endpoint đọc xác nhận riêng và polling khi đang xem chi tiết | Ghi nhận lượt 07–08 |
| 09 | PDF hợp đồng | Đạt | PDF mở được trên máy tính và điện thoại | Chưa ghi nhận | Chưa có thay đổi | Ghi nhận lượt 09 |
| 10 | Đề nghị gia hạn | Đạt | Đề nghị đến đúng chủ nhà với ngày và nội dung đúng | Chưa ghi nhận | Chưa có thay đổi | Ghi nhận lượt 10 |
| 11 | Duyệt gia hạn và phụ lục v2 | Đạt | Phụ lục v2 và phiếu được cập nhật đúng | Chưa ghi nhận | Chưa có thay đổi | Ghi nhận lượt 11 |
| 12 | Đồng bộ xác nhận phụ lục từ điện thoại sang máy tính | Đạt sau sửa | Người dùng xác nhận v2 trên điện thoại và lượt 12 đã đạt | Trước khi sửa phải F5, thời gian chờ có thể đến 2 phút | Chủ nhà kiểm tra endpoint riêng mỗi 3 giây, tối đa 8 giây khi chi tiết đang mở | Xác nhận của người dùng |
| 13 | Dịch vụ và phụ phí | Chưa chạy | Kiểm tra theo hướng dẫn bên dưới | Chưa có kết quả thực tế | Chưa có thay đổi | Chờ người dùng ghi nhận |

## 4. Theo dõi lỗi và cải thiện

| Mã | Lượt | Hiện tượng | Nguyên nhân hoặc phạm vi | Cách sửa | Kết quả kiểm tra lại |
| --- | --- | --- | --- | --- | --- |
| QA-01 | 05 | Tài khoản đã liên kết nhưng phần hồ sơ cập nhật chậm | Giao diện chờ dữ liệu liên kết theo chu kỳ dài | Kiểm tra lại khi mở ứng dụng, quay lại ứng dụng và theo chu kỳ ngắn hơn | Đã kiểm tra lại trên Chrome, đạt |
| QA-02 | 07–08 | Chi tiết hợp đồng mở sẵn giữ trạng thái xác nhận cũ | Dữ liệu tổng chưa thay đổi trong cửa sổ chi tiết | Endpoint `/api/contracts/:id/confirmation` và polling 3 giây | Đã kiểm tra local, lượt 12 public đã đạt theo xác nhận người dùng |
| QA-03 | 13 và 15 | Hóa đơn có thể thu tiền dịch vụ trước tháng áp dụng | Biểu mẫu, bộ tính phí và danh sách phí gửi lên xử lý ngày hiệu lực khác nhau | Dùng chung cách chọn dịch vụ và giá theo kỳ. Máy chủ kiểm cả danh sách phí do biểu mẫu gửi. | Ngày 08/12 đạt 38/38 ca billing và ca đổi kỳ trên trình soạn hóa đơn. Chờ kiểm tra thao tác public. |

## 5. Khoảng trống còn lại

- Các lượt 13–23 cần tiếp tục kiểm tra theo bộ dữ liệu cá nhân.
- Email đăng ký, xác thực, quên mật khẩu và OTP đang chờ kênh gửi trên Worker cùng hộp thư nhận thật. Nguyên nhân, cách cấu hình và các ca thử tay có trong [kế hoạch nghiệm thu](PA5-REMAINING-TEST-PLAN.md).
- OCR tự động chưa được nghiệm thu trên public vì `meterReader=false`.
- UC64 dự báo và B05 vẫn là phạm vi tùy chọn chưa bật trên public.

## 6. Mẫu ghi cho mỗi lượt mới

### Lượt [số]

- Chức năng:
- Ngày kiểm thử:
- Thiết bị và trình duyệt:
- Tài khoản và cơ sở/phòng:
- Dữ liệu đã dùng:
- Các bước đã thực hiện:
- Kết quả mong đợi:
- Kết quả thực tế:
- Nhận xét của người kiểm thử:
- Lỗi hoặc ảnh hưởng:
- Cải thiện đã thực hiện:
- Kết quả thử lại:
- Trạng thái:
- Bằng chứng:
