# Trozy PA5 · Bàn giao kiểm thử nhóm ngày 09/12/2026

Nhóm có **451 mã ca riêng cho 72 use case thuộc phạm vi phát hành**, trải trên 23 module. UC64/B05 là phần dự báo tùy chọn. Sổ PA5 hiện ghi `Not Run` cho 451 ca ở năm tab cá nhân. Mười lăm hành trình KT-01–KT-15 giúp thử các chức năng nối tiếp nhau. Mỗi thành viên ghi kết quả quan sát vào đúng dòng UC–TC của mình. [Sổ kiểm thử độc lập](../../pa/PA5/Trozy_PA5_Kiem_thu_doc_lap.xlsx) · [Phạm vi và quyết định sau PA3](../requirements/FEATURE-COVERAGE.md)

## Chuẩn bị một lượt dùng chung

Chọn một bản có thay đổi ngày 09/12. Với bản local, làm theo phần chạy trên máy của dự án. Nếu thử web của nhóm, ghi phiên bản đã triển khai vào sổ trước khi so kết quả. Dùng hai phiên đăng nhập riêng cho chủ trọ và người thuê. Ghi chung **cơ sở, mã phòng, người thuê, mã hợp đồng và kỳ hóa đơn**. Tách một lượt thuê khác để thử trả phòng, hoàn cọc và xử lý dữ liệu cá nhân. [Chạy Trozy](../../README.md) · [Bộ QA của nhóm](SPRINT5-PUBLIC-QA.md)

| Bước | Người phụ trách theo sổ | Thao tác và dữ liệu bàn giao |
| --- | --- | --- |
| 1 | Dũng · KT-01–03 | Chọn hoặc tạo cơ sở và phòng QA, thử nội quy và số liệu tổng quan. Mở thêm phiên tài khoản cơ sở khác để đối chiếu phạm vi. Giao mã cơ sở/phòng cho Quốc. |
| 2 | Quốc · KT-04–05 | Tạo hồ sơ, liên kết tài khoản, kích hoạt hợp đồng có hiệu lực trong kỳ thử. Xác nhận phiên bản và mở PDF từ tài khoản người thuê. Giao đúng phòng, kỳ và tài khoản đã liên kết cho Lâm. |
| 3 | Lâm · KT-07–09 | Đăng ký và duyệt xe trước khi xem phí. Thiết lập giá dịch vụ, nhập phụ phí hoặc giảm trừ. Người thuê gửi ảnh, chủ trọ đối chiếu điện và nước rồi chốt đúng phòng/kỳ. Lập nháp, kiểm từng dòng, phát hành và bàn giao **mã hóa đơn cùng số còn nợ** cho Quang. Thử chồng giờ và hủy lịch tiện ích trên dữ liệu riêng. |
| 4 | Quang · KT-10, KT-12 | Báo chuyển khoản mô phỏng, đối chiếu trước khi xác nhận, thử trả một phần, đủ và vượt trên hóa đơn QA phù hợp. So biên nhận, số còn nợ, sổ thu chi và báo cáo. Ghi mã biên nhận để kiểm tra sửa sai có lý do. |
| 5 | Huy · KT-13–15 | Gửi sự cố, kiểm tra đề xuất AI trên phiếu đã lưu, ghi kết quả rồi cho người thuê xác nhận hoặc mở lại. Ghi mã phiếu hư hỏng và giao Lâm thử phí ở hóa đơn kế tiếp. Thử trao đổi hỗ trợ và soạn, hủy, xác nhận gửi thông báo bằng trợ lý. |
| 6 | Quốc và Quang · KT-06, KT-11 | Dùng lượt thuê dành cho trả phòng. Duyệt yêu cầu, lập biên bản, xác nhận hai bên, lập và thu hóa đơn cuối, đối chiếu hư hỏng với cọc. Thử bất đồng, sửa phương án và khoản vượt cọc trước khi đóng lượt thuê. Đăng nhập lại để kiểm tra quyền xem lịch sử. |

Các hành trình trên dùng cho phần liên thông. Trong từng tab cá nhân, chạy thêm các mã UC–TC của người phụ trách, gồm cả OTP và phiên đăng nhập, chuyển phòng, OCR hợp đồng, cập nhật hồ sơ, nhật ký truy cập, nhập/xuất, UC67 và phân tích tiêu thụ. Đối chiếu kết quả trống, dữ liệu sai, gửi lặp và quyền của tài khoản thứ hai theo từng dòng. Ghi thiết bị, phiên bản, dữ liệu đầu, kết quả thực tế và ảnh minh chứng ở các cột tương ứng. [Ma trận module và phần cần thử tay](PA5-REMAINING-TEST-PLAN.md)

## Các ca cần thử lại trên bản có thay đổi

Các số tiền dưới đây dùng cho **một phòng QA riêng**. Khi phòng đã có dịch vụ khác, so từng dòng theo tên, hoặc lấy chênh lệch giữa hai lần xem trước.

| Use case | Cách thử | Kết quả mong đợi |
| --- | --- | --- |
| UC26, UC29, UC32 · cấu hình theo kỳ | Trên cơ sở thử, đặt kỳ sau dùng điện khoán 90.000 đ, nước 20.000 đ/người. Mở kỳ hiện tại và kỳ sau. Thử lập kỳ theo công tơ lúc chưa chốt rồi thử lại sau khi chủ đã xác minh. | Kỳ trước giữ phương thức và giá có hiệu lực của kỳ đó. Nếu chưa từng cấu hình thì dùng giá mặc định 3.500 đ/kWh và 15.000 đ/m³. Kỳ sau dùng khoán và đầu người. Màn hình điện nước, trình soạn và bản xem trước phải khớp nhau. |
| UC30–UC31 · giá, số lượng và phạm vi | Tạo dịch vụ theo phòng 80.000 đ, đặt mốc 90.000 đ từ tháng sau. Người thuê mở Dịch vụ & phụ phí, xem lịch sử rồi tải lại. Thử thêm dịch vụ chỉ thuộc hợp đồng cũ và phụ phí tháng trước. | Tháng hiện tại hiển thị 80.000 đ và số lượng 1. Lịch sử có cả hai mốc. Khoản thuộc hợp đồng cũ hoặc phụ phí tháng trước vắng khỏi danh sách đang áp dụng. Dùng một dịch vụ khác để thử ngừng từ kỳ sau và kiểm tra lại hai tháng. |
| UC30, UC32–UC34 · sửa giảm trừ | Với dịch vụ 80.000 đ và xe đã duyệt 25.000 đ, thêm giảm trừ 5.000 đ có ghi chú. Lưu nháp, quay lại Dịch vụ & phụ phí và sửa giảm trừ thành 7.000 đ. Mở lại đúng mã nháp rồi phát hành. | Tổng ba dòng từ 100.000 đ còn 98.000 đ. Tổng hóa đơn giảm 2.000 đ. Ghi chú mới có trên dòng giảm trừ. Sau phát hành, sửa sai qua điều chỉnh hóa đơn có lý do và lịch sử. |
| UC60, UC31–UC33 · ngừng gửi xe | Người thuê đăng ký xe. Chủ xác nhận và đặt phí 25.000 đ. Người thuê mở Phương tiện, chọn Ngừng gửi xe rồi xác nhận. Thử lại bằng chủ trên xe khác. Thử hủy riêng một xe còn chờ. | Xe đang gửi vẫn tính trong tháng yêu cầu. Từ tháng tiếp theo, phí gửi xe và số xe dùng tính dịch vụ theo xe đều loại xe đã ngừng. Xe chờ bị hủy chưa phát sinh phí. Điều chỉnh riêng tiền thuê trên hóa đơn đã phát hành giữ nguyên các dòng xe của hóa đơn đó. |

Nếu dùng bộ **PA5 Cá nhân v1**, người thuê `moi` đã gắn với CANHAN-01 ở An Nhiên. Lượt 13–16 phải dùng phòng này xuyên suốt. Người thuê phòng 101 có lượt thuê riêng. Trong bộ cá nhân, các số tiền và mốc giá thực hiện theo hướng dẫn của lượt 13. [Hướng dẫn lượt 13](PA5-LUOT-13-HUONG-DAN-CHI-TIET.md) · [Lịch các lượt tiếp theo](PA5-REMAINING-TEST-PLAN.md)

## Điều kiện nghiệm thu riêng

- **Email và OTP.** Dùng hộp thư do nhóm kiểm soát để nhận, mở và thử lại liên kết hoặc mã theo ca. Ghi thời điểm gửi/nhận và che mã trong ảnh.
- **OCR công tơ.** Trên public, thử gửi ảnh, yêu cầu chụp lại, đối chiếu và xác minh bằng chủ trọ. Chấm độ chính xác UC28-TC07/NFR-05 trên runtime local với ít nhất 100 ảnh có nhãn độc lập và thống kê riêng điện, nước. Đề xuất OCR luôn qua chủ trọ duyệt.
- **Điện thoại thật.** Thử quyền camera, xoay màn hình, tải tệp, thêm vào màn hình chính, mất mạng rồi khôi phục. Ghi riêng thiết bị, trình duyệt và tình trạng sau tải lại.

## Bằng chứng cục bộ ngày 09/12/2026

| Kiểm tra | Kết quả |
| --- | --- |
| Node 24, API và tích hợp | 289/289 đạt. |
| Unit PA5 | 416 ca JS/TS và 90 ca Python đạt, tổng 506/506. Lệnh PA5 trả mã 1 do độ phủ câu lệnh JS/TS là 57,35%, dưới ngưỡng 80%. Frontend đạt 22,29%, JS/TS ngoài frontend đạt 86,97% và Python đạt 87,92%. [Báo cáo chi tiết](../../pa/PA5/Unit/Ket-qua.md) |
| Kịch bản nối hai vai | Qua API Node và Worker mô phỏng, đăng ký xe, duyệt phí, lưu nháp, thêm rồi sửa giảm trừ, ngừng xe, phát hành, xem hóa đơn từ tài khoản người thuê và kiểm tra kỳ sau. [Ca liên thông](../../tests/unit/application-routes.spec.mjs) |
| Giao diện | 10/10 script giao diện đạt, có 134 lượt render theo trang, vai trò và cơ sở. Trên Chrome với dữ liệu SQLite trong bộ nhớ, màn hình dịch vụ có số lượng và phí xe ở 390 và 1440 px. Người thuê ngừng gửi xe và nhìn thấy kỳ ngừng đã lưu. |
| Đóng gói | TypeScript, Vite production build và Worker dry-run đạt. Vite còn cảnh báo một số gói vượt 500 kB. Các sửa đổi nằm trong workspace local. |
