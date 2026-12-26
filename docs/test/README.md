# Tra cứu báo cáo và minh chứng kiểm thử

Để biết tính năng nào đang dùng, xem [tiến độ dự án](../PROJECT-STATUS.md). Khi cần đối chiếu một kết quả, chọn tài liệu theo mục đích dưới đây.

| Cần tìm | Nơi tra cứu |
| --- | --- |
| Bản sửa F01–F05, cách lập hóa đơn cuối và truy thu sau đóng | [Quy tắc, hướng dẫn và kiểm thử sau sửa](KHAC-PHUC-F01-F05-20261226.md) |
| Kiểm thử độc lập ngày 26/12, lỗi hóa đơn, trả phòng và hiệu suất | [Báo cáo và cách tái hiện](KIEM-THU-DOC-LAP-20261226.md) · [Đối chiếu 73 UC](qa-20261226/doi-chieu.md) · [Bằng chứng và mã chạy lại](qa-20261226/README.md) |
| Kiểm thử nhóm PA5 ngày 25/12, mỗi người tự ghi báo cáo | Nhóm chia 24 ca thành 5 phiếu. Mỗi thành viên dùng gói riêng nhận từ nhóm. Khi chạy local, xem [hướng dẫn và tài khoản mẫu](../../README.md#chạy-trên-máy). |
| Lưu trữ phân công và sổ ghi kết quả PA5 cũ | [Hướng dẫn 72 UC phát hành và các ca cần thử lại](PA5-KIEM-THU-NHOM.md) · [Sổ ghi kết quả của nhóm](../../pa/PA5/Trozy_PA5_Kiem_thu_doc_lap.xlsx) |
| Báo cáo tách bộ đọc điện/nước, huấn luyện và lần chạy trước khi cấu hình công tơ | [Báo cáo theo mốc](reports/) · [Thử nghiệm không cấu hình trước](reports/METER-ZERO-SETUP-20261105.md) |
| Quy trình thử và kết quả PaddleOCR ban đầu | [Thử nghiệm PaddleOCR](../research/paddleocr-trial/PADDLEOCR-TRIAL-RESULTS.md) |
| Các thế hệ OCR định vùng, chia ô, đối chiếu với Vision | [Minh chứng OCR lịch sử](archive/meter-ocr/) · [Các thiết kế cùng thời](../analysis%20and%20design/archive/) |
| Thay đổi điều hướng, màu sắc và quyền hỗ trợ trong giao diện ngày 01/11 | [Biên bản giao diện](archive/ui/) |
| Dữ liệu đầu vào được script và test sử dụng | [Danh mục ảnh mẫu](fixtures/visionstate-yolo-samples.json) · [Baseline và ảnh đối chứng YOLO](visionstate-yolo-20261031/) |
| Báo cáo do công cụ ghi tại đường dẫn cố định | [Kiểm kê dataset](METER-DATASETS-AUDIT.md) · [Ví dụ AI](AI-LIVE-EXAMPLES.json) |

Các tệp JSON trực tiếp trong thư mục này lưu kết quả theo từng lệnh chạy. Một số script kiểm tra tham số đầu ra chỉ chấp nhận tệp JSON ngay dưới `docs/test/`. Khi tái lập một lần chạy, hãy dùng tên tệp mới để giữ bản minh chứng đã lưu.

Hai bộ mẫu ngày 03/11 có cùng dung lượng nhưng khác nội dung. [Bộ mẫu cấu hình](METER-OCR-CONFIGURATION-SAMPLES-20261103.json) · [Bộ mẫu fine-tune](METER-OCR-FINETUNE-SAMPLES-20261103.json)
