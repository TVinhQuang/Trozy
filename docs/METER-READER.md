# UC28 · Đọc công tơ bằng Gemini Vision

## Cách dùng

1. Người thuê chọn kỳ, chụp rõ mặt công tơ điện hoặc nước rồi gửi tối đa ba ảnh. Chỉ chụp mặt số và đơn vị. Tránh để người, giấy tờ hoặc thông tin riêng lọt vào ảnh.
2. Chủ trọ mở **Chỉ số điện nước → Ảnh công tơ cần xác minh**. Chủ trọ cũng có thể tự tạo bộ ảnh cho phòng và kỳ đã chọn.
3. Chọn ảnh gốc. Gemini đề xuất phần nguyên tích lũy theo kWh hoặc m³. Ví dụ, khi công tơ hiển thị 00766,4 kWh thì chỉ ghi 766 kWh. Nếu đầu kỳ là 700 kWh, lượng dùng là 66 kWh.
4. Bấm **Dùng chỉ số đề xuất** để điền số. Kiểm tra kỹ đơn vị, phần nguyên, vị trí dấu thập phân và số đã chốt kỳ trước. Nếu số sai, nhập lại bằng tay. Khi đổi ảnh hoặc sửa số, hãy đối chiếu lại.
5. Ghi chú, đánh dấu đã đối chiếu ảnh gốc và bấm **Xác minh chỉ số này**. Khi thiếu bằng chứng, yêu cầu chụp lại và ghi rõ lý do. Hệ thống chỉ chốt khi cả điện và nước đã được kiểm tra.

Đề xuất thấp hơn đầu kỳ cần được kiểm tra lại. Nếu phòng đã thay công tơ, ghi nhận việc thay công tơ trước khi tiếp tục. Khi nhập tay theo lượng dùng, cuối kỳ bằng đầu kỳ cộng lượng dùng. Mức tiêu thụ bằng 0 hợp lệ.

## Cấu hình và dữ liệu

- Khai báo `GEMINI_API_KEY` hoặc `GEMINI_API_KEYS` ở máy chủ trong `.env` hoặc secret của Worker. Giữ khóa ngoài trình duyệt và Git. Dùng `GEMINI_MODELS` để chọn danh sách mô hình nhận ảnh.
- `TROZY_METER_VISION_ENABLED=auto` dùng Gemini khi AI đang bật và có khóa. Đặt `off` để chỉ đối chiếu thủ công. Nếu chưa có biến mới, máy chủ vẫn đọc `TROZY_METER_VISION_FALLBACK` để giữ lựa chọn tắt trước đây.
- Chỉ gửi mặt công tơ đến Google Gemini. Trình duyệt hỗ trợ đọc ảnh kiểm tra độ sáng, độ nét và kích thước trước khi tải lên. Node kiểm tra lại điểm ảnh, xoay theo hướng chụp và bỏ siêu dữ liệu. Worker kiểm tra định dạng, giới hạn kích thước và loại thông tin phụ của JPEG, PNG và WebP khỏi bản gửi. Ảnh gốc vẫn là bằng chứng đối chiếu. Nếu không thể chuẩn bị bản gửi, chủ trọ có thể yêu cầu chụp lại hoặc nhập tay.
- Mỗi tiện ích tính theo đồng hồ phải có chỉ số đã xác minh hoặc nhập tay rõ ràng. Ảnh đang chờ cần được duyệt hoặc yêu cầu chụp lại. Nếu số không đổi, nhập lại số cuối kỳ bằng số đầu kỳ. Khi bản nháp thay đổi ở cửa sổ khác, mở lại và đối chiếu số mới trước khi chốt.
- Ảnh nguồn được giữ theo hạn của bộ ảnh. Đề xuất chờ xác nhận có hiệu lực tối đa 31 ngày và chỉ khi ảnh, kỳ, phiên bản, lượt thuê và chỉ số nền còn hợp lệ. Bản ghi đã xác minh giữ nguyên. Tác vụ của bộ đọc cũ không tự gửi lại ảnh.
- Khi ảnh chưa rõ, thiếu khóa, API hết hạn mức hoặc không có mạng tới Gemini, chủ trọ vẫn đối chiếu ảnh để nhập tay. Nút **Đọc lại bằng Gemini Vision** gửi lại ảnh đã chọn. Kết quả đọc không tự thay đổi chỉ số hoặc hóa đơn.
- Phần đọc hợp đồng giấy UC16 hoạt động riêng. Không cần thiết lập bộ đọc công tơ hoặc huấn luyện mô hình trên máy.

## API dành cho ứng dụng

| Đường dẫn dưới `/api` | Thao tác |
| --- | --- |
| `POST /meter/submissions` | Người thuê gửi ảnh, nhận biên nhận không kèm đề xuất |
| `POST /meter/owner-evidence` | Chủ trọ tạo bộ ảnh |
| `GET /meter/reader/status` | Chủ trọ xem khả năng sử dụng Gemini |
| `GET /meter/submissions/:id/automatic?fileId=...` | Xem kết quả theo ảnh, không gọi Gemini lần nữa |
| `POST /meter/submissions/:id/automatic/retry` | Đọc lại theo fileId và version |
| `POST /meter/submissions/:id/review` | Chủ trọ xác nhận hoặc yêu cầu chụp lại |

## Kiểm chứng ngày 26/12/2026

| Phạm vi | Kết quả |
| --- | --- |
| Gemini thật với hai ảnh giả lập từ [mẫu SVG](../tests/fixtures/meter-synthetic.svg) chuyển thành JPEG | Điện 012345 được đọc thành 12.345 kWh. Nước 000583 được đọc thành 583 m³. |
| [Kiểm thử HTTP](../tests/meter-auto-api.test.mjs) và [Worker giả lập](../tests/cloudflare.test.mjs) | Đã kiểm tra phân quyền, nhiều ảnh, đọc lại, mất kết nối và phản hồi đến sau khi duyệt tay. |
| [Trình duyệt Chromium](../tests/system/evidence.mjs) | 11/11 kịch bản đạt. Thử camera bằng khung hình giả lập và dùng phản hồi Gemini mô phỏng. |
| [Unit PA5](../pa/PA5/Unit/Ket-qua.md) | 1.221/1.221 đạt. Độ phủ nhánh JS/TS 80,15%, Python 88,89%. |

Hai ảnh giả lập kiểm tra kết nối và cách trả chỉ số. UC28-TC07 chưa có kết quả đo độ chính xác trên 100 ảnh có đáp án độc lập. Báo cáo bộ đọc cục bộ trước đây chỉ dùng để tra cứu lịch sử.
