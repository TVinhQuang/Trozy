# Dũng · Đăng ký, khôi phục và tệp nhập

Kiểm tra đăng ký, xác minh, đặt lại mật khẩu bằng thư cục bộ và mở hai mẫu nhập dữ liệu. Chưa đánh giá gửi thư thật.

D01–D03 dùng cùng một địa chỉ mới như dung.qa01@example.test. Đổi số mỗi lần thử lại. Mở riêng cửa sổ ẩn danh. Hộp thư thử nằm trong Terminal đang chạy Trozy, không gửi thư ra ngoài. D04 dùng chủ trọ có sẵn trên máy này.

Đọc README.md trong pa/PA5/Local. Sau khi cài và build, chạy npm run pa5:local -- dung từ thư mục Trozy. Đợi Terminal báo đúng tên bạn và http://127.0.0.1:5211 rồi mở địa chỉ đó. Mở data/pa5/dung/Tai-khoan.txt trong Trozy. Chọn [PA5 Dũng LOCAL] An Nhiên. Mỗi vai một hồ sơ trình duyệt trên cùng máy. Nếu sai khu hoặc khác địa chỉ thì dừng. Ghi rõ LOCAL và phiên bản vào báo cáo.

## Cách ghi kết quả

Mỗi ca có một kết quả riêng. Chưa thử khi chưa thực hiện. Đạt khi quan sát đủ các điểm cần kiểm. Lỗi nếu hành vi sai, ghi số bước, thực tế và ảnh hưởng. Bị chặn nếu thiếu điều kiện, ghi lý do và phần đã làm. Tệp ảnh đặt theo mã ca và bước, ví dụ D01-b2.png. Nếu không thể chụp, ghi lý do. Không đưa mật khẩu, mã OTP, QR hay thông tin cá nhân vào báo cáo. Chỉ dùng dữ liệu QA của mình. Không chuyển tiền thật.

Nếu dùng AI, chỉ cung cấp phiếu và bằng chứng đã che dữ liệu riêng. Người thử tự đăng nhập. Chỉ ghi điều được quan sát, không suy ra kết quả từ mong đợi. Không tự gửi thư, gọi dịch vụ ngoài hoặc xác nhận thay người thử. Ghi tên người thực hiện thật và công cụ hỗ trợ.

Dùng bản HTML để điền và tải báo cáo. Nếu chỉ dùng văn bản, lưu một bản sao tên Bao-cao-dung-PA5.md rồi điền ngay phía dưới từng ca. Không cần điền hai bản. Giữ lần thử đầu khi thử lại. Mỗi ca chỉ đánh giá phần ghi ở đây.

- Người thực hiện · …
- Thiết bị và trình duyệt · …
- Địa chỉ web, phiên bản hoặc giờ chạy · …

## D01 · Đăng ký chủ trọ và kiểm tra thư cục bộ

Local · UC01 · UC01-TC06 · chỉ kiểm tra tạo thư trên máy, chưa nghiệm thu thư thật

**Trước khi làm** · Mở Terminal chạy PA5 của Dũng. Chuẩn bị địa chỉ @example.test mới và mật khẩu riêng từ 8 ký tự.

1. Mở cửa sổ riêng chưa đăng nhập. Chọn “Tạo tài khoản chủ trọ”. Kiểm tra vai trò Chủ trọ.
2. Nhập email thử, tên Chủ QA Dũng, số điện thoại giả, mật khẩu, chọn đồng ý rồi bấm “Tạo tài khoản” một lần.
3. Xem thông báo trên web. Chờ thư thử xuất hiện trong Terminal. Kiểm tra liên kết bắt đầu bằng http://127.0.0.1:5211/?action=verify. Giữ liên kết cho D02. Thử đăng nhập trước xác minh một lần.

**Đối chiếu** · Ứng dụng báo lưu thư cục bộ. Không đăng nhập được trước khi xác minh. Liên kết trỏ về đúng máy và cổng. Không kết luận thư đã đến hộp thư thật.

**Minh chứng** · Ảnh thông báo trên web đã che email. Không chụp Terminal.

### Kết quả D01

- Ngày thử · …
- Trạng thái · Chưa thử
- Thông báo khi tạo và thử đăng nhập · …
- Giờ tạo thư và cổng đích, không dán liên kết · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## D02 · Mở lại liên kết đã dùng

Sau D01 · UC02 · UC02-TC01, UC02-TC05, UC02-TC07 · xác minh local

**Trước khi làm** · D01 đã tạo thư thử. Giữ liên kết riêng trên máy.

1. Sao chép liên kết xác thực trong Terminal, mở trong cửa sổ riêng rồi bấm xác thực trên trang Trozy.
2. Đăng nhập bằng tài khoản D01 để kiểm tra vai chủ trọ. Đăng xuất, đóng cửa sổ rồi mở lại liên kết ban đầu trong cửa sổ ẩn danh mới.
3. Thử xác thực lần nữa. Ghi thông báo và kiểm tra trang có tự mở phiên đăng nhập mới hay không.

**Đối chiếu** · Chỉ lần đầu xác thực thành công. Lần sau báo đã dùng hoặc đã xác thực và không cấp phiên mới. Ghi riêng kết quả quan sát.

**Minh chứng** · Hai ảnh sau khi đã ẩn liên kết và email. Giữ tài khoản để làm D03.

### Kết quả D02

- Ngày thử · …
- Trạng thái · Chưa thử
- Vai sau lần đầu · …
- Thông báo lần mở lại và có được vào thẳng không · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## D03 · Đặt lại mật khẩu bằng OTP cục bộ

Sau D02 · UC05 · UC05-TC02, UC05-TC06

**Trước khi làm** · D02 tạo được tài khoản thử. Không đổi mật khẩu 6 tài khoản có sẵn trên máy này.

1. Đăng xuất và chọn “Quên mật khẩu?”. Nhập email thử rồi bấm “Gửi mã OTP” một lần.
2. Xem OTP mới trong Terminal. Nhập vào trang “Kiểm tra mã OTP”, đặt mật khẩu mới khác mật khẩu cũ. Không chụp hoặc gửi mã cho ai.
3. Thử đăng nhập bằng mật khẩu cũ một lần rồi bằng mật khẩu mới. Nếu còn màn hình nhập mã ở cửa sổ khác, thử lại mã đã dùng. Ghi rõ nếu không thể thử lại nhánh này.

**Đối chiếu** · Mã hợp lệ cho phép đổi mật khẩu. Mật khẩu cũ bị từ chối, mật khẩu mới vào đúng tài khoản. Mã cũ không được cho đổi lần hai. Chỉ kết luận các bước đã quan sát.

**Minh chứng** · Ảnh thông báo đổi thành công hoặc lỗi, không ghi mã hay mật khẩu.

### Kết quả D03

- Ngày thử · …
- Trạng thái · Chưa thử
- Thời gian nhận mã và kết quả đổi · …
- Kết quả mật khẩu cũ, mới và nhánh dùng lại · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## D04 · Mở hai mẫu Excel và xem trước dữ liệu

Cần Excel · UC66 · UC66-TC01 · phần tải mẫu và xem trước, sửa ngày 22/12

**Trước khi làm** · Dùng chủ trọ của Dũng, cơ sở An Nhiên và Microsoft Excel. Có thể thử riêng khi D01–D03 bị chặn.

1. Vào Cài đặt, chọn Dữ liệu, tìm “Nhập từ Excel / CSV”. Chọn loại Phòng, bấm “Tải tệp mẫu”. Lặp lại với Người thuê.
2. Mở cả hai tệp mới tải bằng Microsoft Excel. Nếu được hỏi sửa chữa nội dung thì chụp lỗi trước khi đóng, không ghi đè bản gốc. Ghi tên cột đầu và số điện thoại mẫu nếu có.
3. Chọn lại đúng loại trên web, chọn từng tệp để xem trước. Đối chiếu mã phòng, số dòng, số 0 đầu nếu có. Dừng trước “Xác nhận nhập dữ liệu”.

**Đối chiếu** · Cả hai tệp mở bình thường, cột không lệch và dữ liệu khớp bản xem trước. Cảnh báo phòng đã tồn tại có thể đúng với khu đang dùng. Nếu thiếu Excel, ghi tên công cụ đã dùng và để phần Excel ở Bị chặn.

**Minh chứng** · Ảnh hai bảng đã mở và phần xem trước. Không nhập thật.

### Kết quả D04

- Ngày thử · …
- Trạng thái · Chưa thử
- Tệp phòng, cột và số dòng · …
- Tệp người thuê, số 0 đầu và cảnh báo khi mở · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Bàn giao

Ghi kết quả xác minh tại máy, dùng lại liên kết, OTP và hai tệp mẫu. Không chụp Terminal, liên kết, email hoặc mật khẩu.

- Đạt … / Lỗi … / Bị chặn … / Chưa thử … / Tổng 4
- Dữ liệu đã thay đổi và việc còn lại · …
- Khi thử lại, thêm ngày, phiên bản, mã ca và kết quả mới bên dưới.
