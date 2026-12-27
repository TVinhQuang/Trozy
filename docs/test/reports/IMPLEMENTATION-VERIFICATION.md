# Kết quả kiểm tra bản ứng dụng Trozy

Kết quả kiểm thử hiện hành nằm trong [hồ sơ PA5](../../../pa/PA5/Testing/README.md).

## Kết quả B01 đến B04

[AI-LIVE-EXAMPLES.json](../AI-LIVE-EXAMPLES.json) ghi đầu vào/kết quả/độ trễ của các lần gọi model thật, `passed: true` và `businessRecordsUnchanged: true`. Các ví dụ gồm công nợ đúng số liệu, giải thích hóa đơn tenant, câu hỏi ngữ nghĩa về nội quy, máy lạnh chảy nước, nguy cơ ổ điện, soạn lịch cắt nước theo chi tiết cung cấp và B01 qua HTTP có lưu lịch sử riêng. Lượt từ chối truy cập phòng khác được xử lý cục bộ theo thiết kế.

Các phép tính tài chính vẫn thực hiện bằng code. Model không được phát minh nguồn/số tiền, thay đổi nghiệp vụ hoặc dùng số Unicode để tránh kiểm tra. Các kiểm thử còn bao gồm cảnh báo không bị tenant mới xóa, review hết hiệu lực khi chỉ số đổi, review kỳ cũ đúng quyền, hai ảnh điện/nước riêng và lịch sử theo tài khoản.

OCR chạy Tesseract thật trên vùng fixture công tơ tổng hợp: `012345` đọc thành `12345`, điểm nhận dạng văn bản khoảng **96**. Điểm này **không phải** xác suất đọc đúng công tơ. Ảnh nước người dùng đã cho thấy OCR văn bản rỗng vẫn có thể báo điểm 95; đã sửa về 0 và bỏ nhãn tin cậy gây hiểu nhầm trên kết quả chính.

Đã sửa kiểm tra định dạng quá chặt khi ảnh PNG/WebP mang tên hoặc MIME JPEG: nhận diện dữ liệu ảnh thật, giữ giới hạn/giải mã đầy đủ ở cả OCR và Vision. Kiểm thử có PNG khai báo JPEG vẫn đọc `12345`, WebP khai báo PNG, JPEG khai báo WebP; ảnh cũ phục vụ đúng Content-Type sau kiểm tra quyền, upload mới lưu đúng MIME. GIF/SVG/HTML/PDF giả ảnh và dữ liệu hỏng vẫn bị từ chối; không thay đổi dữ liệu chỉ số khi đọc.


Kiểm tra React trong bộ nhớ phát hiện và đã sửa lỗi xác nhận OCR có thể áp dụng nhiều lần; bước xác nhận hiện được tiêu thụ sau mỗi lần áp dụng. Cũng kiểm tra nội dung model được escape, nguồn chỉ mở trang cho phép và bản nháp chỉ tạo thông báo sau xác nhận rõ ràng. Chưa có bằng chứng kiểm tra hình thức bố cục trên màn hình thật.

## Những hành vi đã có kiểm thử tự động

- Tài khoản/session, lời mời tenant, token xác thực/đặt lại mật khẩu và thu hồi phiên; Origin và bảo vệ truy cập chưa đăng nhập.
- Cách ly chủ trọ và tenant cùng một chủ trọ; quyền file riêng và dữ liệu sau trả phòng; ngăn gán trường chủ sở hữu/người thuê/giá phí trái quyền.
- Hợp đồng, hóa đơn nháp/phát hành/điều chỉnh; kiểm tra dòng dịch vụ, phí xe, chỉ số, trùng kỳ và snapshot lịch sử.
- Thanh toán từng phần/dư, phân bổ tiền dư cùng tenant, hoàn số dư/hoàn phần đã phân bổ; bảo toàn số đã trả, số dư và dòng tiền, không nhận tiền hai lần khi chỉ phân bổ.
- Cọc và quyết toán; chống phát lại biên bản cũ làm trống phòng đã cho thuê lại; chi phí bảo trì đã ghi sổ không thay đổi ngầm.
- Luồng bảo trì hai bên, ticket và đọc thông báo; nhắc hạn chống trùng; đa phòng đúng cơ sở; tài sản đúng phòng; template/phiên bản tài liệu.
- Mã hóa số giấy tờ, mở lại database và khôi phục từ snapshot SQLite/khóa; import lỗi rollback cả lô.
- Ảnh đại diện/thư viện phòng và tùy chọn thông báo. SMTP được kiểm thử bằng transport thay thế, gồm cấu hình TLS và trạng thái thành công/thất bại; chưa gửi xác minh bằng tài khoản SMTP thật.
- Static handler phục vụ HTML/CSS/module/chunk đúng MIME/cache, HEAD, security headers, từ chối ghi tệp; không lộ backend/tệp ngoài thư mục build qua các đường dẫn traversal được thử. URL mã hóa sai trả lỗi client 400.

Test static dùng thư mục build-shaped tạm để `npm test` không phụ thuộc `npm run build`. Các fixture được xóa sau khi kiểm tra đường dẫn tuyệt đối; không thao tác database demo đang sử dụng.

## Giới hạn xác minh giao diện

**Chưa xác nhận kiểm thử tương tác hoặc kiểm tra hình ảnh bằng trình duyệt.** Công cụ CUA không xác thực được URL Windows cục bộ trong phiên kiểm tra, nên không có ảnh chụp giao diện hay bằng chứng kiểm tra bố cục bằng mắt. Không dùng công cụ trình duyệt thay thế để vượt giới hạn này.

132 lượt render là kiểm tra HTML phía server; 19 kiểm tra React là tương tác DOM trong bộ nhớ. Chúng không xác nhận responsive, độ tương phản, focus/upload/download thực tế hay quy trình end-to-end trong trình duyệt. Các mục này cần được kiểm tra riêng trên desktop/mobile trước nghiệm thu UI.

Chưa có bằng chứng kiểm thử tải, hosting công khai, SMTP thật, ngân hàng đối soát tự động hoặc tập đánh giá đại diện cho độ chính xác model/OCR. B01–B04 có triển khai và bằng chứng giới hạn ở trên; B05 chưa triển khai.
