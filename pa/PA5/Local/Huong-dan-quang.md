# Quang · Tiền thu, chứng từ và báo cáo

Đối chiếu số dư trước và sau xác nhận, mở chứng từ thật và so bảng Excel với bản in.

Dùng chủ và thuê 101 của Quang tại An Nhiên. Hóa đơn 11/2026 dự kiến 4.000.000 đ, đang có báo chuyển 125.000 đ. Kiểm tra hiện trạng trước khi ghi. Toàn bộ số tiền là dữ liệu QA. Không chuyển tiền, không thay tài khoản nhận tiền. Ảnh QR có thể cần mạng để tải từ dịch vụ tạo mã VietQR. Chỉ dùng dữ liệu giả. Nếu ngoại tuyến, ghi phần QR bị chặn và tiếp tục đối chiếu số dư.

Đọc README.md trong pa/PA5/Local. Sau khi cài và build, chạy npm run pa5:local -- quang từ thư mục Trozy. Đợi Terminal báo đúng tên bạn và http://127.0.0.1:5214 rồi mở địa chỉ đó. Mở data/pa5/quang/Tai-khoan.txt trong Trozy. Chọn [PA5 Quang LOCAL] An Nhiên. Mỗi vai một hồ sơ trình duyệt trên cùng máy. Nếu sai khu hoặc khác địa chỉ thì dừng. Ghi rõ LOCAL và phiên bản vào báo cáo.

## Cách ghi kết quả

Mỗi ca có một kết quả riêng. Chưa thử khi chưa thực hiện. Đạt khi quan sát đủ các điểm cần kiểm. Lỗi nếu hành vi sai, ghi số bước, thực tế và ảnh hưởng. Bị chặn nếu thiếu điều kiện, ghi lý do và phần đã làm. Tệp ảnh đặt theo mã ca và bước, ví dụ G01-b2.png. Nếu không thể chụp, ghi lý do. Không đưa mật khẩu, mã OTP, QR hay thông tin cá nhân vào báo cáo. Chỉ dùng dữ liệu QA của mình. Không chuyển tiền thật.

Nếu dùng AI, chỉ cung cấp phiếu và bằng chứng đã che dữ liệu riêng. Người thử tự đăng nhập. Chỉ ghi điều được quan sát, không suy ra kết quả từ mong đợi. Không tự gửi thư, gọi dịch vụ ngoài hoặc xác nhận thay người thử. Ghi tên người thực hiện thật và công cụ hỗ trợ.

Dùng bản HTML để điền và tải báo cáo. Nếu chỉ dùng văn bản, lưu một bản sao tên Bao-cao-quang-PA5.md rồi điền ngay phía dưới từng ca. Không cần điền hai bản. Giữ lần thử đầu khi thử lại. Mỗi ca chỉ đánh giá phần ghi ở đây.

- Người thực hiện · …
- Thiết bị và trình duyệt · …
- Địa chỉ web, phiên bản hoặc giờ chạy · …

## G01 · Đối chiếu QR với khoản báo đang chờ

Chính · UC36, UC39 · UC36-TC01, UC39-TC01, UC39-TC07 · chỉ phần hiển thị

**Trước khi làm** · Kỳ 11/2026 của 101 còn nợ. Không quét để thanh toán. Nếu mã đã ẩn do đang chờ, dùng một hóa đơn QA khác còn nợ để kiểm riêng phần hiển thị.

1. Chủ mở Cài đặt, Thông tin nhận tiền, ghi tên ngân hàng và hai số cuối tài khoản mẫu. Không chụp nguyên tài khoản.
2. Thuê 101 mở Hóa đơn, chọn kỳ 11/2026. Đối chiếu số còn nợ, thông tin nhận, nội dung có kỳ, cơ sở và phòng. Nếu mã hiện thì so số tiền hiển thị. Không tạo báo mới.
3. Mở Lịch sử thanh toán của hai vai, tìm báo 125.000 đ. So dư nợ trước khi chủ xác nhận. Ghi riêng nếu QR không tải được hoặc dữ liệu mẫu đã đổi.

**Đối chiếu** · Khi còn chờ, báo chuyển chưa làm giảm nợ. Thông tin nhận, phòng và kỳ đúng. Nếu số dư ban đầu là 4.000.000 đ thì vẫn là 4.000.000 đ. Ca này không xác nhận giao dịch ngân hàng thật.

**Minh chứng** · Ảnh đã che QR, mã tài khoản và thông tin riêng. Đối soát thực UC36-TC01 vẫn để mở.

### Kết quả G01

- Ngày thử · …
- Trạng thái · Chưa thử
- Mã hóa đơn, số nợ, số đang chờ · …
- Kỳ, phòng, số tiền trên QR và trạng thái · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## G02 · Xác nhận một khoản và kiểm tra biên nhận

Sau G01 · UC37, UC39 · UC37-TC02, UC39-TC01 · thu một phần trên QA

**Trước khi làm** · Chỉ xử lý đúng báo chuyển QA 125.000 đ còn chờ ở 101 tháng 11/2026. Nếu đã xử lý, ghi Bị chặn, không tạo bản trùng.

1. Chủ vào Lịch sử thanh toán, mục “Báo chuyển khoản chờ xác nhận”. Đối chiếu hóa đơn, người thuê và 125.000 đ. Trên dữ liệu mô phỏng bấm “Xác nhận nhận tiền” đúng một lần.
2. Tải lại cả hai vai. Kiểm tra số nợ mới, lịch sử, mã biên nhận và mở PDF biên nhận của thuê 101.
3. Chủ mở Sổ thu chi, lọc theo ngày thực ghi trên biên nhận. Đếm dòng thu gắn với mã vừa ghi, lưu mã cho G05.

**Đối chiếu** · Có một biên nhận và một dòng thu 125.000 đ. Nợ mới bằng nợ cũ trừ 125.000 đ, tức 3.875.000 đ nếu ban đầu 4.000.000 đ. Hai vai khớp nhau sau tải lại.

**Minh chứng** · Ảnh biên nhận và dòng sổ đã che tài khoản. Nếu chậm, tải lại trước khi kết luận.

### Kết quả G02

- Ngày thử · …
- Trạng thái · Chưa thử
- Nợ trước, nợ sau, chênh lệch · …
- Mã, ngày biên nhận và số dòng thu · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## G03 · Đọc PDF của hóa đơn đã điều chỉnh

Chính · UC33, UC34 · UC33-TC02, UC33-TC03, UC34-TC03

**Trước khi làm** · Dùng hóa đơn QA 102 tháng 11/2026 độc lập với G02. Ưu tiên bản đã điều chỉnh. Nếu còn v1, chỉ điều chỉnh hóa đơn chưa thu và không có báo chuyển chờ.

1. Chủ mở Hóa đơn của 102. Ghi tổng cũ và phiên bản. Nếu đã có v2, lấy số trước và sau từ lịch sử rồi bỏ qua bước tạo.
2. Nếu cần, chọn Điều chỉnh, tăng đúng 10.000 đ ở dòng điều chỉnh cộng/trừ, ghi lý do “QA kiểm PDF”, xem trước rồi xác nhận một lần.
3. Thuê 102 mở đúng hóa đơn, tải PDF mới và phóng to dòng Tổng tiền. So số cũ, số mới, ký hiệu tiền, phiên bản và lý do với màn hình.

**Đối chiếu** · Bản mới giữ lịch sử bản cũ. Hai số tiền trong PDF đọc được, không có ô vuông hay ký hiệu tiền đứng lẻ. Nếu vừa điều chỉnh, tổng tăng đúng 10.000 đ.

**Minh chứng** · Ảnh cắt dòng điều chỉnh trong PDF và lịch sử. Không sửa lần hai để hoàn nguyên.

### Kết quả G03

- Ngày thử · …
- Trạng thái · Chưa thử
- Phòng, phiên bản, tổng cũ và mới · …
- Dòng đọc được trong PDF và chênh lệch · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## G04 · Cuộn trang khi đang nhập tiền cọc

Chính · UC40 · UC40 · hồi quy biểu mẫu ngày 22/12

**Trước khi làm** · Máy tính có chuột hoặc bàn di chuột. Thử trên biểu mẫu, không ghi giao dịch.

1. Chủ vào Tiền cọc, bấm “Ghi nhận cọc”. Chọn hồ sơ QA 101, thử gửi khi thiếu số tiền để thấy cảnh báo. Nếu trình duyệt chặn ngay, ghi đúng thông báo đó.
2. Nhập 3400000 vào ô số tiền. Quan sát cảnh báo cũ. Đặt con trỏ trong ô, cuộn dọc trang lên và xuống.
3. Đọc lại số, bấm Hủy hoặc đóng biểu mẫu. Tải lại danh sách và so số giao dịch cọc.

**Đối chiếu** · Thông báo cũ mất khi sửa dữ liệu, ô số vẫn là 3.400.000 đ sau cuộn. Hủy xong không có giao dịch mới.

**Minh chứng** · Ảnh ô số trước và sau hoặc đoạn quay ngắn. Không bấm lưu khi đã nhập số.

### Kết quả G04

- Ngày thử · …
- Trạng thái · Chưa thử
- Số trước và sau cuộn · …
- Cảnh báo sau khi sửa và số giao dịch mới · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## G05 · Mở sổ thu chi bằng Excel

Cần Excel · UC43 · UC43-TC03

**Trước khi làm** · Chủ trọ có Microsoft Excel. Dùng ngày ghi thu G02 hoặc một ngày đã có giao dịch nếu G02 bị chặn.

1. Vào Sổ thu chi. Chọn tháng theo ngày thu thực tế, lọc danh mục có dòng thu. Ghi số dòng và tổng thu, chi, chênh lệch.
2. Chọn “Xuất Excel”, mở tệp mới bằng Microsoft Excel, xem cả hai trang tính và đối chiếu dòng đã chọn.
3. Dùng “In / lưu PDF” với cùng bộ lọc. So số giao dịch và ba tổng. Nếu thiếu Excel thì vẫn ghi kết quả bản in, đánh dấu Bị chặn ở phần mở Excel.

**Đối chiếu** · Tệp mở không cần sửa chữa. Hai trang tính đọc được. Phạm vi lọc, từng khoản và tổng thu trừ tổng chi khớp màn hình, Excel và bản in.

**Minh chứng** · Tên tệp và ảnh hai trang tính có số tổng. Che dữ liệu cá nhân.

### Kết quả G05

- Ngày thử · …
- Trạng thái · Chưa thử
- Kỳ, danh mục, mã giao dịch và số dòng · …
- Thu, chi, chênh lệch trên web và Excel · …
- Số trang tính và tổng trên bản in · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## G06 · In dọc đủ bảy cột báo cáo

Cần Excel · UC62 · UC62-TC03, UC62-TC06

**Trước khi làm** · Chủ vào Báo cáo, chọn khoảng có dữ liệu. Đây là báo cáo tổng hợp, khác sổ G05.

1. Chọn từ ngày đầu tới cuối tháng có dữ liệu. Ghi tên cơ sở, Chi phí và Dòng tiền ròng trong bảng Hiệu quả theo cơ sở.
2. Chọn “In / lưu PDF”, hướng dọc A4 với tỷ lệ mặc định, đếm cột và kiểm tra mép phải. Lặp lại bằng Letter.
3. Xuất Excel, mở bằng Microsoft Excel, so hai giá trị và tên cơ sở với web. Nếu chỉ thiếu Excel, vẫn lưu kết quả in và ghi rõ phần còn thiếu.

**Đối chiếu** · Cả A4 và Letter đều hiện đủ 7 cột, không mất Chi phí hay Dòng tiền ròng. Excel mở không báo sửa chữa, số liệu khớp cùng khoảng ngày.

**Minh chứng** · Ảnh xem trước hai khổ giấy và hàng Excel tương ứng. Không cần in giấy.

### Kết quả G06

- Ngày thử · …
- Trạng thái · Chưa thử
- Khoảng ngày, cơ sở và hai giá trị · …
- Số cột A4 và Letter, phần bị cắt nếu có · …
- Hai số trong Excel, thông báo khi mở · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Bàn giao

Trả lại mã hóa đơn, biên nhận, chênh lệch nợ, các tệp có lỗi và kết quả kiểm tra bản in. Tách giao dịch giả lập khỏi đối soát ngân hàng thật.

- Đạt … / Lỗi … / Bị chặn … / Chưa thử … / Tổng 6
- Dữ liệu đã thay đổi và việc còn lại · …
- Khi thử lại, thêm ngày, phiên bản, mã ca và kết quả mới bên dưới.
