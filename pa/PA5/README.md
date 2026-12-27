# Trozy · Hồ sơ kiểm thử PA5

Nhóm 11 dùng [bộ hồ sơ ngày 27/12/2026](Testing/README.md) để đối chiếu [đề PA5](PA5-24C01.pdf). Bảng dưới liên kết hồ sơ kiểm thử và báo cáo chính thức cho mục C.4.

| Phần | Tài liệu | Nội dung chính |
| --- | --- | --- |
| Kiểm thử tự động · C.4 | [Báo cáo chính thức (PDF)](Testing/Trozy_PA5_C4_Bao_cao_kiem_thu_tu_dong.pdf) | Báo cáo dùng để nộp, kèm kết quả từng lượt và bốn bản xuất độ phủ |
| Kiểm thử chức năng | [Test Plan](Testing/Trozy_PA5_Test_Plan.docx) | Phạm vi, tiêu chí nghiệm thu, môi trường và phân công |
| Kiểm thử chức năng | [Test Cases](Testing/Trozy_PA5_Test_Cases.xlsx) | 457 mã ca, bước thực hiện, kỳ vọng, kết quả thực tế và người kiểm tra |
| Kiểm thử chức năng | [Test Report](Testing/Trozy_PA5_Test_Report.xlsx) | Tổng kết theo UC, bảng lỗi, kết quả 457 mã ca và minh chứng trong bốn sheet theo bố cục PA4 |
| Kiểm thử tự động | [Automated Testing Report](Testing/Trozy_PA5_Automated_Testing_Report.xlsx) | 2.414 lượt đạt, script, thành phần, ánh xạ UC, độ phủ và số đếm gốc |

**Cách đối chiếu khi vấn đáp**

1. Trong **Test cases**, tìm UC36-TC01 để xem bước chọn ngân hàng và kiểm tra BIN. Tìm cùng mã ở **Case results** trong Test Report để xem kết quả. Tham chiếu S05 dẫn tới xác nhận VietQR trong **Session evidence**.
2. Với Auto Testing, lọc **Case results** theo `Chrome` hoặc `WebKit`, chọn `UC36-S01` và đọc cột **Entry script**. Kiểm tra từng chỉ số từ **Code coverage** về **Coverage exports**. Hai trình duyệt chạy lại cùng các kịch bản UI.

**Phạm vi đã kiểm tra theo đề**

- Mỗi UC phát hành có ít nhất 5 ca chức năng, cao hơn mốc 3. Có 72 UC phát hành và 2 ca vận hành ngoài UC. Bài đo OCR trên 100 ảnh đã bỏ. Luồng Gemini Vision vẫn yêu cầu chủ trọ kiểm tra ảnh gốc.
- Bộ system có ít nhất 5 kịch bản cho mỗi UC phát hành. Bộ UI có kịch bản gắn trực tiếp với 55/72 UC. Nếu yêu cầu được chấm riêng ở cấp giao diện cho từng UC, minh chứng UI hiện còn thiếu.
- Độ phủ câu lệnh unit JS/TS 86,07%, unit Python 89,66% và system JS/TS 82,72% đều qua mốc 80%. Lệnh unit là `npm run test:unit`. [Cấu hình unit](Unit/README.md) · [Bằng chứng](Testing/Evidence/) · [Phiếu thực hành local](Local/README.md).
- Báo cáo mô tả các ca sinh theo tham số và các ca viết sẵn. Khi trình bày phần testing agent, có thể dùng `tests/unit/billing.spec.mjs` để minh họa cách Vitest sinh từng ca từ bảng dữ liệu.
