# Huy · Tài sản, tài liệu, xe và lịch đặt

Tái hiện đúng bốn lỗi giao diện. Mỗi lần chỉ đổi một thông tin để xác định lỗi còn xuất hiện ở đâu.

Dùng chủ trọ của Huy tại An Nhiên. Có thể mở thêm thuê 101 và 102 ở hai hồ sơ trình duyệt. Tạo dữ liệu có chữ QA-HUY và giờ thử, không sửa tài sản đang dùng. H01–H04 độc lập.

Đọc README.md trong pa/PA5/Local. Sau khi cài và build, chạy npm run pa5:local -- huy từ thư mục Trozy. Đợi Terminal báo đúng tên bạn và http://127.0.0.1:5212 rồi mở địa chỉ đó. Mở data/pa5/huy/Tai-khoan.txt trong Trozy. Chọn [PA5 Huy LOCAL] An Nhiên. Mỗi vai một hồ sơ trình duyệt trên cùng máy. Nếu sai khu hoặc khác địa chỉ thì dừng. Ghi rõ LOCAL và phiên bản vào báo cáo.

## Cách ghi kết quả

Mỗi ca có một kết quả riêng. Chưa thử khi chưa thực hiện. Đạt khi quan sát đủ các điểm cần kiểm. Lỗi nếu hành vi sai, ghi số bước, thực tế và ảnh hưởng. Bị chặn nếu thiếu điều kiện, ghi lý do và phần đã làm. Tệp ảnh đặt theo mã ca và bước, ví dụ H01-b2.png. Nếu không thể chụp, ghi lý do. Không đưa mật khẩu, mã OTP, QR hay thông tin cá nhân vào báo cáo. Chỉ dùng dữ liệu QA của mình. Không chuyển tiền thật.

Nếu dùng AI, chỉ cung cấp phiếu và bằng chứng đã che dữ liệu riêng. Người thử tự đăng nhập. Chỉ ghi điều được quan sát, không suy ra kết quả từ mong đợi. Không tự gửi thư, gọi dịch vụ ngoài hoặc xác nhận thay người thử. Ghi tên người thực hiện thật và công cụ hỗ trợ.

Dùng bản HTML để điền và tải báo cáo. Nếu chỉ dùng văn bản, lưu một bản sao tên Bao-cao-huy-PA5.md rồi điền ngay phía dưới từng ca. Không cần điền hai bản. Giữ lần thử đầu khi thử lại. Mỗi ca chỉ đánh giá phần ghi ở đây.

- Người thực hiện · …
- Thiết bị và trình duyệt · …
- Địa chỉ web, phiên bản hoặc giờ chạy · …

## H01 · Đọc lịch sử thay đổi của một tài sản

Chính · UC49 · UC49-TC06

**Trước khi làm** · Chủ vào Tài sản & thiết bị. Chọn phòng 101, chuẩn bị tên riêng như “Ghế QA-HUY-1430”.

1. Thêm một ghế thử, chọn trạng thái tốt và ghi lại tên trạng thái hiển thị. Lưu rồi mở lại đúng tài sản vừa thêm.
2. Sửa tình trạng thành “Hư hỏng”, giữ nguyên phòng và tên. Lưu, tải lại rồi bấm “Lịch sử” của đúng ghế.
3. Đọc dòng thay đổi mới nhất. So hai giá trị cũ và mới với trạng thái đã chọn, kiểm tra đúng phòng. Để lại ghế có nhãn QA cho lần kiểm lại.

**Đối chiếu** · Lịch sử mô tả trạng thái trước và sau bằng tiếng Việt, chẳng hạn “Hoạt động tốt” sang “Hư hỏng”. Không hiện mã good hoặc broken thay cho nhãn.

**Minh chứng** · Ảnh dòng lịch sử và tên ghế. Ghi mã tài sản QA đã tạo.

### Kết quả H01

- Ngày thử · …
- Trạng thái · Chưa thử
- Tên tài sản, phòng và giờ sửa · …
- Nguyên văn trạng thái cũ và mới · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## H02 · Xóa cảnh báo cũ khi chọn tài liệu hợp lệ

Chính · UC58 · UC58-TC01 · hồi quy biểu mẫu

**Trước khi làm** · Chủ vào Tài liệu & nội quy. Có sẵn Mau-thu/Noi-quy-PA5.txt. Không gửi tài liệu cho người ngoài.

1. Chọn “Thêm tài liệu”. Nhập tên “Nội quy QA-HUY”, để trống nội dung và tệp, bấm lưu để hiện báo lỗi. Đóng cửa sổ.
2. Mở lại “Thêm tài liệu”. Kiểm tra cảnh báo có còn ngay khi vừa mở không. Điền tên rồi lặp lại việc bỏ trống để hiện lỗi.
3. Chọn tệp Noi-quy-PA5.txt. Quan sát cảnh báo ngay sau khi chọn, chưa bấm lưu lại. Đóng cửa sổ và kiểm tra danh sách.

**Đối chiếu** · Lần mở mới không có lỗi cũ. Sau khi chọn tệp hợp lệ, lỗi thiếu nội dung biến mất ngay. Không tạo tài liệu do đã đóng trước khi lưu dữ liệu hợp lệ.

**Minh chứng** · Ảnh trước và sau chọn tệp. Không cần tạo tài liệu thật.

### Kết quả H02

- Ngày thử · …
- Trạng thái · Chưa thử
- Cảnh báo lúc bỏ trống và khi mở lại · …
- Tên tệp và thông báo ngay sau chọn · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## H03 · Sửa biển số trên biểu mẫu xe

Chính · UC60 · UC60-TC02 · chỉ kiểm tra biểu mẫu

**Trước khi làm** · Chủ mở Phương tiện. Chọn đúng người thuê 101, không thay đổi xe đã đăng ký.

1. Bấm “Thêm mới”, chọn người thuê và loại Xe máy. Để trống biển số, thử lưu để nhận cảnh báo. Nếu bị chặn bởi trường khác, điền trường đó trước.
2. Nhập 59X-12345 hoặc một biển mẫu hợp lệ chưa dùng. Không bấm lưu lần hai. Kiểm tra cảnh báo cũ ngay khi nhập.
3. Hủy biểu mẫu, mở lại và kiểm tra dữ liệu, thông báo và danh sách xe.

**Đối chiếu** · Cảnh báo biển số cũ biến mất sau khi sửa. Mở lại không còn lỗi và không phát sinh xe hay tiền gửi xe.

**Minh chứng** · Ảnh cảnh báo trước và sau. Ghi rõ nếu chỉ thấy cảnh báo của trình duyệt.

### Kết quả H03

- Ngày thử · …
- Trạng thái · Chưa thử
- Loại xe và cảnh báo đầu · …
- Nội dung còn thấy sau sửa, số xe mới · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## H04 · Sửa giờ và thử tranh một chỗ đặt lịch

Chính · UC61 · UC61-TC02, UC61-TC06 · hồi quy giới hạn chỗ

**Trước khi làm** · Chọn Tiện ích chung có sức chứa 1, một ngày mai hoặc ngày sau, khoảng trống 30 phút trong giờ mở cửa. Thuê 101 và 102 ở hai hồ sơ trình duyệt tách biệt.

1. Ở 101 chọn “Đặt lịch”. Thử giờ sai, ví dụ bắt đầu 09:30 nhưng kết thúc 09:00. Ghi lỗi. Sửa sang khung trống hợp lệ, ví dụ 09:00–09:30. Kiểm tra lỗi cũ trước khi đặt.
2. Ở 102 mở cùng tiện ích, cùng ngày và giờ trống. Chuẩn bị cả hai cửa sổ trước khi gửi. Lần lượt bấm “Xác nhận đặt lịch” ở 101 rồi ngay ở 102, mỗi cửa sổ một lần.
3. Tải lại cả hai. Đếm đặt chỗ còn hiệu lực. Dùng vai đặt được để hủy đúng lịch thử. Ở vai kia, tải lại rồi kiểm tra khung giờ được mở lại. Không hủy lịch có từ trước.

**Đối chiếu** · Lỗi giờ cũ biến mất khi sửa. Chỉ một lượt được nhận, lượt còn lại bị chặn hoặc được gợi ý giờ khác. Khi hủy, khung trống trở lại. Nếu cả hai thành công, lưu hai mã trước khi hủy lịch QA.

**Minh chứng** · Ảnh hai kết quả và lịch sau hủy. Thiếu tiện ích một chỗ thì ghi Bị chặn.

### Kết quả H04

- Ngày thử · …
- Trạng thái · Chưa thử
- Tiện ích, ngày giờ, cảnh báo khi sửa · …
- Kết quả 101, 102 và số lịch hợp lệ · …
- Mã đã hủy, tình trạng chỗ sau hủy · …
- Tên tệp minh chứng hoặc lý do thiếu · …
- Nếu có lỗi hoặc bị chặn · Bước … / thực tế … / ảnh hưởng … / điều kiện thử lại …
- Ghi thêm, thay đổi đã lưu · …

## Bàn giao

Ghi rõ chữ trên màn hình, cảnh báo nào còn sau khi sửa, mã tài sản đã tạo và lịch thử nào đã hủy. Không bỏ qua lỗi nhỏ chỉ vì cuối cùng vẫn lưu được.

- Đạt … / Lỗi … / Bị chặn … / Chưa thử … / Tổng 4
- Dữ liệu đã thay đổi và việc còn lại · …
- Khi thử lại, thêm ngày, phiên bản, mã ca và kết quả mới bên dưới.
