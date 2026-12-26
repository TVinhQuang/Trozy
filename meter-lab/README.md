# Thử đọc công tơ với Gemini

Mở **[Mo-thu-cong-to.cmd](./Mo-thu-cong-to.cmd)** trên Windows. Ứng dụng chạy độc lập trong thư mục Trozy đã có Node.js 24 và các thư viện của dự án. Có thể chạy `node meter-lab/server.mjs` từ thư mục gốc rồi vào [trang thử trên máy](http://127.0.0.1:4317/). Không cần khởi động Trozy, Python, OCR hay cơ sở dữ liệu.

## Cách thử

1. Chọn **Mẫu điện**, **Mẫu nước**, kéo thả ảnh, dán ảnh bằng Ctrl + V hoặc chọn tệp từ máy. Nhận tối đa 10 ảnh JPG, PNG hoặc WebP tĩnh mỗi phiên, tối đa 12 MiB và 64 triệu điểm ảnh mỗi tệp.
2. Giữ **Tự nhận diện** cho bộ ảnh lẫn điện và nước. Khi chọn riêng **Điện** hoặc **Nước**, ứng dụng kiểm tra xem loại nhận diện có đúng với yêu cầu không. Lựa chọn này không gợi ý cho Gemini đoán loại.
3. Bấm **Đọc bằng Gemini** để đọc ảnh đang xem. Khi có nhiều ảnh, dùng **Đọc … ảnh chờ** để đọc tuần tự các ảnh chưa xử lý với cùng thiết lập. Bấm **Dừng đọc** để hủy yêu cầu hiện tại và dừng hàng chờ. Lượt đã gửi có thể vẫn tính phí.
4. Bấm ảnh để phóng to. Chỉ số lớn là phần nguyên, không làm tròn. Dòng bên dưới giữ cả số 0 đầu và phần lẻ nếu có. Ảnh không chắc chắn sẽ hiện lý do và cách xử lý. Nút đọc lại thay kết quả cũ của ảnh đó.
5. Nhập **Chỉ số đúng** bằng 1 đến 9 chữ số nguyên để so sánh. **Tải kết quả** xuất JSON gồm tên tệp, thiết lập, kết quả mới nhất từng ảnh, lý do, thời gian và số lượt đối chiếu khớp. Không kèm ảnh hoặc khóa. Hãy tải trước khi xóa ảnh, tải lại hoặc đóng trang.
6. Để dừng ứng dụng, mở **Cách dùng → Tắt máy chủ thử** hoặc nhấn Ctrl + C trong cửa sổ chạy máy chủ. Nếu cổng 4317 đang dùng cho dịch vụ khác, có thể đặt `METER_LAB_PORT` thành một cổng trống rồi mở lại.

## Dữ liệu và cách đánh giá

- Xem trước chỉ dùng ảnh trong trình duyệt. Khi bấm đọc, máy chủ tại máy tự xoay đúng chiều, bỏ siêu dữ liệu, giới hạn cạnh dài ở 2560 px và gửi JPEG cùng yêu cầu cố định tới Google. Không gửi tên tệp, số đối chiếu, thông tin phòng hay lịch sử. Đừng gửi ảnh có thông tin cá nhân. Nên dùng khóa phù hợp với [điều khoản Gemini](https://ai.google.dev/gemini-api/terms).
- Mỗi ảnh dùng tối đa một yêu cầu, một mô hình do bạn chọn và khóa đầu tiên. Không tự đổi mô hình, đổi khóa hoặc chạy OCR. Ứng dụng đọc cấu hình Gemini từ `.env` ở gốc Trozy. Có thể đặt khóa riêng trong `meter-lab/.env` với `GEMINI_API_KEY` và danh sách `GEMINI_MODELS` phân tách bằng dấu phẩy. Biến môi trường tiến trình được ưu tiên. Khởi động lại sau khi thay cấu hình. Trạng thái đã cấu hình chỉ cho biết có khóa và tên mô hình.
- Mẫu điện ghi `01386,7` kWh, lấy **1386**. Mẫu nước ghi `00128,056` m³, lấy **128**. Số đúng của hai mẫu được điền sẵn để đối chiếu tại trình duyệt.
- Đánh giá trên ảnh thật nên ghi riêng số ảnh đọc đúng, đọc sai, cần kiểm tra và lỗi dịch vụ. Đếm cả trường hợp không có đề xuất. Chỉ số khớp ở giao diện chỉ tính những ảnh có kết quả và đã nhập số đúng. Hai mẫu không đại diện cho độ chính xác ảnh thực tế.
- Máy chủ chỉ lắng nghe tại `127.0.0.1` và không lưu ảnh, không ghi vào dữ liệu Trozy, không thay đổi hóa đơn. Chỉ dùng trên máy cá nhân tin cậy.

## Kiểm tra ngoại tuyến

Từ thư mục gốc chạy `node --test meter-lab/test/*.test.mjs`. Kiểm tra trình duyệt tùy chọn bằng `node meter-lab/test/browser.mjs` hoặc thêm `--webkit` với Playwright có sẵn trong môi trường QA của Trozy. Các bài thử dùng phản hồi Gemini mô phỏng. Không cần dùng khóa thật.
