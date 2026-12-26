# PA5 · Kiểm thử Trozy trên máy cá nhân

Mỗi người chạy web và API trên máy của mình. Dùng bản clone nhánh `main` đã cập nhật, Node.js 24 và npm. Không cần tải ZIP, tạo `.env` hoặc kết nối Cloudflare.

## Chạy lần đầu

1. Mở Terminal tại thư mục Trozy có `package.json`. Chạy lần lượt `npm ci` và `npm run build`. Đợi mỗi lệnh thành công.
2. Chạy đúng lệnh trong dòng của bạn bên dưới. Khi Terminal báo **PA5 LOCAL**, giữ cửa sổ đó mở.
3. Mở tệp HTML dưới đây **từ thư mục pa/PA5/Local trên máy** bằng Chrome hoặc Edge. Bấm **Mở web local** và kiểm tra đúng cổng của bạn. Trên GitHub chỉ xem được mã nguồn của phiếu HTML.
4. Mở tệp tài khoản trong thư mục gốc Trozy theo bảng. Mỗi nhóm ba dòng lần lượt ghi vai trò, email và mật khẩu. Dùng cửa sổ thường cho chủ, cửa sổ ẩn danh cho người thuê. Mở thêm hồ sơ trình duyệt riêng khi dùng vai thứ ba. Mọi vai của bạn phải cùng địa chỉ và cổng.

| Người thử | Lệnh chạy | Cổng | Tệp tài khoản được tạo trên máy | Phiếu và cách làm |
| --- | --- | ---: | --- | --- |
| Dũng | `npm run pa5:local -- dung` | 5211 | `data/pa5/dung/Tai-khoan.txt` | [4 ca](Phieu-dung.html) · [Đăng ký, OTP, Excel](Huong-dan-dung.md) |
| Huy | `npm run pa5:local -- huy` | 5212 | `data/pa5/huy/Tai-khoan.txt` | [4 ca](Phieu-huy.html) · [Tài sản, tài liệu, xe, lịch](Huong-dan-huy.md) |
| Lâm | `npm run pa5:local -- lam` | 5213 | `data/pa5/lam/Tai-khoan.txt` | [5 mục](Phieu-lam.html) · [Điện nước, hóa đơn](Huong-dan-lam.md) |
| Quang | `npm run pa5:local -- quang` | 5214 | `data/pa5/quang/Tai-khoan.txt` | [6 ca](Phieu-quang.html) · [Thanh toán, chứng từ](Huong-dan-quang.md) |
| Quốc | `npm run pa5:local -- quoc` | 5215 | `data/pa5/quoc/Tai-khoan.txt` | [5 ca](Phieu-quoc.html) · [Trả phòng, quyết toán](Huong-dan-quoc.md) |

## Trong lúc thử

- Đối chiếu cơ sở `[PA5 <tên> LOCAL] An Nhiên`. Dùng [tệp mẫu](Mau-thu/) và dữ liệu giả. Nếu thấy tên cơ sở khác, hãy kiểm tra lại lệnh và địa chỉ trước khi ghi.
- Lưu nháp sau mỗi ca, chọn **Mở nháp** để đọc lại tệp JSON. Ghi kết quả quan sát được và tải báo cáo Markdown từ phiếu. Gửi báo cáo và minh chứng đã che thông tin. Giữ riêng mật khẩu, liên kết xác thực, mã OTP, tệp dữ liệu và ảnh QR.
- Dũng xem thư thử và OTP mới trong Terminal. Luồng này không gửi thư thật. Lâm dùng ảnh để thử duyệt tay. Gemini tắt, L05 ghi **Bị chặn** cho phần đo độ chính xác. Ảnh VietQR có thể tải từ dịch vụ ngoài bằng thông tin mẫu. Không chuyển tiền.
- Nhấn Ctrl+C để dừng. Lần sau chạy lại đúng lệnh trong bảng để tiếp tục với tài khoản và SQLite cũ. Sau khi cập nhật mã, chạy lại `npm ci` và `npm run build` để giao diện khớp với API mới.
- Bộ này dùng `data/pa5/<tên>/`, độc lập với bộ ZIP cũ ở `data/pa5-local-<tên>/` và bản demo `npm run dev`. Nếu đang làm dở với ZIP, hãy tiếp tục theo hướng dẫn của ZIP trên cùng máy để giữ tiến độ. Dừng phiên đang chạy trước khi dùng bộ khác trùng cổng. Không dùng mật khẩu của bộ này cho bộ khác.
