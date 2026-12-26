# PA5 cá nhân · Đối chiếu phạm vi và kế hoạch kiểm thử tiếp

Đối chiếu mã nguồn ngày 08/12/2026. Người kiểm thử đã xác nhận xong lượt 12. Lượt tiếp theo là 13.

Môi trường nghiệm thu là ứng dụng public Trozy với bộ dữ liệu PA5 Cá nhân v1.
Nguyên tắc Mỗi ca phải có bước thành công, đầu vào sai hoặc trạng thái lỗi phù hợp, kiểm tra quyền khi có liên quan và bằng chứng trước khi chuyển ca.

## Kết quả tự động ngày 08/12/2026

[Kết quả ngày 09/12](PA5-KET-QUA-20261209.md) được lưu riêng. Kế hoạch này dành cho bộ cá nhân. Năm thành viên dùng phiếu thử ngày 25/12 trong gói riêng đã chia theo người.

| Phép kiểm | Kết quả trên mã nguồn cục bộ |
| --- | --- |
| Hệ thống, API và tích hợp Node | 289/289 đạt. V8 đo riêng 55 mô-đun nguồn Node được nạp, đạt 92,95% dòng, 84,08% nhánh và 87,19% hàm. Phép đo này không bao gồm các trang React TSX. |
| Unit PA5 JS/TS | 405/405 đạt, tăng 128 ca so với lượt 18:20. Độ phủ câu lệnh ngoài frontend tăng từ 40,50% lên 85,90% (5.903/6.872), cả 57 tệp đều vượt 80%. Toàn bộ JS/TS tăng từ 31,70% lên 56,26% (7.146/12.700). |
| Unit PA5 Python OCR | 90/90 đạt, tăng 10 ca. Độ phủ câu lệnh tăng từ 80,37% lên 87,92% (1.106/1.258). Cả 7 tệp đều vượt 80%. |
| Giao diện | 10/10 script đạt, gồm 134 lượt render theo trang, vai trò và cơ sở. Các lượt trên điện thoại thật ghi riêng bên dưới. |
| Bản phát hành thử | TypeScript, Vite build và đóng gói Worker bằng Wrangler dry-run đạt. Vite còn cảnh báo kích thước một số gói. Thay đổi ngày 08/12 ở mã nguồn cục bộ. |

Bộ unit và bộ Node có 12 ca dùng chung. Báo cáo từng ca và độ phủ theo tệp nằm trong [kết quả PA5](../../pa/PA5/Unit/Ket-qua.md). Số liệu đầu ngày và các lỗi ban đầu nằm trong [báo cáo ngày 07/12](AUTOMATED-TESTS-20261207.md).

## Các ca cần thử tay trước

| Trạng thái | Ca và thao tác | Kết quả mong đợi |
| --- | --- | --- |
| Chờ nhận thư thật | **UC01-TC06 và OTP.** Dùng hộp thư thật do người thử kiểm soát. Đăng ký chủ trọ, mở thư, đặt mật khẩu, đăng nhập rồi mở lại liên kết. Thử quên mật khẩu và yêu cầu mã mới. | Liên kết tạo chủ trọ dùng được một lần trong 24 giờ. OTP có hiệu lực 10 phút. Lưu thời điểm nhận và kết quả, che liên kết và mã trong ảnh. |
| Đã sửa local, chờ thử tay | **UNIT-01, lượt 13 và 15.** Tạo dịch vụ 100.000 đ cho CANHAN-01, hiệu lực từ tháng sau. Mở nháp ở hai tháng. Thử cả dịch vụ có giá cũ. | Kỳ trước lần đầu áp dụng không có dòng phí đó. Dịch vụ có lịch sử lấy đúng giá từng kỳ. Không cần phát hành để đối chiếu. |
| Đã sửa local, chờ thử tay | **UNIT-02, lượt 14.** Người thuê gửi ảnh, chủ nhà mở ảnh gốc và yêu cầu chụp lại với lý do cụ thể. Người thuê mở phiếu, đọc lý do rồi gửi lại. | Đúng người gửi thấy lý do. Chỉ số và hóa đơn giữ nguyên cho tới khi chủ xác minh theo luồng. Nếu bộ đọc local yêu cầu chụp lại, chủ thấy hướng dẫn xử lý ảnh. |
| Đã sửa local, chờ thử tay | **UNIT-03.** Mở phiên khách, chặn tạm tải phiên để thấy lỗi kết nối. Bỏ chặn rồi bấm “Thử kết nối lại”. | Khi máy chủ nhận lại yêu cầu và trả 401 cho phiên khách, biểu mẫu đăng nhập xuất hiện ngay. |
| Đã sửa local, chờ thử tay | **Trợ lý, lượt 20.** Yêu cầu soạn thông báo cắt nước “09:00 đến 11:00” cho phòng thử. Kiểm tra cả tiêu đề lẫn nội dung trước khi xác nhận. | Bản nháp giữ đúng khung giờ, không tự thêm khoản thu hoặc tự gửi thông báo. |
| Đã sửa local, chờ thử tay | **Trợ lý, lượt 20.** Chọn một cơ sở có phòng trống đã biết, hỏi “Có những phòng trống nào?”. Hỏi tiếp “Thiết bị hỏng ở phòng 101?” với phòng thử có phiếu sửa chữa. | Câu đầu liệt kê phòng trống đúng cơ sở. Câu sau trả về phiếu sửa chữa đúng phòng. Đối chiếu danh sách phòng, phiếu và nguồn trích dẫn. |
| Chờ dữ liệu và thiết bị | **UC28-TC07 / NFR-05 và lượt 23.** Chấm đề xuất đầu tiên trên ít nhất 100 ảnh có nhãn độc lập chuẩn bị trước, thống kê riêng điện và nước. Thử camera, xoay màn hình và mất mạng trên điện thoại thật. | Có số đo độ chính xác theo loại công tơ và bằng chứng riêng cho từng thao tác trên thiết bị. |

**Thư đăng ký.** Ở lần kiểm đầu ngày 08/12, Worker thiếu cấu hình gửi thư và trả `mailAvailable=false`. Lần kiểm sau khi cấu hình trong cùng ngày ghi nhận phiên bản phục vụ lưu lượng đã có Secret `BREVO_API_KEY`, biến `MAIL_FROM` và trả `mailAvailable=true`. Trên Node local, thư đăng ký được lưu trong outbox. Ca UC01-TC06 còn chờ người thử nhận và mở liên kết trong hộp thư thật. [Cấu hình Worker](../CLOUDFLARE.md)

## Bằng chứng nền của lượt thủ công

- `CODEX_PROGRESS.md`, `docs/test/PA5-CANHAN-TEST-REPORT.md` và hướng dẫn PA5 cá nhân.
- `docs/requirements/FEATURE-COVERAGE.md`, `docs/PROJECT-STATUS.md`, menu trong `src/frontend/navigation.ts` và các trang trong `src/frontend/pages`.
- Kết quả thủ công từ lượt 01 đến 12 nằm trong [nhật ký cá nhân](PA5-CANHAN-TEST-REPORT.md). Các bước ở lượt 13–23 bên dưới đang chờ người dùng thực hiện.

## Ma trận trạng thái nghiệm thu thủ công

| Module | Phạm vi | Trạng thái sau đối chiếu | Phần đã có bằng chứng người dùng | Phần còn phải thao tác |
| --- | --- | --- | --- | --- |
| M01 | Tài khoản | Một phần | Đăng nhập đúng, vai trò, thông tin tài khoản và đăng xuất | Mật khẩu sai, giữ phiên sau tải lại độc lập, đăng xuất mọi phiên, sửa hồ sơ, đổi mật khẩu, tùy chọn thông báo, email và OTP khi có hộp thư thật |
| M02 | Cơ sở | Đạt ở luồng chuyển cơ sở | Danh sách cơ sở, Tổng quan, chuyển An Nhiên/Bình Minh, giữ lựa chọn sau F5 và phạm vi người thuê | Thêm, sửa, nội quy, ngày lập hóa đơn, lưu trữ hoặc xóa cơ sở có ràng buộc |
| M03 | Phòng | Một phần | Tạo CANHAN-01 và kiểm tra đầu vào bắt buộc, trùng mã, giá trị biên, F5 và phạm vi | Sửa, tìm/lọc, đổi trạng thái, lịch sử phòng và bảo trì có người đang ở |
| M04 | Người thuê | Một phần | Tạo hồ sơ, che CCCD, kiểm tra phạm vi và liên kết tài khoản `moi` | Thành viên, sức chứa, nhận/chuyển/rời phòng, lịch sử và các trường hợp email hoặc mã mời khác |
| M05 | Hợp đồng | Đạt ở luồng chính | Nháp, kích hoạt, xác nhận, đồng bộ, PDF, gia hạn và phụ lục v2 | Trùng lịch, ngày sai, đổi phòng, kết thúc và lịch sử sau kết thúc |
| M06 | Công tơ | Chưa chạy thủ công | Bộ tự động và API đã có kiểm thử | Gửi ảnh điện/nước, xem ảnh gốc, từ chối có lý do, gửi lại, nhập chỉ số, xác minh, chốt kỳ, chỉ số thấp, gửi lặp và thay công tơ |
| M07 | Dịch vụ | Chưa chạy | Unit billing đã phát hiện và sửa lỗi ngày hiệu lực tương lai | Lượt 13 theo hướng dẫn chi tiết, gồm phạm vi, lịch sử giá, ngừng kỳ sau và đối chiếu người thuê |
| M08 | Hóa đơn | Chưa chạy | Nghiệp vụ và API tự động đã kiểm tra | Tạo nháp sau khi đủ dữ liệu, phát hành, PDF, rà soát, điều chỉnh, hủy và lịch sử phiên bản |
| M09 | Thanh toán | Chưa chạy | Luồng API, idempotency và quyền đã có test | Báo chuyển, từ chối, xác nhận, một phần, đủ, vượt, tiền trả dư, hoàn tiền, biên nhận và công nợ |
| M10 | Tiền cọc | Chưa chạy | Nghiệp vụ quyết toán có test | Ghi cọc, khấu trừ, thiếu hoặc vượt cọc, xác nhận hoàn và dòng chi |
| M11 | Sổ thu chi | Chưa chạy | Unit và nghiệp vụ chỉnh biên nhận đã có test | Thêm, sửa, xóa khoản thủ công, lọc, sửa biên nhận, Excel và PDF |
| M12 | Cổng người thuê | Một phần | Hồ sơ liên kết, tên cơ sở và mã phòng trên điện thoại | Dashboard 101, lịch sử 201, tài khoản chưa liên kết và cách ly 102 với dữ liệu 101 |
| M13 | Bảo trì | Chưa chạy | API, phân loại và quy trình hai bên đã có test | Tạo phiếu, ảnh, tiếp nhận, lịch, chi phí, hoàn tất, xác nhận, đánh giá và mở lại |
| M14 | Tài sản | Chưa chạy | Quyền và nhật ký có test | Tạo, sửa, trạng thái, ảnh, lịch sử và liên kết phòng/phiếu/bàn giao |
| M15 | Bàn giao | Chưa chạy | Nghiệp vụ bàn giao và trả phòng có test | Nhận phòng, xác nhận hai bên, trả phòng, hư hỏng, chỉ số, đối chiếu và đóng lượt thuê |
| M16 | Thông báo | Chưa chạy thủ công | Quyền nhận, đọc riêng và nhắc hạn có test | Gửi theo cơ sở/phòng, đọc chưa đọc, thông báo tự sinh và email khi đủ điều kiện |
| M17 | Yêu cầu hỗ trợ | Chưa chạy | API quyền và phản hồi có test | Mở, tiếp nhận, trả lời, giải quyết, phản hồi, mở lại, tệp và liên kết hợp đồng |
| M18 | Tài liệu | Chưa chạy | ACL, phiên bản và tải xuống có test | Tải, sửa phiên bản, chia sẻ, tải lại, tài liệu lịch sử và chặn ngoài quyền |
| M19 | Xe và tiện ích | Chưa chạy | Validation và sức chứa có test | Đăng ký, xác nhận, tính phí, đặt lịch, chồng giờ, hủy và cách ly cơ sở |
| M20 | Báo cáo | Chưa chạy thủ công | UC63 và xuất dữ liệu có test | Lọc kỳ/cơ sở, đối chiếu hóa đơn, thu/chi, CSV, Excel, in hoặc lưu PDF |
| M21 | Quản trị dữ liệu | Chưa chạy thủ công | Import/export, audit và UC67 có test | Cấu hình, nhập xem trước, dòng sai, xuất phạm vi, nhật ký và yêu cầu dữ liệu cá nhân |
| M22 | Phân tích điện nước | Chưa chạy thủ công | B02, UC69/70 và cảnh báo có test | So kỳ, kỳ thiếu, cảnh báo hai vai, đã đọc riêng, đánh dấu sai và thay công tơ |
| M23 | Trợ lý AI | Chưa chạy thủ công | B01, B04, giới hạn phạm vi và ngôn ngữ có test | Hỏi số liệu thực, câu ngoài quyền, giải thích hóa đơn, bản nháp thông báo, xóa lịch sử và lỗi nhà cung cấp |

## Thứ tự kiểm thử tiếp theo

### Lượt 13 · Dịch vụ và phụ phí

Thực hiện theo `PA5-LUOT-13-HUONG-DAN-CHI-TIET.md`. Tạo một dịch vụ `CANHAN-v1 Phí vệ sinh` ở An Nhiên, thử từng trường bắt buộc và giá âm, giới hạn phạm vi vào CANHAN-01, tạo hai mốc giá, ngừng từ kỳ sau, tải lại và đối chiếu trên điện thoại. Chưa lập hóa đơn ở lượt này.

### Lượt 14 · Ảnh công tơ và chốt kỳ

Người thuê `moi` gửi riêng ảnh điện và nước tháng 12/2026 cho CANHAN-01 tại An Nhiên. Chủ nhà mở đúng phòng và kỳ, đối chiếu ảnh gốc, yêu cầu chụp lại một ảnh và ghi lý do. Người thuê đọc lý do rồi gửi lại. Chủ nhà nhập chỉ số đã đối chiếu, xác minh từng loại và chốt. Thử một chỉ số thấp hơn kỳ trước và một lần gửi lặp. Dùng tài khoản 101 để kiểm tra cách ly dữ liệu. Public hỗ trợ duyệt ảnh thủ công.

### Lượt 15 · Hóa đơn

Sau khi chốt CANHAN-01 kỳ 12/2026 ở lượt 14, lập hóa đơn nháp cùng phòng và kỳ. Đối chiếu riêng tiền phòng, điện, nước, dịch vụ và tổng tiền. Dịch vụ vệ sinh ở lượt 13 tính 100.000 đ trong tháng 12. Vì đã hẹn ngừng, dịch vụ vắng khỏi kỳ 01/2027. Để thử riêng mức 120.000 đ tháng 01, dùng một dịch vụ QA khác còn hiệu lực và chuẩn bị đủ dữ liệu lập kỳ đó. Kiểm tra phòng thiếu chỉ số, trùng kỳ, phát hành, xem trên điện thoại, tải PDF, gửi yêu cầu rà soát, điều chỉnh có lý do và kiểm tra lịch sử. Ghi mã hóa đơn để thử thu tiền. Dùng hóa đơn QA riêng để thử hủy.

### Lượt 16 · Thanh toán và công nợ

Từ phiên `moi`, mở đúng mã hóa đơn CANHAN-01 đã phát hành ở lượt 15 rồi báo chuyển khoản mô phỏng. Kiểm tra hóa đơn vẫn còn nợ. Chủ nhà thử từ chối, người thuê báo lại rồi chủ nhà xác nhận một phần. Chia nhánh trên dữ liệu QA riêng để thử thu đúng số còn nợ và thu vượt khi hóa đơn vẫn còn dư nợ. Dùng hóa đơn còn nợ khác của cùng người thuê để thử áp dụng số dư, tải biên nhận và hoàn phần số dư còn lại. Kiểm tra bấm hoặc gửi lặp chỉ tạo một biên nhận.

### Lượt 17 · Sổ thu chi và báo cáo

Tạo một khoản thu và một khoản chi có tiền tố `CANHAN-v1`, lọc theo ngày và cơ sở, sửa rồi xóa khoản thủ công. Sửa biên nhận có lý do và đối chiếu hóa đơn, giao dịch, lịch sử. Mở CSV, Excel, in hoặc lưu PDF. Sang Báo cáo, chọn kỳ có dữ liệu, đối chiếu thu thực tế, công nợ, chi phí và dòng tiền với các màn hình trước.

### Lượt 18 · Bảo trì, hỗ trợ và thông báo

Người thuê tạo phiếu bảo trì có ảnh mẫu. Chủ nhà tiếp nhận, hẹn ngày, cập nhật chi phí hoặc kết quả, đính ảnh sau sửa. Người thuê xác nhận, chấm điểm, phản hồi rồi mở lại nếu giao diện cho phép. Tạo một yêu cầu hỗ trợ riêng để kiểm tra trả lời hai chiều. Gửi một thông báo cho đúng phòng và kiểm tra đọc riêng trên hai vai.

### Lượt 19 · Tài sản, tài liệu, xe và tiện ích

Tạo tài sản `CANHAN-v1`, đổi trạng thái và xem lịch sử. Tải một tài liệu giả, tạo phiên bản mới, kiểm tra người thuê tải được đúng bản được cấp và 102 không đọc được. Đăng ký một phương tiện, xác nhận rồi kiểm tra phí. Tạo một tiện ích có sức chứa một, đặt hai lượt chồng giờ, hủy một lượt và tải lại.

### Lượt 20 · Tiêu thụ điện nước và trợ lý

Sau khi có kỳ đã chốt, mở phân tích để kiểm tra mức dùng, kỳ thiếu, cảnh báo và trạng thái đã đọc trên từng vai. Chủ nhà thử đánh dấu cảnh báo sai. Với Trợ lý Trozy, hỏi một số liệu có trong hóa đơn, bấm nguồn tham chiếu, hỏi dữ liệu ngoài quyền và tạo bản nháp thông báo. Bản nháp chỉ được gửi sau bước xem trước và xác nhận.

### Lượt 21 · Cài đặt, nhập xuất, nhật ký và dữ liệu cá nhân

Kiểm tra sửa hồ sơ, tùy chọn thông báo, đổi mật khẩu bằng tài khoản phụ, cấu hình riêng từng cơ sở, điều khoản mặc định, nhập Excel/CSV có dòng sai, xuất dữ liệu đúng phạm vi và lọc nhật ký. Chỉ thử UC67 trên hồ sơ đã rời phòng và đã tất toán trong bộ QA dành riêng. Kiểm tra xem trước, chọn trường, xác nhận và kết quả lưu.

### Lượt 22 · Bàn giao, trả phòng và tiền cọc

Chỉ dùng hồ sơ QA dành riêng, không kết thúc hợp đồng CANHAN-01 trước khi hoàn tất các lượt trên. Lập biên bản nhận phòng, xác nhận hai bên, tạo biên bản trả phòng, ghi hư hỏng có minh chứng, lập quyết toán, xác nhận phần khấu trừ hoặc hoàn cọc và đóng lượt thuê. Kiểm tra phòng chuyển trạng thái đúng, lịch sử giữ nguyên và hóa đơn cuối chỉ chứa phần còn phải thu.

### Lượt 23 · Kiểm tra xuyên suốt

Chạy lại các luồng quan trọng trên Chrome 320, 390 và 1440 px. Kiểm tra menu, cuộn, bàn phím, hộp thoại, tải tệp, camera hoặc quyền ảnh, xoay màn hình, thêm vào màn hình chính, mất mạng rồi khôi phục và bấm lặp. Mỗi lỗi cần giữ ảnh lần đầu, bước tái hiện, kết quả sau sửa và xác nhận trên public.

## Điều kiện chưa thể kết luận

- Email đăng ký, xác thực, đổi email và OTP cần hộp thư thật và kênh gửi của đúng môi trường. Các địa chỉ `example.test` trong bộ dữ liệu là địa chỉ giả.
- OCR tự động công tơ cần môi trường local có runtime và model. Public hiện chỉ cho luồng gửi ảnh, xem ảnh, xác minh thủ công và chốt.
- UC64 dự báo và B05 là phạm vi tùy chọn, không tính vào tổng chức năng phát hành.
- Lượt 20:39 đạt 495/495 ca unit. Lệnh PA5 trả mã 1 do độ phủ câu lệnh toàn bộ JS/TS đạt 56,26% so với ngưỡng 80%. Frontend đạt 21,33% (1.243/5.828). Ngoài frontend, độ phủ nhánh JS/TS là 76,00% và Python là 78,04%. Các nhánh còn thiếu xem trong [báo cáo độ phủ](../../pa/PA5/Unit/coverage).

## Mẫu ghi kết quả mỗi lượt

Ghi mã lượt, ngày, thiết bị/trình duyệt, tài khoản, cơ sở/phòng/kỳ, dữ liệu đã dùng, từng bước, kết quả mong đợi, kết quả thực tế, trạng thái `Đạt`, `Lỗi`, `Chờ điều kiện` hoặc `Chưa chạy`, cùng ảnh hoặc nguyên văn lỗi. Sau mỗi lỗi, giữ bằng chứng trước sửa và sau thử lại.
