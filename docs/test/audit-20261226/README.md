# Trozy · Kiểm thử độc lập ngày 26/12/2026

> [Xem kết quả kiểm lại sau sửa](RETEST.md). Báo cáo bên dưới mô tả phiên bản trước khi sửa.

**Đề nghị tạm hoãn nghiệm thu quyết toán và chốt điện nước.** Trong ca nghiêm trọng nhất, người thuê đồng ý khi màn hình ghi sẽ hoàn 3.420.000 đ. Hệ thống chấp nhận một phương án khác và cho chủ trọ ghi nhận đã hoàn 2.620.000 đ. Chênh lệch 800.000 đ xuất hiện trên cả Chrome và WebKit. Tất cả số tiền trong báo cáo đều là dữ liệu thử.

## Phạm vi và cách đọc kết quả

- Kiểm trên bản làm việc local dựa trên `66b9dae`, gồm thay đổi chưa commit sau khi chuyển UC28 sang API. Dùng bản build mới, Node 24.19.0, SQLite biệt lập, tài khoản mẫu chủ và thuê, phòng 101. Phần Worker dùng D1 và kho tệp giả lập. Không tác động dữ liệu nhóm, gửi thư, gọi Gemini thật hay chuyển tiền.
- **Góc người dùng** · Đăng nhập bằng giao diện trên Chrome 159.0.8154.113 và WebKit 26.5. Thao tác ở cửa sổ độc lập, để cửa sổ cũ mở, gửi ảnh, sửa khoản thu, hủy hóa đơn và thử lại sau mất kết nối. Dùng API chuẩn bị trạng thái ban đầu và kiểm tra sau khi bấm. Ở U2, phiên thứ hai sửa nháp qua API.
- **Góc tester** · Đối chiếu số liệu từng vai trò trước và sau, thay đổi thứ tự nghiệp vụ, gửi trùng, kiểm tra điều kiện chặn, mô phỏng dịch vụ hỏng, dừng tiến trình và khôi phục. Một ca đánh dấu `Fail` nghĩa là hành vi trái với điều kiện đang kiểm. Có điều kiện là đề xuất phòng ngừa của người kiểm thử. Báo cáo tách hai rủi ro cần chốt quy tắc khỏi sáu sai lệch chức năng.
- Căn cứ là [Vision PA2, NFR-01 đến NFR-10](../../../pa/PA2/Team11_Trozy_Vision_PA2_Version_2.0_Polished.docx), [đặc tả PA3](../../../pa/PA3/Use%20case%20model%2C%20specifications%20%28PA3%29.docx), [kế hoạch PA4](../../../pa/PA4/Trozy_PA4_Test_Plan.docx) và quy tắc đã thống nhất về truy thu sau khi đóng hợp đồng. Mức ưu tiên bên dưới là đề xuất kiểm thử.

## Sáu sai lệch chức năng

| Ưu tiên | Vấn đề | Bằng chứng | Căn cứ |
| --- | --- | --- | --- |
| Khẩn | D1. Xác nhận nhầm phương án hoàn cọc | U1, chênh 800.000 đ | UC41 bước 8, 10 và luồng thay đổi đề nghị |
| Cao | D2. Chốt số chủ trọ chưa nhìn thấy | U2, lệch 20 kWh | UC27 bước 6–7, NFR-05 |
| Cao | D3. Chưa duyệt nước vẫn có thể phát hành hóa đơn | U4, B07, B10, lệch 90.000 đ với số đối chứng | UC27–28, UC32–33, NFR-05 |
| Cao | D4. Đóng hợp đồng khi báo chuyển tiền vẫn chờ | U6, B02, B04 | UC37, UC39, UC52 luồng thay thế 1 |
| Vừa | D5. Hư hỏng trong biên bản chưa được xử lý vẫn đóng được | B03, 270.000 đ chưa phân bổ | UC51 bước 4, UC41, UC52 bước 8 |
| Vừa | D6. Ảnh đen 1×1 vẫn được gửi đến bộ đọc | IMG-Node-1x1, IMG-Worker-1x1 | UC28 bước kiểm tra chất lượng, NFR-05/08 |

### D1 · Số tiền được đồng ý khác số tiền trên màn hình

1. Chủ trọ gửi phương án cọc 3.500.000 đ, trừ 80.000 đ. Người thuê mở **Tiền cọc** trên hai phiên. Giữ nguyên phiên A.
2. Ở phiên B, người thuê gửi ý kiến. Chủ trọ sửa khấu trừ thành 880.000 đ và gửi lại.
3. Phiên A vẫn hiển thị 3.420.000 đ được hoàn. Bấm **Đồng ý**. Máy chủ trả 200, ghi nhận đã thống nhất mức 2.620.000 đ. Sau đó thao tác ghi hoàn theo mức mới cũng thành công trong dữ liệu thử.

| Trước khi bấm | Sau khi bấm |
| --- | --- |
| ![Phiên cũ hiển thị tiền hoàn 3.420.000 đ](evidence/u1-before.png) | ![Đã thống nhất hoàn 2.620.000 đ](evidence/u1-after.png) |

[Tenancy.tsx](../../../src/frontend/pages/Tenancy.tsx#L346) gửi mã hồ sơ và quyết định. [Máy chủ](../../../src/backend/domain.mjs#L1475) kiểm tra trạng thái chờ nhưng thiếu phiên bản phương án người thuê đã xem. Khi sửa, hồ sơ dùng lại mã cũ.

**Đạt khi kiểm lại** nếu yêu cầu từ phiên cũ bị từ chối, phương án mới vẫn chờ và chưa thể ghi hoàn. Hiển thị rõ tiền cũ, tiền mới và yêu cầu người thuê xem lại. Ràng buộc phiên bản cả lúc xác nhận, phản đối và hoàn cọc.

### D2 · Chốt nhầm bản nháp điện nước

Chủ trọ mở kỳ 11/2026 với số điện 1.362 → 1.442. Phiên khác sửa số cuối thành 1.462. Cửa sổ đầu vẫn ghi 1.442 khi bấm **Chốt kỳ**. Máy chủ trả 200, khóa 1.462 và báo sẵn sàng lập hóa đơn. Tiêu thụ đổi từ 80 sang 100 kWh. [Ảnh trước](evidence/u2-before.png) · [Ảnh sau](evidence/u2-after.png).

[Nút chốt](../../../src/frontend/pages/Core.tsx#L187) chỉ gửi mã bản ghi. [Thao tác chốt](../../../src/backend/domain.mjs#L1152) lấy dữ liệu mới nhất. Khóa kỳ trước khi kỳ sau đã chốt vẫn hoạt động ở B06. D2 xảy ra ngay trong một kỳ, trước lúc khóa.

**Đạt khi kiểm lại** nếu phiên cũ không chốt được, chủ trọ thấy giá trị thay đổi và phải duyệt lại. Phiên bản cần được kiểm tra cả khi xác nhận cảnh báo bất thường.

### D3 · Số tạm của nước bị coi là số đã xác minh

Người thuê gửi ảnh điện và nước kỳ 11/2026. Giả lập dịch vụ đọc ảnh trả lỗi 503. Chủ trọ nhập tay điện 1.442, đánh dấu đã đối chiếu và chốt kỳ khi ảnh nước còn chờ. [Màn hình báo đã chốt 0 m³](evidence/u4-after.png). B07 kiểm chứng tiếp bằng API, phát hành thành công rồi duyệt nước bị từ chối 409.

| Cùng dữ liệu phòng và đơn giá | Số nước | Tiền nước | Tổng hóa đơn |
| --- | --- | ---: | ---: |
| B07 chỉ duyệt điện | 120 → 120 | 0 đ | 4.010.000 đ |
| B10 nhập đủ hai chỉ số | 120 → 126 | 90.000 đ | 4.100.000 đ |

Số 126 là dữ liệu đối chứng đã chọn. Phép thử không đánh giá độ chính xác OCR từ nội dung ảnh. [Khi duyệt ảnh](../../../src/backend/meter-workflow.mjs#L165), hệ thống tạm lấy số đầu làm số cuối cho tiện ích còn thiếu. Bản ghi chỉ có `reviewedUtilities = ["electric"]`. [Luồng chốt](../../../src/backend/domain.mjs#L1152) chưa phân biệt số tạm với số do chủ trọ nhập.

**Đạt khi kiểm lại** nếu mỗi tiện ích tính theo đồng hồ được nhập hoặc xác minh rõ ràng trước khi chốt. Phải cho phép 0 m³ thật sau xác nhận, nhập tay khi API hỏng và bỏ qua tiện ích thu cố định. Thử cả thứ tự nước trước, điện sau.

### D4 · Báo chuyển tiền còn treo sau hủy hóa đơn

Người thuê báo đã chuyển 3.819.000 đ cho một hóa đơn chưa có khoản thu nào được xác nhận. Chủ trọ hủy hóa đơn kèm lý do. Màn hình [Thanh toán vẫn hiện nút xác nhận](evidence/u6-pending.png). Khi tất toán các hóa đơn còn hiệu lực, B02 cho hoàn cọc và đóng hợp đồng dù báo chuyển vẫn `pending`. Xác nhận khoản đó trả 400 do hóa đơn đã hủy. Tiền thực nhận vẫn chưa được chứng minh.

B04 là đối chứng. Giữ hóa đơn có hiệu lực thì cùng loại báo chuyển đang chờ chặn quyết toán với mã 409. [Thao tác hủy](../../../src/backend/domain.mjs#L1252) để lại báo chuyển, còn [kiểm tra trước quyết toán](../../../src/backend/domain.mjs#L743) chỉ tìm báo chuyển trong các hóa đơn chưa hủy.

**Đạt khi kiểm lại** nếu phải đối soát trước khi hủy hoặc có hướng xử lý khoản tiền được ghi rõ trong lịch sử. Báo chưa xử lý phải chặn đóng hợp đồng. Không tự đánh dấu đã nhận hoặc tự bác bỏ giao dịch ngân hàng.

### D5 · Hư hỏng đã xác nhận có thể biến mất khỏi quyết toán

Qua API, ghi cửa sổ vỡ 270.000 đ có ảnh và lý do. Hai bên xác nhận bàn giao. Gửi đề nghị với danh sách khấu trừ rỗng. Người thuê đồng ý, chủ trọ hoàn đủ 3.500.000 đ và đóng hợp đồng thành công. Biên bản vẫn còn khoản hư hỏng. Giao diện có điền sẵn hư hỏng, ca này kiểm tra ràng buộc phía máy chủ khi danh sách thay đổi.

[Phân bổ cọc](../../../src/backend/domain.mjs#L763) kiểm tra khoản được gửi lên. [Điều kiện đóng](../../../src/backend/domain.mjs#L1444) chưa bảo đảm mọi khoản từ biên bản đều có kết quả xử lý. UC51 đưa hư hỏng mới qua UC41 và UC52 yêu cầu kiểm tra liên kết khi đóng.

**Đạt khi kiểm lại** nếu từng khoản được liên kết đúng một lần, hoặc có quyết định miễn thu kèm lý do nếu nhóm cho phép. Giữ quyền điều chỉnh khoản bồi thường khi hai bên thỏa thuận. Không tự khấu trừ 270.000 đ.

### D6 · Chưa loại ảnh rõ ràng không thể đọc trước khi gọi API

Dùng JPEG đen 1×1, 267 byte. Cả Node và Worker đều chuyển đến bước gọi bộ đọc giả lập. Khi bộ đọc lỗi hoặc trả kết quả không chắc chắn, không có chỉ số tự sinh. [Node](../../../src/backend/meter-reader-service.mjs#L53) kiểm tra định dạng và giới hạn kích thước. [Chỉ dẫn cho Gemini](../../../src/ai/gemini.mjs#L263) có yêu cầu đánh giá mờ, chói. UC28 quy định kiểm tra chất lượng trước khi nhận dạng.

**Đạt khi kiểm lại** nếu ảnh hiển nhiên vô dụng bị chặn trước lời gọi, người dùng thấy cách chụp lại hoặc nhập tay. Đây là kiểm tra đầu vào. Nó không cho biết tỷ lệ đọc đúng ảnh thực tế.

## Hai rủi ro cần chốt cách xử lý

**R1 · Sửa khoản thu sau đóng làm tái phát sinh công nợ.** U3, B01-final và B01-older. Sau khi hoàn cọc, đóng hợp đồng, vào **Sổ thu chi → Mở khoản thu gốc**. [Giảm biên nhận 50.000 đ](evidence/u3-edit.png) và ghi lý do. Chủ trọ và người thuê cùng thấy nợ 50.000 đ trên hóa đơn cũ. Hợp đồng vẫn đã đóng, phòng trống, cọc đã hoàn, số phiếu truy thu bằng 0. Tái hiện được cả với hóa đơn cuối và hóa đơn trước đó.

UC42 luồng thay thế 3 cho phép [sửa khoản thực nhận](../../../src/backend/domain.mjs#L1282) và cập nhật số dư, kể cả khi cần sửa sổ sai. Thử nghiệm không tạo hóa đơn thường sau khi đóng. Quy định trước đó về truy thu chưa nêu rõ quyền sửa làm tăng nợ sau đóng. Đề xuất giữ lịch sử sửa sổ, buộc đối soát riêng nếu phát sinh nghĩa vụ mới, thông báo người thuê và tránh tính hai lần trên hóa đơn gốc và phiếu truy thu.

**R2 · Worker gửi nguyên thông tin phụ của tệp ảnh.** IMG-Node-EXIF và IMG-Worker-EXIF. Dùng ảnh JPEG 21.526 byte gắn nhãn EXIF `Artist` giả. [Node](../../../src/backend/meter-reader-service.mjs#L55) loại nhãn trước khi gọi bộ đọc. [Worker](../../../src/cloudflare/meter-vision.mjs#L49) tạo yêu cầu có ảnh giống hoàn toàn từng byte, gồm nhãn. Đây là rủi ro về tối thiểu hóa dữ liệu theo NFR-02. Không có dữ liệu cá nhân thật hoặc yêu cầu nào đi ra ngoài trong ca này. Chưa kết luận xảy ra lộ dữ liệu trên cloud. Nên chuẩn hóa hướng ảnh rồi bỏ siêu dữ liệu ở cả hai đường, đồng thời thông báo rõ cho người gửi về việc xử lý bằng API ngoài.

## Hiệu năng

### Tải đồng thời

Đo `GET /api/bootstrap` với danh sách hóa đơn dạng tóm tắt, gồm đọc hết phản hồi và phân tích JSON. Windows, Intel Core i7-13620H, máy chủ và bộ phát tải cùng máy. Từng đợt dùng lại một phiên của vai trò tương ứng. 50 yêu cầu đồng thời không tương đương 50 người dùng thực hiện toàn bộ quy trình. P95 là mốc mà 95% lượt đo hoàn tất trong thời gian đó.

| Dữ liệu của chủ trọ | 1 yêu cầu | 10 đồng thời | 25 đồng thời | 50 đồng thời | Dung lượng phản hồi |
| --- | ---: | ---: | ---: | ---: | ---: |
| 109 phòng, 2.413 hóa đơn | 36,2 ms | 164,2 ms | 477,5 ms | 832 ms | 2,17 MB |
| 309 phòng, 7.213 hóa đơn | 65 ms | 429,5 ms | 1.134,5 ms | 2.113,3 ms | 6,49 MB |

- [Đo tăng tải](evidence/stress.json) có 860 mẫu. Mỗi mức một yêu cầu dùng 30 mẫu, mỗi mức còn lại 100 mẫu. Người thuê ở mức 25 đồng thời chỉ nhận 1 phòng, 4 hóa đơn và khoảng 13,4 kB. P95 tương ứng 102,1 và 106,7 ms.
- [Đo cơ sở riêng](evidence/perf.json) có 320 mẫu, dùng cùng kịch bản cũ. Với 109 phòng và 10 yêu cầu đồng thời, P95 chủ trọ 156,6 ms, người thuê 36,8 ms, mỗi vai 50 mẫu. Hai lượt đo khác cỡ mẫu, chưa đủ kết luận tốc độ thay đổi đáng kể.
- Tổng 1.180 mẫu API, không ghi nhận lỗi. Đây là tải đọc ngắn, dữ liệu lịch sử 24 kỳ tạo từ mẫu. Chưa kiểm chứng ghi đồng thời dài hạn ở nhiều cơ sở độc lập.

### Thời gian người dùng chờ trang tổng quan

| Mạng và phạm vi | Chủ trọ | Người thuê |
| --- | ---: | ---: |
| Local, 109 phòng, trung vị 5 lượt mỗi vai | 0,543 s | 0,458 s |
| Giả lập 10 Mbps, 109 phòng, trung vị 3 lượt mỗi vai | 2,872 s | 0,869 s |
| Giả lập 10 Mbps, 309 phòng, trung vị 3 lượt mỗi vai | **6,760 s** | 0,873 s |

Mốc đo từ bắt đầu điều hướng tới tiêu đề trang chính xuất hiện qua hai khung hình. Phiên đã đăng nhập. Local gồm 20 lượt trên dữ liệu mẫu và dữ liệu mở rộng, chủ trọ 1.366 px, người thuê 390 px. [Giả lập mạng](evidence/network.json) gồm 12 lượt, cả hai vai 390 px, tải xuống 10 Mbps, tải lên 2 Mbps, trễ 80 ms, tắt bộ nhớ đệm và service worker. Chỉ đo thời điểm thấy trang, chưa đo mọi thao tác sau khi hiện.

Ở 309 phòng, riêng yêu cầu dữ liệu mất trung vị 5,74 giây trong 6,76 giây. Nên ưu tiên tải số liệu tổng quan trước, lấy lịch sử theo kỳ, phân trang và đo lại đúng bộ dữ liệu. PA2 chưa ấn định giới hạn P95. Thời gian chờ này là rủi ro sử dụng thực tế, chưa có cơ sở kết luận vi phạm SLA.

## Đánh giá 10 yêu cầu phi chức năng

| Yêu cầu | Đánh giá đợt này | Căn cứ và phần còn thiếu |
| --- | --- | --- |
| NFR-01 · Phân quyền | Đạt trong mẫu | Worker giả lập từ chối người thuê xem đề xuất tự động với 403, chủ khác với 404. Người thuê gửi ảnh không có ô nhập chỉ số. Các ca Node kiểm tra phạm vi tài khoản. Chưa bao quát mọi bản ghi và đường dẫn. |
| NFR-02 · Dữ liệu cá nhân | Còn rủi ro | Hồi quy kiểm tra mã hóa, che số định danh và hết hạn ảnh. R2 cho thấy hai môi trường xử lý EXIF khác nhau. Chưa kiểm kê toàn bộ vòng đời, sự đồng ý và xóa dữ liệu thực tế. |
| NFR-03 · Tương thích | Đạt trên môi trường giả lập đã thử | Chrome và WebKit thao tác được ở cửa sổ nhỏ. Kiểm hóa đơn, gửi ảnh và hộp thoại ở 320/390 px. Chưa xác nhận trên điện thoại thật, camera thật hoặc Safari iOS. |
| NFR-04 · Dễ dùng, minh bạch | Chưa đạt | D1, D2 và D4 hiển thị quyết định không còn đúng trạng thái dữ liệu. 41 lượt mở trang mẫu không có tràn ngang toàn trang. CLS tổng quan đo được 0 ở 320, 390, 768 px cho cả hai vai trong ca PA5. |
| NFR-05 · Độ đúng và xác nhận | Chưa đạt | D2, D3 và D6. Chưa có kết quả đạt ít nhất 90% trên ít nhất 100 ảnh độc lập có nhãn cho API. Đổi nhà cung cấp không chứng minh độ chính xác. |
| NFR-06 · Lỗi và chống trùng | Đạt các ca đã thử | Mất kết nối trước và sau khi lưu báo chuyển đều báo lỗi, thử lại chỉ còn một báo chờ. Không tự cộng tiền. Chặn hóa đơn thường và truy thu trùng. Cần xử lý riêng báo còn treo ở D4. |
| NFR-07 · Toàn vẹn và lịch sử | Chưa đạt | D1, D4 và D5 làm quyết toán không phản ánh đủ phương án đã xem, báo chuyển và hư hỏng. Các ca ghi lặp không tạo hai bút toán thu. R1 cần thống nhất cách xử lý công nợ sau đóng. |
| NFR-08 · Dịch vụ ngoài | Đạt một phần | U4 giả lập 503 vẫn mở ảnh và xác minh thủ công được. Đường nhập tay còn vướng D3. Chưa đo sự cố dài hạn của dịch vụ thật. |
| NFR-09 · Hiệu năng, phục hồi | Phục hồi local đạt trong mẫu, hiệu năng có rủi ro | 1.180 lượt đọc thành công. Trang chủ trọ chờ tới 6,8 giây trên mạng giả lập. Chưa đo thời gian hoạt động liên tục, sự cố toàn máy hoặc phục hồi D1 thật. |
| NFR-10 · Tài liệu và truy vết | Đạt một phần | Có liên kết UC với ca và chứng cứ ở báo cáo này. PA4 ghi công cụ PaddleOCR và Tesseract của giai đoạn trước. Khi dùng để nghiệm thu bản mới cần phụ lục đối chiếu với [quy trình API hiện tại](../../METER-READER.md). Chưa rà lại toàn bộ hồ sơ PA5. |

### Các phép thử đối chứng

- **B05, B08, B09.** Hai báo chuyển và hai xác nhận cùng giao dịch tạo đúng một bút toán. Hai lần phát hành từ cùng bản xem trước chỉ có một hóa đơn. Hai yêu cầu truy thu trùng nội dung chỉ cho người thuê thấy một phiếu 50.000 đ.
- **U5-before và U5-after.** Ngắt yêu cầu trước khi lưu hoặc làm mất phản hồi sau khi lưu. Cả hai trình duyệt đều hiện lỗi. Thử lại để lại đúng một báo chuyển 125.000 đ, số thực thu vẫn là 2.000.000 đ.
- **[Khôi phục bản sao](evidence/perf.json).** Sao lưu trong 201 ms, mở lại và đăng nhập trong 243,3 ms. Dữ liệu so khớp, SQLite báo toàn vẹn, đọc lại được trường định danh mã hóa và tệp mẫu.
- **[Dừng tiến trình khi mất phản hồi](evidence/restart.json).** 10 lượt đọc bị gián đoạn. Sau khi mở lại và thử gửi 10 lần, chỉ một biên nhận và một bút toán 50.000 đ. Số đo của kịch bản là 150 ms sau khởi động lại, 175 ms từ lần ghi. Đây là một lần diễn tập local.

### Hồi quy và độ phủ

[Chi tiết kết quả](evidence/regression.json) · Kiểm tra kiểu và build thành công. Vitest 1.214/1.214 trong 56 tệp, Python 7/7, Node 262/262. Chín bộ hệ thống được chọn đạt 133/133. Mười kịch bản lịch sử cũng chạy xong với mã thoát 0. Không cộng các tầng kiểm thử thành số test case PA5.

JS/TS bao phủ 11.052/13.788 nhánh, tương đương **80,15%**. Python đạt **88,89%** nhánh. Riêng `Core.tsx` đạt 67,85%, `Tenancy.tsx` đạt 60,92%. Các số này chỉ phản ánh nhánh được chạy. Ví dụ, chỉ kiểm tra nút Đồng ý ở phương án hiện tại sẽ không phát hiện D1. Cần giữ một phiên cũ qua lần sửa rồi kiểm tra cả số tiền trong hồ sơ đã lưu.

## Hồ sơ tái hiện

| Góc kiểm tra | Mã chạy | Kết quả |
| --- | --- | --- |
| Nghiệp vụ và đối chứng | [business.mjs](business.mjs) · [khởi tạo cục bộ](local.mjs) | [11 ca, 6 đạt và 5 cảnh báo](evidence/business.json) |
| Người dùng | [users.mjs](users.mjs) | [Chrome](evidence/ui-chrome.json) · [WebKit](evidence/ui-webkit.json), mỗi bên 7 ca gồm 2 đạt và 5 cảnh báo |
| Chất lượng ảnh và tối thiểu hóa dữ liệu | [images.mjs](images.mjs) | [4 ca, 1 đạt và 3 cảnh báo](evidence/images.json) |
| Đọc dữ liệu, trang và hồi phục | [Đo cơ sở](../qa-20261226/perf.mjs) · [Mở rộng](stress.mjs) · [Mở lại sau gián đoạn](../qa-20261226/restart.mjs) | [Cơ sở](evidence/perf.json) · [Tăng tải](evidence/stress.json) · [Mạng](evidence/network.json) · [Phục hồi](evidence/restart.json) |

Các ca tái hiện cùng lỗi trên hai nền tảng được gộp theo nguyên nhân. Tập thử chủ đích tìm điểm yếu nên không dùng tỷ lệ lỗi của tập này để ước lượng xác suất người dùng gặp sự cố.

### Chạy lại trên Windows

Chạy từ thư mục gốc với Node 24, thư viện hiện có và trình duyệt Playwright đã cấu hình. Dùng một cửa sổ PowerShell riêng để giới hạn các biến tạm trong phiên. Nếu Playwright nằm ngoài `node_modules`, đặt `TROZY_QA_PLAYWRIGHT` thành URL tệp của bản đã cài. Có thể đặt `TROZY_QA_CHROME` trỏ đến Chrome cài sẵn. Thư mục thử mới nằm trong `tmp`. Không dùng dữ liệu sản xuất.

```powershell
$run = Join-Path (Get-Location) ('tmp/audit-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run | Out-Null
$env:TEMP = $env:TMP = $env:TMPDIR = $env:TROZY_SYSTEM_DIR = $run
$env:TROZY_QA_DIST = Join-Path $run 'dist'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.cache/playwright'
node node_modules/vite/bin/vite.js build --outDir $env:TROZY_QA_DIST
node docs/test/audit-20261226/business.mjs
node docs/test/audit-20261226/images.mjs
$env:TROZY_ENGINE = 'chrome'
node docs/test/audit-20261226/users.mjs
$env:TROZY_ENGINE = 'webkit'
node docs/test/audit-20261226/users.mjs
node docs/test/qa-20261226/perf.mjs
node docs/test/audit-20261226/stress.mjs
node docs/test/audit-20261226/stress.mjs --network
node docs/test/qa-20261226/restart.mjs
```

Chạy tuần tự để tách phép đo tải. Các bộ ca mới xuất JSON ra đầu ra chuẩn, mã 1 khi quan sát trái điều kiện kiểm thử, mã 2 khi bắt được lỗi thực thi bên trong ca. Khi phần mềm thay đổi cách phòng lỗi, kiểm tra lại bước bị chặn và trạng thái lưu thực tế. Không tính lỗi thiết lập hoặc hết thời gian chờ là lỗi sản phẩm.

Đợt này không nghiệm thu đối soát VietQR qua ngân hàng, email thật, bộ 100 ảnh, môi trường public hoặc thiết bị vật lý. Kết quả phản ánh đúng bản local khi thử. Không sửa ứng dụng hoặc thay đổi kết quả PA5 cũ.
