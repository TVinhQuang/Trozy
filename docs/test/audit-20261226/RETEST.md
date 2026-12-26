# Kết quả kiểm lại sau sửa ngày 26/12/2026

Bản chuẩn bị cho nhóm chạy local, dựa trên `origin/main` tại `5b460d4`. [Báo cáo gốc](README.md) và ảnh chụp trong báo cáo giữ nguyên trạng thái trước khi sửa. [Kết quả sau sửa](evidence/retest.json) tách riêng để đối chiếu.

## Kiểm lại nghiệp vụ

| Mã | Hành vi cần kiểm khi nhóm dùng bản mới | Kết quả |
| --- | --- | --- |
| D1 | Giữ màn hình hoàn 3.420.000 đ, sửa đề nghị xuống 2.620.000 đ ở phiên khác, rồi đồng ý từ màn hình cũ. | Trả 409, phương án mới vẫn chờ. Phải xem lại và đồng ý đúng phiên bản mới hoàn cọc được. |
| D2 | Mở bản nháp 1.442, sửa sang 1.462 ở phiên khác rồi chốt từ cửa sổ cũ. | Trả 409. Bản 1.462 vẫn là nháp. Mở khóa và lưu lại bằng bản hiện hành hoạt động bình thường. |
| D3 | Duyệt điện khi nước còn chờ và thử chốt. | Trả 409. Tiện ích thiếu số hiển thị chưa xác minh. Có thể nhập tay số thực, kể cả mức tiêu thụ bằng 0. Chỉ bắt buộc với tiện ích tính theo đồng hồ. |
| D4 | Hủy hóa đơn có báo chuyển 3.819.000 đ đang chờ đối soát. | Trả 409. Hóa đơn còn hiệu lực. Báo chuyển chưa xử lý trên hóa đơn cũ đã hủy cũng chặn quyết toán và đóng hợp đồng. |
| D5 | Bỏ khoản hư hỏng 270.000 đ khỏi biên bản đã được hai bên xác nhận khi lập quyết toán. | Bị chặn. Muốn miễn thu, giữ nguyên dòng hư hỏng, nhập 0 đ, ghi lý do rồi gửi người thuê duyệt. |
| D6 | Gửi ảnh đen 1×1. Thử thêm ảnh phẳng 400×200 trên Node. | Không gọi nhà cung cấp. Trình duyệt có hỗ trợ đọc bitmap và Node kiểm tra độ sáng, độ nét. Worker kiểm tra cấu trúc, kích thước trước khi gửi. |
| R1 | Giảm số thực nhận làm tăng nợ 50.000 đ trên hóa đơn đã quyết toán. | Trả 409. Nợ người thuê vẫn là 0. Sửa ngày thực nhận vẫn được. Dùng phiếu truy thu riêng nếu cần thu thêm sau đóng. |
| R2 | Kiểm nhãn EXIF mẫu trước khi tạo yêu cầu tới Gemini. | Cả hai đường gửi đều bỏ nhãn, giữ nguyên tệp chứng cứ. Có kiểm thêm JPEG, PNG và WebP. |

Các thay đổi dùng trường trong bản ghi hiện có. Không cần migration mới cho riêng đợt sửa này. Không sửa dữ liệu đã chốt trước đây. Nếu gặp báo chuyển cũ bị treo, chủ trọ phải đối soát thực tế trước khi xử lý.

## Độ tin cậy của kết quả

- 11/11 ca nghiệp vụ và 4/4 ca kiểm tra ảnh. Chrome và WebKit mỗi bên đạt 7/7 ca người dùng. Thử lại khi mất kết nối trước và sau ghi đều chỉ còn một báo chuyển.
- 133/133 ca hệ thống thuộc chín bộ đã chọn. 134 lượt dựng giao diện theo trang, vai trò và phạm vi cơ sở thành công. Đã chạy lại các bộ từng phát hiện xung đột bản nháp sau mở khóa và hết thời gian chờ đăng nhập.
- Vitest 1.231/1.231, Node 272/272, Python 7/7. Nhánh JS/TS 80,08%, nhánh Python 88,89%. Đã kiểm tra kiểu, build Vite và đóng gói mã Worker cục bộ.
- Chạy lại bằng các lệnh ở cuối [báo cáo ban đầu](README.md). Mỗi ca dùng dữ liệu mẫu. Không gửi ảnh ra ngoài, chuyển tiền thật hoặc triển khai.

## Hiệu năng tổng quan

Node nén gzip phần tóm tắt chủ trọ khi trình duyệt chấp nhận. Chỉ dùng lại bản nén của cùng một phản hồi đã kiểm tra tài khoản và phiên bản dữ liệu. Bộ nhớ đệm của trình duyệt vẫn bị tắt cho dữ liệu riêng tư.

| Phép đo | Trước | Sau |
| --- | ---: | ---: |
| 109 phòng, 2.413 hóa đơn, dung lượng thực truyền | 2.165.614 byte | 78.210 byte |
| 109 phòng, thời gian hiện trang | 2,872 s | 1,300 s |
| 309 phòng, 7.213 hóa đơn, dung lượng thực truyền | 6.487.014 byte | 216.965 byte |
| 309 phòng, thời gian hiện trang | 6,760 s | 1,291 s |
| 309 phòng, P95 khi có 50 yêu cầu đọc đồng thời | 2.113,3 ms | 1.471,1 ms |

Thời gian hiện trang là trung vị ba lượt mỗi cấu hình trên Chrome ở 390 px, giả lập tải xuống 10 Mbps, tải lên 2 Mbps và trễ 80 ms. Dữ liệu mẫu lặp nhiều nên tỷ lệ nén thực tế có thể khác. 860 lượt đo tải đọc sau sửa không có lỗi. P95 đo qua HTTP local, gồm đọc và phân tích JSON. Kết quả không đại diện cho cloud hoặc thiết bị thật.

Chưa nghiệm thu độ chính xác trên 100 ảnh công tơ độc lập, đối soát VietQR thật, thiết bị vật lý hay độ ổn định dài hạn. Không có thay đổi cấu hình public.
