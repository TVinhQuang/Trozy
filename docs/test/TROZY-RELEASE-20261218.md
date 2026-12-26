# Trozy · Kiểm thử bản phát hành ngày 18/12/2026

Đã xác minh [commit 1ca2c03 trên GitHub](https://github.com/TVinhQuang/Trozy/commit/1ca2c03fefd2055ac34031b0a181d44366343fc5) là HEAD của `main` sau khi đẩy. Bản phát hành kế thừa `fe951b1`, thay đổi 108 tệp ứng dụng, cấu hình và kiểm thử. Bản ghi này lưu riêng trong thư mục dự án.

## Nhận tiền phòng

1. Chủ trọ chọn đúng cơ sở, vào **Cài đặt → Thông tin nhận tiền**, chọn ngân hàng và nhập số tài khoản, tên chủ tài khoản. Có thể xem thử VietQR trước khi lưu. Mã ngân hàng được xác định từ [danh mục VietQR](https://api.vietqr.io/v2/banks).
2. Mã thanh toán sử dụng số còn nợ và kỳ trên hóa đơn. Ví dụ cho phòng 101 của nhà trọ An Nhiên, kỳ 10/2026 là `Dong tien thang 10 2026 Tro An Nhien P101 HD10101`. Tên dài được rút gọn để phù hợp [quy cách VietQR](https://www.vietqr.io/qr-dong). Khi chưa xác minh được số dư, ứng dụng tạm ẩn mã. Khi không tải được ảnh, người thuê vẫn có thể sao chép thông tin.
3. Người thuê báo chuyển tiền. Chủ trọ kiểm tra sao kê rồi xác nhận hoặc từ chối trong **Thanh toán**. Chủ trọ cũng có thể ghi thu trực tiếp từ hóa đơn. Mã tham chiếu ngân hàng là tùy chọn khi ghi nhận chuyển khoản.
4. Thử lại cùng yêu cầu trả về biên nhận đã lưu. Dùng lại một mã ngân hàng đã ghi nhận sẽ bị chặn. Giao dịch mới có dấu hiệu trùng phải qua bước đối chiếu và xác nhận riêng. Nếu thiếu mã ngân hàng, những lần nhập khác ngày hoặc sai số tiền có thể khó phân biệt. Chủ trọ vẫn cần đối chiếu thực tế.

## Kiểm thử và giao diện

| Bộ | Kết quả |
| --- | --- |
| Node | 319/319 qua |
| Vitest | 576/576 qua, độ phủ câu lệnh 80,59%, dòng 90,26%, nhánh 72,66% |
| Hệ thống | Độ phủ câu lệnh 81,67%, dòng 88,52%, nhánh 72,04%. Đo riêng từ các kịch bản hệ thống |
| HTTP và Chrome | 531/531 qua, trong đó 369 tình huống độc lập phủ UC01–73 |
| WebKit | 112/112 qua ở 6 nhóm kịch bản trình duyệt |
| Đối chiếu bộ lịch sử | 401/404 qua, ba ca cần kiểm chứng bên ngoài |
| Hiển thị | 134/134 lượt theo trang, vai trò và cơ sở. 87 cặp màu đạt ngưỡng |
| Kích thước màn hình | 43 màn hình × 5 kích thước × 2 trình duyệt. Cả 430 lượt đều không phát hiện tràn ngang, cuộn ngang bảng hoặc cắt chữ theo tiêu chí của bộ đo |
| Đóng gói | TypeScript, Vite production và Wrangler dry-run đạt |
| [GitHub Actions](https://github.com/TVinhQuang/Trozy/actions/runs/50299234470) | 4/4 bước trên GitHub hoàn thành thành công, gồm Node tests, Render pages, Production build và Cloudflare Worker dry-run |

Các bộ trên có tình huống giao nhau. Độ phủ câu lệnh được đối chiếu với ngưỡng 80%. Kiểm thử hệ thống chưa chạy các mô-đun Ollama, sao lưu và hàng đợi thư. Kích thước giả lập gồm 320 × 680, 390 × 844, 640 × 420, 768 × 1024 và 1440 × 900. Các ca lỗi đã thử gồm mất phản hồi sau ghi tiền, mở lại biểu mẫu hoàn tiền, hai phiên gửi đồng thời, đổi số tiền khi gửi lại, đổi mã phòng, QR lỗi, PDF lỗi máy chủ và thiếu quyền.

## Hiệu suất

Từ 17 giờ 52 phút 05 giây đến 19 giờ 52 phút 05 giây giờ Việt Nam, bài tải SQLite liên tục chạy 7.200,178 giây trên 100 phòng giả lập với 120 tháng lịch sử. Bổ sung 12.000 chỉ số, 12.000 hóa đơn và 12.000 khoản thanh toán. Năm phiên cùng một người thuê gọi API khởi tạo dữ liệu mỗi hai giây, thêm một lượt chủ trọ mỗi phút. Tổng 18.060 yêu cầu, 0 lỗi, không phát hiện trả nhầm dữ liệu theo điều kiện kiểm tra. Khoảng cách lớn nhất giữa hai đợt là 2.037 ms. Bộ nhớ RSS cao nhất khoảng 333 MiB.

| Vai trò | Yêu cầu | Trung vị | P95 | Cao nhất |
| --- | ---: | ---: | ---: | ---: |
| Người thuê | 17.940 | 192 ms | 327 ms | 1.162 ms |
| Chủ trọ | 120 | 547 ms | 885 ms | 1.190 ms |

Lượt đo liên tục dùng bản đã tối ưu các truy vấn lịch sử SQLite trước khi hoàn tất các thay đổi giao diện, kiểm tra mã tham chiếu và truy vấn cập nhật. Lượt bị ngắt trước đó không được cộng vào kết quả. Các phép đo riêng dùng dữ liệu giả trên máy phát triển, có thể chịu ảnh hưởng của tác vụ chạy song song.

- Hai lượt ngắn cùng kịch bản SQLite ghi nhận trung vị của người thuê từ 769 xuống 254 ms. Bảy lần so sánh trên bộ mô phỏng D1 cho trung vị đọc và dựng dữ liệu từ 328 xuống 5 ms, với kết quả trả về giống nhau. D1 có thêm chỉ mục trong `cloudflare/migrations/0005_tenant_history.sql`.
- Tải đột biến đạt 682/682 yêu cầu. Với 2.000 phòng và 100 phiên đồng thời, trung vị 293 ms, P95 298 ms, cao nhất 313 ms.
- Phần tạo mẫu và báo cáo Excel đơn giản gồm hai gói khoảng 31,71 kB sau gzip. Nhập Excel và xuất bảng phòng có định dạng vẫn dùng ExcelJS khoảng 248,91 kB. PDF ưu tiên máy chủ. Khi cần dựng dự phòng ở trình duyệt, pdfmake khoảng 576,56 kB và phông chữ khoảng 225,14 kB. Vite vẫn cảnh báo hai gói lớn khi chưa nén.

## Giới hạn

Chưa xác minh chuyển tiền thật (UC36-TC01), OCR với bộ ảnh độc lập (UC28-TC07) và thư kích hoạt qua hộp thư ngoài (UC01-TC06). Người dùng tự kiểm tra thiết bị thật và tài khoản nhận tiền. Kết quả WebKit giả lập không xác nhận Safari trên iPhone. Dữ liệu lâu năm là dữ liệu mô phỏng. Chưa đo trên cơ sở dữ liệu vận hành thật hay triển khai trực tiếp lên Cloudflare trong lượt này.
