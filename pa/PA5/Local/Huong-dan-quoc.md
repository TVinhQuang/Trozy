# Quốc · Bàn giao và hoàn cọc

Theo một lượt thuê phòng 101 từ biên bản nhận đến khi trả phòng. Kiểm tra các bước Sky chưa hoàn tất trên giao diện.

Chỉ dùng [PA5 Quốc LOCAL] An Nhiên, chủ và thuê 101. Đây là chuỗi có thay đổi dữ liệu QA. Trước Q02 cần hợp đồng đang ở, biên bản nhận đã xác nhận, tháng 12/2026 chưa phát hành hóa đơn và không có yêu cầu trả đang xử lý. Ghi lại mã hợp đồng, số cọc, nợ và kỳ mới nhất. Nếu đã đóng, đừng tạo lại hoặc đổi dữ liệu cũ.

Đọc README.md trong pa/PA5/Local. Sau khi cài và build, chạy npm run pa5:local -- quoc từ thư mục Trozy. Đợi Terminal báo đúng tên bạn và http://127.0.0.1:5215 rồi mở địa chỉ đó. Mở data/pa5/quoc/Tai-khoan.txt trong Trozy. Chọn [PA5 Quốc LOCAL] An Nhiên. Mỗi vai một hồ sơ trình duyệt trên cùng máy. Nếu sai khu hoặc khác địa chỉ thì dừng. Ghi rõ LOCAL và phiên bản vào báo cáo.

## Cách ghi kết quả

Mỗi ca có một kết quả riêng. Chưa thử khi chưa thực hiện. Đạt khi quan sát đủ các điểm cần kiểm. Lỗi nếu hành vi sai, ghi số bước, thực tế và ảnh hưởng. Bị chặn nếu thiếu điều kiện, ghi lý do và phần đã làm. Tệp ảnh đặt theo mã ca và bước, ví dụ Q01-b2.png. Nếu không thể chụp, ghi lý do. Không đưa mật khẩu, mã OTP, QR hay thông tin cá nhân vào báo cáo. Chỉ dùng dữ liệu QA của mình. Không chuyển tiền thật.

Nếu dùng AI, chỉ cung cấp phiếu và bằng chứng đã che dữ liệu riêng. Người thử tự đăng nhập. Chỉ ghi điều được quan sát, không suy ra kết quả từ mong đợi. Không tự gửi thư, gọi dịch vụ ngoài hoặc xác nhận thay người thử. Ghi tên người thực hiện thật và công cụ hỗ trợ.

Dùng bản HTML để điền và tải báo cáo. Nếu chỉ dùng văn bản, lưu một bản sao tên Bao-cao-quoc-PA5.md rồi điền ngay phía dưới từng ca. Không cần điền hai bản. Giữ lần thử đầu khi thử lại. Mỗi ca chỉ đánh giá phần ghi ở đây.

- Người thực hiện · …
- Thiết bị và trình duyệt · …
- Địa chỉ web, phiên bản hoặc giờ chạy · …

## Q01 · Chặn biên bản nhận phòng thứ hai

Chính · UC50 · UC50-TC05 · hồi quy nhận trùng

**Trước khi làm** · Chủ mở Bàn giao phòng, lọc 101. Có một biên bản Nhận phòng đã xác nhận hai bên.

1. Chọn “Xem biên bản”, ghi ngày và hai chỉ số gốc. Đối chiếu trạng thái danh sách với chi tiết.
2. Chọn thêm mới, loại Nhận phòng. Tìm đúng hợp đồng 101. Nếu đã bị loại hoặc khóa, ghi rõ và dừng bước tạo.
3. Nếu vẫn chọn được, dùng đúng chỉ số và ngày cũ, nhập “QA kiểm trùng” vào hiện trạng rồi thử lưu một lần. Tải lại, đếm biên bản. Nếu tạo được bản trùng, không xác nhận và dừng chuỗi.

**Đối chiếu** · Chỉ còn một biên bản nhận hợp lệ, mốc gốc không đổi. Không chọn được hợp đồng đã nhận hoặc bị chặn khi lưu đều là hành vi đúng.

**Minh chứng** · Ảnh biên bản gốc và trạng thái chặn. Nếu phát sinh bản trùng, báo mã bản mới ngay.

### Kết quả Q01

- Ngày thử · …
- Trạng thái · Chưa thử
- Số biên bản trước và sau · …
- Mốc điện, nước và vị trí chặn · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Q02 · Xác nhận trả phòng từ cả hai vai

Sau Q01 · UC51, UC22 · UC22-TC01, UC51-TC01 · nhãn trạng thái

**Trước khi làm** · Q01 an toàn. Chỉ làm trên lượt thuê QA dành để kết thúc. Cần bản có sửa ngày 22/12 để nghiệm thu bản sửa. Mốc tháng 11 dự kiến 1.442 kWh và 126 m³, kiểm tra lại trước khi dùng.

1. Chủ mở Hợp đồng, xem chi tiết 101, chọn “Kết thúc hợp đồng”. Chọn 31/12/2026 và lý do “Trả phòng QA Quốc”. Bấm “Duyệt và mở biên bản trả phòng”.
2. Trong Bàn giao phòng, mở hồ sơ trả vừa tạo. Chọn “Ghi hiện trạng trả phòng”. Nhập “Ghế trầy nhẹ”, điện 1522 và nước 132 nếu khớp mốc đầu. Nếu đã có số mới hơn, dừng để kiểm tra.
3. Chọn “Ghi hư hỏng”, thêm “Ghế trầy QA” 80.000 đ đúng một lần. Dùng tệp minh chứng thử trong thư mục Local “Mau-thu/Ghe-QA.txt”. Lưu và xem lại. Chủ bấm Xác nhận.
4. Thuê 101 mở Bàn giao phòng, xem tệp và số tiền rồi xác nhận. Sau mỗi lần xác nhận, so sánh danh sách và chi tiết của hai vai.

**Đối chiếu** · Các mốc lần lượt là Bản nháp, Chờ người thuê xác nhận và Đã xác nhận hai bên. Chỉ một khoản hư hỏng 80.000 đ. Chưa hoàn cọc hoặc đóng hợp đồng.

**Minh chứng** · Ảnh ba trạng thái. Nếu sai phòng hoặc lệch tiền, dừng Q03–Q05.

### Kết quả Q02

- Ngày thử · …
- Trạng thái · Chưa thử
- Mã hợp đồng, biên bản và chỉ số · …
- Ba trạng thái, minh chứng và mức hư hỏng · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Q03 · Không lập hóa đơn sau tháng trả

Sau Q02 · UC32, UC33 · UC32-TC06, UC33-TC01 · nhánh hồi quy sau ngày trả

**Trước khi làm** · Q02 đã chốt ngày trả 31/12/2026. Chưa đóng hợp đồng.

1. Chủ vào Hóa đơn, chọn “Lập hóa đơn”, phòng 101. Chọn kỳ 01/2027, bỏ chọn hóa đơn cuối nếu đang bật.
2. Xem cảnh báo và trạng thái “Kiểm tra & xem trước”, “Lưu nháp”. Nếu được, thử xem trước. Không xác nhận phát hành kỳ sai.
3. Đóng cửa sổ, tải lại và lọc 01/2027 để kiểm tra có phát sinh nháp hay hóa đơn cho lượt đã trả không.

**Đối chiếu** · Không cho lập hóa đơn thường tháng 01/2027 của lượt này. Việc loại khỏi danh sách hoặc báo quá tháng trả là đúng. Nếu chỉ vướng thiếu chỉ số mà chưa xác định chặn ngày, ghi Bị chặn.

**Minh chứng** · Ảnh kỳ 01/2027 cùng cảnh báo hoặc danh sách phòng bị lọc.

### Kết quả Q03

- Ngày thử · …
- Trạng thái · Chưa thử
- Tháng trả và tháng thử · …
- Cảnh báo, nút bị khóa và số bản ghi mới · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Q04 · Thu đủ nợ và lập phương án hoàn cọc

Sau Q02 · UC41, UC52 · UC41-TC02, UC52-TC02, UC52-TC03

**Trước khi làm** · Q02 hợp lệ. Chỉ thao tác số tiền mô phỏng. Nếu bản ghi đã thay đổi, tính lại từ số thực tế trong khu Quốc.

1. Chủ mở Điện & nước, kiểm tra kỳ 12/2026 của 101. Nếu chưa chốt, dùng “Ghi chỉ số”, nhập đúng mốc biên bản Q02, lưu nháp rồi “Chốt kỳ”. Nếu đã chốt khác mốc, dừng.
2. Chủ vào Hóa đơn, chọn “Lập hóa đơn”, chọn 101 và kỳ 12/2026, bật “Hóa đơn cuối khi trả phòng”. Đối chiếu chỉ số với biên bản và nhập tiền thuê đã thỏa thuận cho tháng đủ 3.500.000 đ nếu hợp đồng đúng giá này. Xem trước và phát hành một lần.
3. Khi còn nợ, vào Tiền cọc, thử “Lập quyết toán”. Ghi vị trí chặn. Nếu máy cho hoàn ngay, dừng trước xác nhận và báo lỗi.
4. Chủ mở Lịch sử thanh toán, xử lý báo chuyển QA đang chờ của 101 nếu có. Theo từng hóa đơn còn nợ, dùng ghi thu mô phỏng đúng phần còn lại sau cập nhật, kể cả tháng 10, 11 và kỳ cuối. Tải lại đến khi nợ bằng 0. Không thu lại khoản đã xác nhận.
5. Vào Tiền cọc, “Lập quyết toán”. So hư hỏng đã đưa vào, chỉ giữ một dòng 80.000 đ, gửi đề nghị. Thuê 101 kiểm tra phương án trước khi bấm “Đồng ý”.

**Đối chiếu** · Còn nợ thì chưa quyết toán được. Khi hết nợ, tiền hoàn bằng cọc đang giữ trừ đúng khoản khấu trừ. Nếu cọc 3.500.000 đ và chỉ trừ 80.000 đ thì hoàn 3.420.000 đ. Dừng nếu chênh.

**Minh chứng** · Ảnh chặn do nợ và phương án đã đồng ý. Không dùng số tiền của bản Sky làm số nợ của Quốc.

### Kết quả Q04

- Ngày thử · …
- Trạng thái · Chưa thử
- Mã hóa đơn cuối và nợ trước, sau · …
- Cọc giữ, khoản trừ, dự kiến hoàn và phản hồi thuê · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Q05 · Hoàn đúng một lần và đóng lượt thuê

Sau Q04 · UC41, UC52, UC22 · UC41-TC01, UC41-TC05, UC52-TC01, UC22-TC05

**Trước khi làm** · Chỉ tiếp tục khi Q04 đã khớp tiền, thuê đồng ý và không còn công nợ.

1. Chủ vào Tiền cọc, tìm đúng hồ sơ. Chọn “Ghi nhận hoàn tiền” và “Xác nhận đã hoàn” một lần trên dữ liệu QA. Tải lại, đếm giao dịch hoàn. Không bấm lần nữa.
2. Chủ vào chi tiết Hợp đồng 101, chọn “Đóng lượt thuê”, đọc lại số liệu rồi xác nhận. Mở Phòng trọ và xem lại 101.
3. Đăng nhập lại thuê 101, kiểm tra còn xem được chứng từ cũ nhưng không thao tác như người đang ở. Ghi nút nào còn xuất hiện.

**Đối chiếu** · Có đúng một khoản hoàn, cọc còn giữ bằng 0, hợp đồng đã kết thúc. Phòng về trống nếu không có cờ bảo trì. Tài khoản cũ chỉ còn quyền lịch sử phù hợp.

**Minh chứng** · Ảnh giao dịch, phòng sau đóng và màn hình thuê cũ. Ghi rõ lượt thuê QA này đã kết thúc.

### Kết quả Q05

- Ngày thử · …
- Trạng thái · Chưa thử
- Số giao dịch hoàn và số tiền thực ghi · …
- Trạng thái hợp đồng, phòng, quyền của thuê cũ · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Bàn giao

Đối chiếu một mã hợp đồng xuyên suốt. Trả lại mã biên bản, hóa đơn cuối, số dư nợ, số tiền hoàn và trạng thái phòng. Không lặp thao tác đã ghi khi mạng chậm.

- Đạt … / Lỗi … / Bị chặn … / Chưa thử … / Tổng 5
- Dữ liệu đã thay đổi và việc còn lại · …
- Khi thử lại, thêm ngày, phiên bản, mã ca và kết quả mới bên dưới.
