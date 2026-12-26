# Lâm · Ảnh công tơ và giá trên hóa đơn

Đối chiếu ảnh gốc, số được xác minh và khoản tiền hiển thị cho người thuê. Kiểm tra nháp cũ khi giá thuê đổi.

Dùng chủ trọ và thuê 101 của Lâm. L01–L03 dùng An Nhiên, kỳ 12/2026. Kỳ 11/2026 dự kiến đã chốt điện 1.442 và nước 126. Mở ảnh mẫu trong Mau-thu trước khi gửi. Nếu kỳ 12 đã khóa, không mở khóa hay thay ảnh cũ. Nếu L01 bị chặn ở bước chọn ảnh mờ, ghi lại cảnh báo và tiếp tục L02 bằng ảnh rõ. L05 chỉ ghi giới hạn, không thử dịch vụ ngoài.

Đọc README.md trong pa/PA5/Local. Sau khi cài và build, chạy npm run pa5:local -- lam từ thư mục Trozy. Đợi Terminal báo đúng tên bạn và http://127.0.0.1:5213 rồi mở địa chỉ đó. Mở data/pa5/lam/Tai-khoan.txt trong Trozy. Chọn [PA5 Lâm LOCAL] An Nhiên. Mỗi vai một hồ sơ trình duyệt trên cùng máy. Nếu sai khu hoặc khác địa chỉ thì dừng. Ghi rõ LOCAL và phiên bản vào báo cáo.

## Cách ghi kết quả

Mỗi ca có một kết quả riêng. Chưa thử khi chưa thực hiện. Đạt khi quan sát đủ các điểm cần kiểm. Lỗi nếu hành vi sai, ghi số bước, thực tế và ảnh hưởng. Bị chặn nếu thiếu điều kiện, ghi lý do và phần đã làm. Tệp ảnh đặt theo mã ca và bước, ví dụ L01-b2.png. Nếu không thể chụp, ghi lý do. Không đưa mật khẩu, mã OTP, QR hay thông tin cá nhân vào báo cáo. Chỉ dùng dữ liệu QA của mình. Không chuyển tiền thật.

Nếu dùng AI, chỉ cung cấp phiếu và bằng chứng đã che dữ liệu riêng. Người thử tự đăng nhập. Chỉ ghi điều được quan sát, không suy ra kết quả từ mong đợi. Không tự gửi thư, gọi dịch vụ ngoài hoặc xác nhận thay người thử. Ghi tên người thực hiện thật và công cụ hỗ trợ.

Dùng bản HTML để điền và tải báo cáo. Nếu chỉ dùng văn bản, lưu một bản sao tên Bao-cao-lam-PA5.md rồi điền ngay phía dưới từng ca. Không cần điền hai bản. Giữ lần thử đầu khi thử lại. Mỗi ca chỉ đánh giá phần ghi ở đây.

- Người thực hiện · …
- Thiết bị và trình duyệt · …
- Địa chỉ web, phiên bản hoặc giờ chạy · …

## L01 · Từ chối ảnh điện và xem lý do ở bên thuê

Chính · UC27 · UC27-TC08 · nhánh yêu cầu chụp lại

**Trước khi làm** · Kỳ 12 còn mở. Chủ và thuê 101 ở hai phiên. Dùng ảnh điện mẫu trong thư mục Mau-thu.

1. Thuê vào Điện & nước, chọn kỳ 12/2026 và chụp điện. Chọn “Chọn ảnh có sẵn”, lấy Mau-thu/Dien-101-mo.png rồi gửi cho chủ.
2. Nếu máy chặn ảnh mờ ngay tại thiết bị, ghi nhận và dùng Dien-101.png để thử riêng bước yêu cầu chụp lại. Nếu cần chụp, mở mẫu trên máy thứ hai rồi chụp màn hình mẫu bằng camera.
3. Chủ chọn “Xem ảnh & xác minh”, mở ảnh gốc. Nhập “QA yêu cầu ảnh rõ hơn” rồi bấm “Yêu cầu chụp lại”. Thuê mở lại đúng phiếu và xem thông báo.

**Đối chiếu** · Người thuê đọc đúng lý do và có thể gửi lại. Không chốt số điện hay thay hóa đơn. Bị chặn ảnh mờ tại thiết bị chưa chứng minh chủ đã từ chối được.

**Minh chứng** · Ảnh chỉ rõ cùng mã phiếu ở hai vai, che dữ liệu ngoài phòng.

### Kết quả L01

- Ngày thử · …
- Trạng thái · Chưa thử
- Mã phiếu và ảnh thực sự đã gửi · …
- Lý do bên thuê, trạng thái chỉ số · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## L02 · Gửi lại ảnh rõ và xác minh hai đồng hồ

Chính · UC27, UC28 · UC27-TC08, UC28-TC06 · duyệt thủ công trên web

**Trước khi làm** · Kỳ 12 còn mở. Nếu L01 bị chặn trước khi gửi, thử gửi mới và ghi rõ chưa kiểm được nhánh gửi lại.

1. Thuê 101 gửi riêng Dien-101.png cho điện và Nuoc-101.png cho nước trong Mau-thu. Kiểm tra đúng loại trên từng ảnh. Người thuê chỉ gửi ảnh.
2. Chủ mở từng ảnh gốc, ghi số nhìn được và đề xuất đầu tiên nếu có. Trước khi xác minh, kiểm tra chưa có chỉ số tự chốt. Đối chiếu phần nguyên, đơn vị rồi xác minh từng loại bằng “Xác minh chỉ số này”.
3. Nếu đúng mốc đầu kỳ, kiểm tra điện 1522 và nước 132, chốt kỳ khi cần. Thuê tải lại Điện & nước, xem lượng dùng và đối chiếu đơn giá. Không lập hóa đơn nếu có sai lệch.

**Đối chiếu** · Chủ phải xác minh từng ảnh. Với mốc 1442 và 126, lượng dùng là 80 kWh và 6 m³. Giá 3.500 và 15.000 cho tiền điện 280.000 đ, nước 90.000 đ. Web duyệt tay có thể không có đề xuất OCR.

**Minh chứng** · Ảnh gốc và màn hình hai vai sau xác minh. Không dùng kết quả duyệt tay để chấm độ chính xác OCR.

### Kết quả L02

- Ngày thử · …
- Trạng thái · Chưa thử
- Số điện đầu, ảnh, đề xuất, số chốt · …
- Số nước đầu, ảnh, đề xuất, số chốt · …
- Sản lượng và tiền từng loại · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## L03 · Đổi giá thuê khi đã lưu nháp

Sau L02 · UC21, UC32, UC33 · UC21-TC01, UC32-TC06, UC33-TC01 · kiểm tra trước phát hành

**Trước khi làm** · L02 đã khớp, phòng 101 chưa có hóa đơn kỳ 12. Hợp đồng đang hiệu lực có giá 3.500.000 đ. Nếu đã có phụ lục khác, dừng để tránh chồng hiệu lực.

1. Chủ vào Hóa đơn, chọn “Lập hóa đơn”, phòng 101 kỳ 12/2026. Kiểm tra và lưu nháp ở giá cũ. Ghi mã nháp, tiền phòng và tổng A.
2. Vào Hợp đồng, chọn “Gia hạn / lập phụ lục”. Đặt ngày hiệu lực 01/12/2026, tiền thuê 3.600.000 đ, ngày kết thúc mới 31/07/2027 nếu hợp đồng cũ kết thúc 30/06/2027. Giữ các khoản khác. Xác nhận gia hạn trên khu QA.
3. Mở lại đúng mã nháp, chọn “Sửa / phát hành”. Kiểm tra yêu cầu đối chiếu, chọn “Dùng giá theo phụ lục”, xem trước, ghi tổng B. Chỉ lưu nháp rồi mở lại, không phát hành.

**Đối chiếu** · Không âm thầm dùng giá cũ khi có chênh lệch. Tiền thuê mới đúng 3.600.000 đ và B − A = 100.000 đ nếu các dòng khác giữ nguyên. Sau tải lại chỉ một nháp cùng mã.

**Minh chứng** · Ảnh đối chiếu giá và hai tổng. Ghi phụ lục, nháp đã tạo để nhóm không thử trùng.

### Kết quả L03

- Ngày thử · …
- Trạng thái · Chưa thử
- Mã nháp, phiên bản và tổng A · …
- Ngày hiệu lực, giá mới, tổng B và B − A · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## L04 · Xem nước khoán khi điện chưa có số

Chính · UC29 · UC29-TC02 · phần hiển thị kỳ cũ

**Trước khi làm** · Làm cuối phần web. Chọn 102 tại An Nhiên của Lâm, tháng 12/2026 còn mở và thiếu chỉ số điện. Cần kiểm một kỳ đã qua nếu giao diện cho phép. Chỉ thay biểu giá của khu QA.

1. Chủ vào Cài đặt, mở Điện nước & hóa đơn, chụp cấu hình cũ. Giữ điện Theo đồng hồ. Đặt nước Khoán cố định 49.000 đ từ 01/12/2026. Nếu kỳ bị khóa, không ép đổi. Có thể dùng kỳ chưa chốt khác và ghi rõ tháng thay thế.
2. Đăng nhập thuê 102, mở Điện & nước. Chọn đúng tháng áp dụng, chuyển sang tháng trước rồi quay lại. Ghi riêng tiền điện, nước và trạng thái sau tải lại.
3. Chủ kiểm tra lại kỳ trước mốc thay đổi. Khôi phục cách tính nước ban đầu từ kỳ kế tiếp còn mở nếu đã lưu, ghi ngày khôi phục. Không sửa số đã chốt.

**Đối chiếu** · Kỳ khoán vẫn thấy 49.000 đ nước, điện báo thiếu hoặc chờ chỉ số. Kỳ trước giữ cách tính cũ. Nếu mới xem được tháng hiện tại thì ghi rõ chưa kiểm chứng nhánh kỳ quá khứ.

**Minh chứng** · Ảnh hai tháng và cấu hình trước, sau. Nếu dữ liệu khác, bỏ qua thay đổi và ghi Bị chặn.

### Kết quả L04

- Ngày thử · …
- Trạng thái · Chưa thử
- Kỳ và chế độ trước khi đổi · …
- Điện còn thiếu, tiền nước, kỳ đã qua hay hiện tại · …
- Mốc khôi phục hoặc lý do chưa khôi phục · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## L05 · Ghi nhận giới hạn kiểm thử OCR qua API

Chưa nghiệm thu · UC28 · UC28-TC07 · chưa chạy phép đo trên 100 ảnh

**Trước khi làm** · Gói local tắt API đọc công tơ. Không tải ảnh lên dịch vụ ngoài. Không cần cài mô hình OCR.

1. Ghi Bị chặn cho phần đo độ chính xác vì gói này không gọi API. Không lấy kết quả nhập tay làm kết quả máy đọc.
2. L01–L04 vẫn thực hiện bằng ảnh mẫu và đối chiếu thủ công. Nếu ảnh mờ đã bị chặn ngay lúc gửi ở L01, ghi nhận đúng bước đó. Dùng ảnh rõ cho L02.
3. undefined

**Đối chiếu** · Không có kết luận về độ chính xác OCR từ gói này. Phải có bộ ảnh độc lập và môi trường cho phép gọi API mới đo được.

**Minh chứng** · Ghi lý do không đo. Không cần đính kèm ảnh riêng tư.

### Kết quả L05

- Ngày thử · …
- Trạng thái · Chưa thử
- Trạng thái API · …
- Phạm vi đã kiểm thủ công · …
- Điều kiện còn thiếu · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Bàn giao

Ghi rõ số đọc từ ảnh, số máy gợi ý nếu có và số chủ xác minh. Bàn giao mã nháp, giá trước và sau, cùng biểu giá vừa thay đổi. Giữ nguyên hóa đơn đã phát hành.

- Đạt … / Lỗi … / Bị chặn … / Chưa thử … / Tổng 5
- Dữ liệu đã thay đổi và việc còn lại · …
- Khi thử lại, thêm ngày, phiên bản, mã ca và kết quả mới bên dưới.
