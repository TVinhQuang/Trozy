# Tích hợp AI trong Trozy

## B01 Trợ lý vận hành

Mở **Trợ lý Trozy**, chọn cơ sở rồi hỏi, ví dụ “Phòng nào còn nợ tiền?”, “Giải thích hóa đơn gần nhất của tôi”, “Hợp đồng nào sắp hết hạn?”, “Nội quy nhà trọ quy định những gì?” hoặc “Soạn thông báo nhắc thanh toán”. Trả lời có nguồn để mở phân hệ liên quan. Số tiền được tính từ sổ dữ liệu; không giao cho model tự quyết định tổng. Lịch sử hỏi đáp lưu riêng theo tài khoản; hội thoại gần đây được giới hạn theo cơ sở khi dùng làm ngữ cảnh.

Bản nháp thông báo **chưa được gửi**. Chủ trọ chọn cơ sở/phòng, sửa hoặc kiểm tra nội dung và nhấn **Xác nhận gửi thông báo**. Tenant không gửi thông báo thay chủ trọ. Trợ lý không tự nhận tiền, sửa hợp đồng hoặc khấu trừ cọc.

## B02 Cảnh báo điện nước

Mở **Tiêu thụ điện nước → Cảnh báo điện nước**. Lọc phòng/chọn kỳ hoặc để trống để xem kỳ mới nhất. Bộ phân tích dùng lịch sử đã xác nhận, mức tham chiếu trung vị được chuẩn hóa, ngưỡng cấu hình và mức thay đổi thực tế. Khi thiếu ít nhất ba kỳ trước, báo thiếu lịch sử thay vì kết luận bình thường/bất thường.

Cảnh báo hiển thị phòng/kỳ, mức dùng, tham chiếu, chênh lệch, giải thích và đề nghị kiểm tra. Chủ trọ chỉnh ngưỡng ở **Cài đặt → Nhắc lịch**. Người dùng ghi chú kiểm tra hoặc mở lại cảnh báo; không tự sửa chỉ số/hóa đơn. Thông báo trong ứng dụng được chống trùng; kết quả không tự kết luận rò rỉ hoặc hỏng thiết bị.

## B03 · Gemini Vision

Người thuê gửi ảnh. Gemini Vision đề xuất chỉ số. Chủ trọ đối chiếu ảnh gốc và xác nhận hoặc nhập tay. [Cách dùng và cấu hình](../METER-READER.md).

## B04 Phân loại sửa chữa

Nhập mô tả trong form phiếu rồi nhấn **Gợi ý loại sự cố & mức ưu tiên**. Xem engine thực tế, loại, ưu tiên, lý do, chú ý an toàn và bước kiểm tra đề xuất. Nhấn **Áp dụng gợi ý vào phiếu**, chỉnh lại nếu cần rồi tự gửi phiếu.

Dấu hiệu nguy hiểm như khói/cháy, điện giật, khí gas hoặc sập đổ được giữ ưu tiên cao; model không hạ mức rủi ro đã phát hiện. Quy tắc xử lý một số cách phủ định tiếng Việt nhưng không thay thế xác minh thực tế. Không tự gán chi phí/lịch sửa hoặc chuyển trạng thái đã xử lý/hoàn tất.
