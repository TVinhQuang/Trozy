# Trozy · Kết quả sửa lỗi sau đợt kiểm thử Sky ngày 20/12/2026

Ngày 22/12/2026, đã sửa 9 nhóm trên mã nguồn và dựng lại `dist` tại máy này. [Đối chiếu trước khi sửa](DOI-CHIEU-SKYDIVE-20261222.md) ghi rõ việc nào [Sky đã thử](SKYDIVE-TEST-PROGRESS-2026-12-20.md) và việc nào được phát hiện thêm. Chưa triển khai lên web công khai. Không sửa dữ liệu vận hành hoặc tệp thử gốc của Sky.

## Ba trường hợp liên quan đến tiền

| Luồng | Quy tắc sau sửa | Kết quả trên bản sao dữ liệu |
| --- | --- | --- |
| 1. UC50, UC32–33, UC52 · Nhận phòng và lập hóa đơn | Kiểm tra khi lập và khi mỗi bên xác nhận. Chặn nhận trùng cùng lượt thuê và mốc sai với kỳ đã chốt. Nếu dữ liệu cũ có hai lần nhận đã xác nhận, ưu tiên lần đầu được người thuê xác nhận trong lượt ở phòng đó. Xét công tơ cũ khi có thay đồng hồ trong kỳ. | Phòng 101 xem trước và phát hành được nháp 12/2026 đúng **3.988.000đ**. Không cần sửa biên bản hay mở khóa chỉ số. |
| 2. UC22, UC32–33, UC51–52 · Tháng trả phòng | Giao diện và máy chủ chặn xem trước, lưu nháp và phát hành mới sau tháng trả đã thống nhất. Vẫn cho lập đúng kỳ cuối và giữ quy trình xử lý khoản vượt cọc. | Trả ngày 30/04/2027 thì không thể lập thêm hóa đơn thông thường tháng 05/2027 dù hợp đồng gốc kéo dài đến tháng 6. Có kiểm tra đổi lịch sau khi đã tạo nháp. |
| 3. UC21, UC32–33 · Giá thuê trong nháp | So giá và ngày hiệu lực phụ lục với lúc lưu nháp. Nếu có chênh lệch, chủ trọ chọn **Dùng giá theo phụ lục** hoặc xác nhận giữ mức đã thỏa thuận. Khi thay đổi giữa tháng, cần nhập hoặc xác nhận tiền thuê kỳ lẻ. | Thử hai lần độc lập cho 01/2027. Áp giá 3.600.000đ cho tổng **4.080.000đ**. Chủ động giữ 3.500.000đ cho tổng **3.980.000đ**. Bản xem trước cũ không tự cho phép phát hành với giá sai. |

**Quyết toán phòng 101** được thử qua API trên SQLite trong bộ nhớ. Khi còn nợ, máy chủ vẫn từ chối quyết toán. Sau khi mô phỏng thu đủ hóa đơn 12/2026, 01 và 02/2027, người thuê chấp nhận khấu trừ 80.000đ từ cọc 3.500.000đ. Mô phỏng hoàn **3.420.000đ** xong thì đóng được hợp đồng, phòng trống và người thuê đã rời đi. Không chuyển tiền hoặc ghi thu thật.

## Sáu nhóm còn lại

| Phạm vi | Kết quả đã kiểm tra |
| --- | --- |
| 4. UC62 · In báo cáo | Bản in dọc A4 và Letter hiển thị đủ bảy cột, gồm **Chi phí** và **Dòng tiền ròng**. Xem bản PDF do Chrome tạo, kiểm tra thêm bố cục in trong bộ kiểm thử giao diện. |
| 5. UC43, UC62, UC66 · XLSX | Sửa khai báo kiểu nội dung cho trang tính và kiểu định dạng. Trình đọc Open XML mở được tệp tải từ Chrome cho báo cáo, mẫu phòng, mẫu người thuê và sổ thu chi hai trang tính. Cả 16 ô A1–H2 của báo cáo khớp CSV gốc. Số điện thoại mẫu giữ số 0 đầu. |
| 6. UC34 · PDF điều chỉnh hóa đơn | Dòng thay đổi trên HD-10-301 phiên bản 2 ghi “Tổng tiền từ 5.571.500 ₫ đến 5.671.500 ₫”. Đã xem ảnh kết xuất từ PDF, không còn ô vuông hoặc ký hiệu tiền đứng riêng dòng. |
| 7. Biểu mẫu cọc, xe, tiện ích, tài liệu | Xóa cảnh báo cũ khi người dùng sửa dữ liệu hoặc chọn tệp khác, mở lại biểu mẫu tài liệu sạch lỗi. Giữ xử lý cuộn ô số của Sky và áp dụng cho cả ô cọc. Chrome giữ nguyên 3.400.000đ khi cuộn dọc. |
| 8. UC49 · Tài sản | Lịch sử thay đổi tình trạng dùng nhãn tiếng Việt, gồm tình trạng tốt và hư hỏng. |
| 9. UC50–51 · Bàn giao | Danh sách và chi tiết cùng phân biệt **Bản nháp**, **Chờ người thuê xác nhận** và **Đã xác nhận hai bên**. |

## Kiểm chứng

| Bộ thử cục bộ | Kết quả |
| --- | --- |
| Node, gồm [mô phỏng Worker D1](../../tests/cloudflare.test.mjs) | 320/320 |
| Vitest, 45 tệp | 603/603 |
| HTTP và Chrome, 9 bộ | 532/532 |
| WebKit, 6 bộ giao diện | 113/113 |
| Thử bổ sung trên dữ liệu tách biệt, gồm bản sao của Sky và tệp tải thật | 8/8 |
| TypeScript và Vite | Đạt. Vite cảnh báo có gói mã sau khi rút gọn lớn hơn 500 kB. |

Các con số thuộc các bộ kiểm thử khác nhau. Không dùng tổng số ca để kết luận toàn bộ 73 UC đã được kiểm thử thủ công. Các ca tự động bổ sung chính nằm trong [bàn giao và hóa đơn](../../tests/unit/lease-billing-boundaries.spec.mjs), [biểu mẫu React](../../tests/unit/sky-workflows.spec.mjs), [PDF](../../tests/unit/billing.spec.mjs), [XLSX](../../tests/unit/export-weight.spec.mjs) và [in báo cáo](../../tests/system/interface.mjs). Hộp đối chiếu giá đã thử ở chiều rộng 320, 390 và 1.160 px.

**Khi dùng bản sửa**, cần tải lại trang và khởi động lại tiến trình Node nếu đang chạy mã cũ. Xuất lại các tệp PDF hoặc Excel đã tạo trước bản sửa. Ứng dụng không hồi tố hóa đơn đã phát hành, không tự thu nợ, không thay chỉ số đã chốt. Vẫn giữ quy trình người thuê gửi ảnh, chủ trọ kiểm tra. UC70 giữ cách tính theo chuỗi tháng hợp lệ do tháng 11 bị thiếu trong dữ liệu thử.

Chưa kiểm tra Microsoft Excel trên máy người dùng, hệ thống Cloudflare thật, thiết bị di động thật hay giao dịch ngân hàng. Kết quả trên web công khai phụ thuộc phiên bản được triển khai.
