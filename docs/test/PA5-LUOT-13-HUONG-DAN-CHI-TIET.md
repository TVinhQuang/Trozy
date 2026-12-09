# PA5 cá nhân — Lượt 13: Dịch vụ & phụ phí

Tài liệu này dùng đúng giao diện hiện tại của Trozy. Lượt này dùng tài khoản chủ nhà trên máy tính. Tài khoản người thuê chỉ dùng ở bước đối chiếu cuối.

## A. Mở đúng màn hình

1. Mở web Trozy.
2. Đăng nhập bằng tài khoản chủ nhà cá nhân.
3. Chọn cơ sở `[PA5 Cá nhân v1] An Nhiên` ở bộ chọn cơ sở.
4. Mở menu điều hướng.
5. Chọn `Dịch vụ & phụ phí`.
6. Xác nhận tiêu đề trang là `Dịch vụ & phụ phí`.

Màn hình này có bảng dịch vụ và các nút `Thêm mới`, `Phạm vi áp dụng`, `Ngừng từ kỳ sau`. Lượt này không có mục tên là “Phân quyền”.

## B. Kiểm tra từng ô bắt buộc

Nhấn `Thêm mới`. Hộp thoại có tiêu đề `Thêm mới` và các ô sau:

| Thứ tự | Tên ô trên màn hình | Giá trị thử |
| --- | --- | --- |
| 1 | `Cơ sở` | `[PA5 Cá nhân v1] An Nhiên` |
| 2 | `Tên dịch vụ` | để trống ở ca lỗi đầu tiên |
| 3 | `Đơn giá (đ)` | `100000` |
| 4 | `Cách tính` | `Theo phòng / tháng` |
| 5 | `Áp dụng đơn giá từ ngày` | ngày hiện tại |
| 6 | `Đang áp dụng` | bật |

Thực hiện từng ca, mỗi ca mở lại hộp thoại nếu hộp thoại đã đóng:

1. Xóa nội dung `Tên dịch vụ`, nhấn `Lưu thông tin`.
2. Nhập `CANHAN-v1 Phí vệ sinh` vào `Tên dịch vụ`, xóa `Đơn giá (đ)`, nhấn `Lưu thông tin`.
3. Nhập `-1` vào `Đơn giá (đ)`, nhấn `Lưu thông tin`.
4. Khôi phục `Đơn giá (đ)` thành `100000`. Mở `Cách tính`. Nếu có lựa chọn trống, chọn rồi nhấn `Lưu thông tin`. Nếu giao diện bắt buộc chọn một cách tính, ghi nhận điều đó và chuyển sang ca kế tiếp.
5. Chọn lại `Theo phòng / tháng`, giữ `Đơn giá (đ)` là `100000`, xóa `Áp dụng đơn giá từ ngày` rồi nhấn `Lưu thông tin`.

Kết quả cần ghi cho từng ca:

- Hộp thoại vẫn mở khi lưu thất bại.
- Ghi trường được báo lỗi và nguyên văn thông báo. Trình duyệt có thể hiện thông báo ngay cạnh ô bắt buộc hoặc ứng dụng hiện lỗi trong hộp thoại.
- Không xuất hiện một dịch vụ thiếu dữ liệu trong bảng.

## C. Tạo dịch vụ hợp lệ

Nhấn `Thêm mới` và nhập đúng:

- `Cơ sở`: `[PA5 Cá nhân v1] An Nhiên`
- `Tên dịch vụ`: `CANHAN-v1 Phí vệ sinh`
- `Đơn giá (đ)`: `100000`
- `Cách tính`: `Theo phòng / tháng`
- `Áp dụng đơn giá từ ngày`: ngày hiện tại
- `Đang áp dụng`: bật

Nhấn `Lưu thông tin`.

Kết quả cần thấy:

- Thông báo `Đã thêm dữ liệu.`
- Bảng có đúng một dòng `CANHAN-v1 Phí vệ sinh`.
- Cột `Đơn giá` hiển thị `100.000 đ`.
- Cột `Đơn vị` hiển thị `Phòng / tháng`, tương ứng với lựa chọn `Theo phòng / tháng` trong biểu mẫu.
- Cột `Trạng thái` hiển thị `Đang áp dụng`.

Tải lại trang. Dòng dịch vụ vẫn phải còn và chỉ xuất hiện một lần.

## D. Chọn phòng và hợp đồng áp dụng

Ở đúng dòng `CANHAN-v1 Phí vệ sinh`, nhấn `Phạm vi áp dụng`.

Trong hộp thoại `Phạm vi dịch vụ · CANHAN-v1 Phí vệ sinh`:

1. Ở phần `Phòng được áp dụng`, đánh dấu checkbox `Phòng CANHAN-01`.
2. Không đánh dấu các phòng khác.
3. Ở phần `Hợp đồng được áp dụng`, đánh dấu checkbox có nội dung tương ứng với phòng CANHAN-01 và Nguyễn Minh Kiểm thử.
4. Nhấn `Lưu phạm vi`.

Kết quả cần thấy thông báo `Đã cập nhật phạm vi áp dụng.`.

Lưu ý thao tác này chỉ giới hạn dịch vụ theo phòng và hợp đồng. Khi để trống cả hai nhóm, giao diện ghi rõ dịch vụ áp dụng cho tất cả phòng/hợp đồng của cơ sở. Vì vậy phải chọn CANHAN-01 trong ca này.

## E. Kiểm tra lịch sử giá và ngày hiệu lực

Ở dòng dịch vụ, nhấn phần lịch sử giá trong cột `Lịch sử giá`.

Kết quả ban đầu cần có một mốc:

- `100.000 đ`
- Ngày hiệu lực là ngày đã nhập

Nhấn nút biểu tượng chỉnh sửa ở cuối dòng. Trong hộp thoại `Chỉnh sửa thông tin`:

- Giữ `Tên dịch vụ` là `CANHAN-v1 Phí vệ sinh`.
- Đổi `Đơn giá (đ)` thành `120000`.
- Đổi `Áp dụng đơn giá từ ngày` thành ngày đầu tháng kế tiếp.
- Giữ `Đang áp dụng` bật.
- Nhấn `Lưu thông tin`.

Mở lại `Lịch sử giá`. Cần thấy cả hai mốc `100.000 đ` và `120.000 đ` theo đúng ngày hiệu lực.

Ở lượt này chưa lập hóa đơn mới vì dữ liệu công tơ tháng 12 chưa được hoàn tất. Việc kiểm tra giá tương lai có được tính sớm vào hóa đơn sẽ thực hiện lại tại lượt hóa đơn sau khi hoàn tất lượt công tơ.

## F. Ngừng dịch vụ từ kỳ sau

Ở dòng dịch vụ đang có trạng thái `Đang áp dụng`, nhấn `Ngừng từ kỳ sau`.

Kết quả cần thấy:

- Có thông báo cho biết ngày bắt đầu ngừng.
- Dòng dịch vụ vẫn còn trong bảng lịch sử.
- Dịch vụ chưa bị xóa.

Tải lại trang và kiểm tra dòng dịch vụ vẫn còn. Ghi lại ngày được hệ thống thông báo.

## G. Đối chiếu trên điện thoại

1. Đăng xuất tài khoản chủ nhà trên máy tính nếu cần mở phiên riêng.
2. Đăng nhập tài khoản người thuê đã liên kết với CANHAN-01 trên điện thoại.
3. Mở menu và chọn `Dịch vụ & phụ phí`.
4. Kiểm tra dịch vụ hiển thị theo phạm vi CANHAN-01. Trên bản có cập nhật ngày 09/12, tháng 12 hiển thị đơn giá 100.000 đ và số lượng 1. Mở lịch sử để thấy mốc 120.000 đ từ tháng 01. Dòng hẹn ngừng giữ ngày ngừng sau khi tải lại.
5. Tải lại trang.

Ghi kết quả theo một trong các trạng thái sau:

- `Đạt`: dịch vụ hiển thị đúng và vẫn đúng sau tải lại.
- `Lỗi`: thấy dịch vụ của phòng khác, cơ sở khác hoặc trạng thái sai.
- `Chờ điều kiện`: màn hình người thuê chưa có dữ liệu dịch vụ vì dịch vụ đã ngừng trước kỳ đang xem hoặc hợp đồng chưa có dữ liệu phù hợp.

## H. Mẫu ghi kết quả lượt 13

- Ca A — kiểm tra `Tên dịch vụ` trống:
- Ca B — kiểm tra `Đơn giá (đ)` trống:
- Ca C — kiểm tra `Đơn giá (đ)` âm:
- Ca D — kiểm tra `Cách tính` trống:
- Ca E — kiểm tra ngày hiệu lực trống:
- Ca F — tạo dịch vụ hợp lệ:
- Ca G — giới hạn phạm vi CANHAN-01:
- Ca H — lịch sử giá:
- Ca I — ngừng từ kỳ sau:
- Ca J — đối chiếu tài khoản người thuê:
- Nhận xét của bạn:
- Lỗi cần sửa:
- Ảnh bằng chứng:
