# Trozy · Kiểm thử độc lập ngày 26/12/2026

**Khuyến nghị tạm dừng nghiệm thu phần lập hóa đơn và trả phòng.** Người thuê có thể nhận hai khoản nợ cho cùng dịch vụ trong một kỳ. Chủ trọ cũng có thể phát hành hóa đơn khác với chỉ số đã chốt. Bộ hồi quy cũ vẫn đạt các ca tương ứng vì chưa thử đủ thứ tự thao tác này.

[Bảng đối chiếu 73 UC](qa-20261226/doi-chieu.md) · [Ảnh hai hóa đơn](qa-20261226/anh/A03-danh-sach.png) · [Kết quả 15 ca bổ sung và 4 lần đối chiếu giao diện](qa-20261226/probes.json) · [Cách chạy lại](qa-20261226/README.md)

| Ưu tiên đề xuất | Phát hiện | Hệ quả trên dữ liệu mẫu |
|---|---|---|
| P0 · chặn nghiệm thu | F01 · hóa đơn thường sau hóa đơn cuối | Hai khoản 3.819.000đ, cộng thành 7.638.000đ cho cùng phòng và kỳ |
| P0 · chặn nghiệm thu | F02 · số điện nước trên hóa đơn khác sổ đã chốt | Thiếu 35.000đ từ nháp cũ, thừa 350.000đ điện hoặc 45.000đ nước trong các ca riêng |
| P1 · sửa sớm | F03 · sửa tháng trước làm đứt chuỗi chỉ số | Hai kỳ vẫn hiển thị đã chốt nhưng kỳ sau bị chặn lúc lập hóa đơn |
| P1 · chốt quy tắc ngay | F04 · trả phòng tháng 12 với hóa đơn cuối tháng 11 | Không lập lại được hóa đơn cuối đúng tháng, vẫn đóng được lượt thuê |
| P1 · chốt quy tắc ngay | F05 · thêm nợ sau đóng lượt thuê | Chủ trọ đã hoàn cọc, người thuê vẫn nhận được khoản nợ mới 3.789.000đ |

Mức ưu tiên là đánh giá của người kiểm thử. F01 và F02 trái yêu cầu tính tiền. F03 là lỗi nhất quán có cơ chế chặn ở bước sau. Với F04 và F05, hệ thống thực sự cho phép thao tác, nhóm cần thống nhất ngoại lệ được phép. Không có giao dịch tiền thật ở bất kỳ ca nào.

## 1. Phạm vi và cách kiểm

- **Bản thử** là cây làm việc có thay đổi tại Git `66b9dae`, Windows, Node 24.19.0, SQLite, Python 3.12.10. Các phiên thử mới dùng dữ liệu mẫu tách riêng. Không triển khai, không sửa mã nghiệp vụ và không điền thay phiếu thành viên.
- **Góc nhìn người dùng** dùng Playwright điều khiển trình duyệt, nhập tài khoản mẫu, thao tác trên biểu mẫu, kiểm tra số tiền người thuê thực sự thấy. Nhóm ca mới dùng hai phiên Chrome tách biệt, chủ trọ 1.320 × 925 và người thuê 390 × 925. Thiết lập trước ca bằng API, thao tác xem trước, phát hành, tìm và đọc hóa đơn bằng giao diện. Đây là kiểm thử mô phỏng, chưa phỏng vấn người dùng.
- **Góc nhìn kiểm thử viên** đối chiếu [Vision PA2](../../pa/PA2/Team11_Trozy_Vision_PA2_Version_2.0_Polished.docx), [đặc tả PA3](../../pa/PA3/Use%20case%20model,%20specifications%20%28PA3%29.docx), [thay đổi PA3](../../pa/PA3/Changes.md) và [phạm vi hiện hành](../requirements/FEATURE-COVERAGE.md). Kiểm cả yêu cầu sai thứ tự, gửi lặp, chỉnh dữ liệu sau khi đã chốt, số dư giữa hai vai và điểm kiểm tra trong mã nguồn.
- Phân biệt [451 ca PA5 phát hành](pa0-pa5-20261213/cases.json) với 364 kịch bản độc lập. PA3 có 73 UC và 196 tiêu đề luồng thay thế. UC64 là nghiên cứu tùy chọn. Chưa chứng minh toàn bộ 196 nhánh riêng lẻ đều đúng.

### Người dùng thực hiện được gì?

| Vai | Đã quan sát trong các nhóm chạy đạt | Điểm còn vướng |
|---|---|---|
| Chủ trọ | Đăng nhập, quản lý cơ sở và phòng, tạo phòng có ảnh, đăng ký công tơ, đọc ảnh và xét đề nghị, lập nháp hàng loạt, gia hạn, thu thiếu hoặc dư, xuất Excel, hoàn cọc và trả phòng | Dễ phát hành trùng khi đảo thứ tự. Nháp cũ dùng số trước khi sửa. Khó biết vì sao kỳ đã chốt không lập được hóa đơn |
| Người thuê | Đăng ký và xác minh qua hộp thư thử, đọc hợp đồng, nộp ảnh điện nước, xem hóa đơn, báo đã chuyển, yêu cầu rà soát, gửi sự cố có ảnh và trao đổi trên phiếu | Hai hóa đơn trùng cùng hiện quá hạn. Bảng chi tiết vẫn có phép nhân đúng nhưng số lượng có thể sai so với chỉ số đã chốt |
| Cả hai | Đổi mật khẩu, lưu tùy chọn, tìm bản ghi, phục hồi sau mất kết nối, đối chiếu báo chuyển và biên nhận | Chưa xác minh giao thư thật, giao dịch ngân hàng thật và các thiết bị vật lý |

## 2. Các lỗi và cách tái hiện

Dùng một bộ dữ liệu mới cho từng ca. Phòng mẫu 101, hợp đồng 01, chỉ số điện cuối tháng 10 là 1.362, nước là 120. Trong các ca trả phòng, đặt khoán điện 40.000đ và nước 49.000đ từ 01/11, chấm dứt hợp đồng với ngày trả 31/12/2026, lập biên bản và để cả hai bên xác nhận. Xem [dấu vết yêu cầu theo vai và kết quả](qa-20261226/probes.json).

### F01 · Lập hóa đơn thường sau hóa đơn cuối tính lại toàn bộ tiền

**UC32 bước 3–5, UC33 bước 6, UC52 bước 3, NFR-06.** Ca A03 và UI-A03. Ca đối chứng A15.

1. Sau khi bàn giao, lập hóa đơn cuối tháng 12, nhập tiền thuê đã thỏa thuận 3.500.000đ. Phát hành 3.819.000đ.
2. Vào **Hóa đơn & thu tiền → Lập hóa đơn**, chọn lại phòng 101 và tháng 12. Bỏ chọn hóa đơn cuối. Xem trước và xác nhận.
3. Đăng nhập bằng người thuê, mở **Hóa đơn của tôi**.

**Thực tế.** Cả hai lần đều thành công. Hai mã riêng cùng còn nợ 3.819.000đ. Hóa đơn sau tính lại tiền phòng, điện, nước, Internet, vệ sinh và gửi xe. Chênh so với một lần tính hợp lệ là 3.819.000đ. Đảo thứ tự, phát hành thường trước và chọn tiền thuê còn lại bằng 0 khi quyết toán, hệ thống tính hóa đơn cuối bằng 0 đúng như kỳ vọng.

**Cần đạt.** Không tạo thêm khoản đã tính ở mọi thứ tự. Nếu còn phát sinh hợp lệ thì chỉ tính phần chênh có căn cứ. Thử lại cả nháp cũ và hai yêu cầu đồng thời.

[Ảnh chủ trọ](qa-20261226/anh/A03-chu.png) · [Hai khoản trên điện thoại](qa-20261226/anh/A03-danh-sach.png) · [Chi tiết](qa-20261226/anh/A03-thue.png). [domain.mjs](../../src/backend/domain.mjs#L993) chỉ đối trừ hóa đơn thường khi lập hóa đơn cuối. [Kiểm tra lúc phát hành](../../src/backend/domain.mjs#L1130) loại hóa đơn cuối khỏi phép so trùng. [Chỉ mục SQLite](../../src/backend/db.mjs#L45) cũng tách hai loại.

### F02 · Phát hành với chỉ số cũ hoặc số gõ khác chỉ số đã chốt

**UC27 bước 7 và luồng thay thế 3, UC29, UC32 bước 2, UC33 bước 3–6, NFR-05.** Chọn phương thức tính theo công tơ. Chốt tháng 11 với điện 1.362 → 1.442, nước 120 → 126. Đơn giá lần lượt 3.500đ/kWh và 15.000đ/m³.

| Ca | Thao tác | Kết quả |
|---|---|---|
| A01 và UI-A01 | Lưu nháp 4.100.000đ. Mở khóa chỉ số có lý do, sửa điện thành 1.452, chốt lại. Mở nháp cũ và phát hành | Hóa đơn vẫn tính 80 kWh, tổng 4.100.000đ. Đúng ra 90 kWh, tổng 4.135.000đ |
| A09 và UI-A09 | Giữ số chốt 1.442. Ở hóa đơn mới nhập điện mới là 1.542 rồi xem trước và xác nhận | Người thuê thấy 180 kWh và tổng 4.450.000đ. Thừa 100 kWh, tức 350.000đ |
| A14 · API | Giữ nước chốt 126, gửi 129 khi phát hành | Hệ thống chấp nhận, thừa 3 m³, tức 45.000đ |

**Cần đạt.** Khi lưu, xem trước và phát hành, đối chiếu phiên bản và số của kỳ đã chốt. Nếu nguồn đổi, yêu cầu tải lại và xem lại tổng. Khi nhập nhầm chỉ số, hướng chủ trọ về luồng sửa có lý do và chốt lại của UC27. Cho phép chỉnh tiền thuê thỏa thuận hoặc khoản điều chỉnh hợp lệ theo UC33. Giữ nguyên quy tắc người thuê chỉ gửi ảnh, chủ trọ kiểm chứng, OCR chỉ đề xuất.

[Nháp cũ của chủ](qa-20261226/anh/A01-chu.png) · [Chi tiết người thuê](qa-20261226/anh/A01-thue.png) · [Nhập khác số đã chốt](qa-20261226/anh/A09-chu.png) · [180 kWh trên điện thoại](qa-20261226/anh/A09-thue.png). [Máy chủ](../../src/backend/domain.mjs#L1009) kiểm cờ chốt rồi ưu tiên giá trị đầu vào. [Biểu mẫu](../../src/frontend/pages/Core.tsx#L383) cho phép sửa trực tiếp cả chỉ số.

### F03 · Hai tháng đều đã chốt nhưng chỉ số nối tiếp lệch nhau

**UC27, UC32, NFR-05 và NFR-07.** A02, A12. Chốt điện tháng 11 ở 1.442, tháng 12 từ 1.442 đến 1.492. Mở lại tháng 11, sửa thành 1.452 và chốt lại mà không có sự kiện thay công tơ.

Tháng 12 vẫn đã chốt với số đầu 1.442. Tháng 11 phát hành đúng 4.135.000đ. Đến tháng 12, hệ thống chặn với thông báo “Chỉ số cũ phải khớp chỉ số chốt kỳ trước.” **Chưa phát hành được khoản trùng 10 kWh.** Rủi ro thực tế là kẹt bước lập hóa đơn.

Cần chặn sớm lúc sửa tháng 11 hoặc yêu cầu kiểm tra lại tháng 12, chỉ rõ kỳ cần xử lý. Bảo toàn lịch sử, kiểm cả trường hợp thay công tơ. Xem [chốt lại](../../src/backend/domain.mjs#L1064) và [kiểm tra kỳ trước](../../src/backend/domain.mjs#L1012).

### F04 · Hóa đơn cuối không khớp tháng trả phòng

**UC22, UC41, UC52 bước 2–8.** A04, UI-A04 và A11. Trả phòng ngày 31/12 nhưng phát hành hóa đơn cuối tháng 11. Hệ thống nhận 3.819.000đ. Tạo lại cho tháng 12 gặp HTTP 409 vì lượt thuê đã có hóa đơn cuối. Trên dữ liệu mới của A11, trả hết nợ đã lập, đồng ý quyết toán cọc, hoàn cọc và đóng lượt thuê thành công với **0 hóa đơn tháng 12**.

Nhóm cần chốt ngày nào quyết định kỳ cuối, có cho chọn tháng trước và cách chứng minh tháng còn lại không phải thu. Khi chưa có ngoại lệ rõ, đề xuất yêu cầu khớp kỳ trả phòng hoặc xác nhận riêng phần bỏ qua trước khi hoàn cọc. Không suy ra chính xác số tiền thất thu từ ca này.

[Chủ trọ](qa-20261226/anh/A04-chu.png) · [Người thuê](qa-20261226/anh/A04-thue.png). [Điều kiện kỳ cuối](../../src/backend/domain.mjs#L972) chặn kỳ sau tháng trả, [kiểm tra công nợ](../../src/backend/domain.mjs#L730) tìm hóa đơn cuối đã phát hành và [đóng lượt thuê](../../src/backend/domain.mjs#L1356) sử dụng kết quả đó.

### F05 · Có thể phát sinh nợ sau hoàn cọc và đóng hợp đồng

**UC22, UC41, UC52 bước 6–9.** A05. Lập hóa đơn cuối đúng tháng 12, tất toán nợ trước và hóa đơn cuối, hai bên quyết toán, hoàn cọc và đóng. Lúc trạng thái hợp đồng là `ended`, lập mới hóa đơn tháng 11 chưa từng lập. API trả 200. Phiên người thuê nhận thêm nợ 3.789.000đ.

Đây là kỳ còn nằm trong thời gian thuê. PA3 yêu cầu hết số dư khi đóng nhưng chưa mô tả rõ quyền truy thu sau đóng. Đề xuất khóa lập mới hoặc có quy trình truy thu riêng với lý do, lịch sử, thông báo và xác nhận. Xem [chọn hợp đồng kể cả đã kết thúc](../../src/backend/domain.mjs#L972).

### Các tình huống đối chứng đạt

- A06 gửi hai lần phát hành cùng một nháp, chỉ một hóa đơn xuất hiện. A10 thay giá khoán 1đ sau xem trước, hệ thống buộc xem lại bằng HTTP 409.
- A07 đổi giá giữa kỳ, thiếu tiền thuê đã thỏa thuận bị chặn. Khi nhập 3.623.456đ thì tính đúng, kỳ sau dùng 3.800.000đ.
- A08 gửi lặp báo chuyển rồi ghi thu trực tiếp. A13 xác nhận lặp chính phiếu báo chuyển. Trước xác nhận số đã thu giữ ở 2.000.000đ, sau xác nhận tăng đúng một lần lên 2.125.000đ.
- A12 chặn kỳ sau lệch số và A15 không tính lại dịch vụ khi lập hóa đơn thường trước. Hai kiểm tra này giúp giới hạn phạm vi F03 và F01.

## 3. Mức kiểm chứng mã và UC

| Lớp kiểm thử | Kết quả | Cách diễn giải |
|---|---|---|
| TypeScript và Vite | Kiểm tra kiểu và build thành công | Cảnh báo gói lớn. ExcelJS 853,62 kB và pdfmake 1.341,43 kB sau rút gọn, trước gzip. Chưa quy toàn bộ dung lượng này vào lần tải đầu |
| Vitest | 603/603, 45 bộ | Bao gồm kiểm hàm, thành phần và bộ xử lý yêu cầu trong môi trường cô lập |
| Node | 313 đạt, 7 bỏ qua lúc tắt bộ đọc. Chạy lại cầu nối 8/8 với bộ đọc cục bộ | Đã khớp tên 7 ca bị bỏ qua, một ca trùng. Tổng 320 ca được quan sát đạt qua hai cấu hình |
| Python OCR | 90/90 | Kiểm logic xử lý và cấu hình. Chưa chứng minh độ chính xác nhận dạng trên ảnh mới |
| Kịch bản hệ thống | 364/364 cho 72 UC phát hành, thêm 5/5 kiểm UC64 đang tắt | Có cả luồng đúng và từ chối. Không tính 5 ca này là tính năng dự báo đã hoạt động |
| Chrome 159.0.8154.113 và WebKit 26.5 | 113/113 mỗi trình duyệt trong 6 nhóm chung. Chrome thêm 11/11 ca bằng chứng ảnh | Biểu mẫu 48, hành trình 22, không gian làm việc 17, quyết toán 15, điều hướng 5, phục hồi 6. WebKit chạy bằng Playwright |
| Trợ lý và HTTP | 39/39 truy vấn trợ lý. HTTP Node 98/98, bộ đọc 2/2, Cloudflare 29/29 | Có ca chồng lắp với các bộ khác. Cloudflare chạy cục bộ |
| Danh mục PA5 | 401 đạt + 3 vướng trong 404 mã được chạy lại. Còn 47/451 chưa chạy lại đúng mã | Các mã chưa chạy gồm toàn bộ TC gốc của UC33, UC37 và UC39. Có thử ba UC này bằng kịch bản khác. Xem [danh sách chi tiết](qa-20261226/doi-chieu.md) |
| Ca mới theo rủi ro | 15 API gồm 7 đạt và 8 trái kỳ vọng kiểm thử. 4/4 ca chọn lại trên UI tái hiện bất thường | Tám kết quả gồm cả ca cùng nguyên nhân và ca thăm dò chính sách. Không cộng bốn lần kiểm lại trên Chrome thành bốn lỗi mới |

**Giới hạn khả năng chạy lại.** Bộ lưu cũ dùng đường dẫn tạm cố định trùng thư mục có sẵn, cần chỉ định Python và Playwright cục bộ. Đã chạy bản sao riêng, giữ nguyên thư mục cũ và các phép kiểm. Lần đầu có 8 nhóm lỗi. Trong bản tạm, ba bộ dữ liệu trước bước tạo bàn giao đã được bỏ bản ghi nhận phòng trùng. Năm nhóm giao diện dùng đồng hồ chạy tiếp từ mốc thử 29/11 thay cho thời gian bị đóng băng. Sau điều chỉnh, 8 nhóm chạy đạt. Vì vậy kết quả danh mục gốc có điều kiện về môi trường và dữ liệu. Đề xuất sửa bộ chạy trước khi dùng làm cổng nghiệm thu tự động.

| Phạm vi đo riêng | Câu lệnh | Nhánh | Hàm | Dòng |
|---|---:|---:|---:|---:|
| Vitest | 81,07% | 73,31% | 75,82% | 90,39% |
| Hệ thống | 81,74% | 71,99% | 78,86% | 88,52% |
| Python OCR | 87,92% | 78,04% | 60/63 | — |

Trong lần đo hệ thống, 104/107 tệp được nạp. Ba tệp chưa nạp trong phép đo là `ollama.mjs`, `backup.mjs` và `outbox.mjs`. Bài khôi phục riêng bên dưới đã chạy lệnh backup, không cộng vào độ phủ. Nhánh hệ thống của AI đạt 56,39%, Cloudflare 66,07%, giao diện 67,86%, backend 81,48%. Ưu tiên bổ sung nhánh cho `Tenancy.tsx`, `domain.mjs`, `Core.tsx` và `meter-reader.mjs`. Độ phủ thực thi mã không xác nhận kết quả nghiệp vụ.

[Danh sách kiểm mã](qa-20261226/unit.json) · [Các kịch bản và trình duyệt](qa-20261226/system.json) · [Độ phủ theo tệp](qa-20261226/coverage.json) · [Từng mã PA5](qa-20261226/uc.json)

## 4. Hiệu suất và khôi phục

**Điểm nghẽn cần ưu tiên là tải dữ liệu đầu phiên của chủ trọ khi có lịch sử dài.** Trên i7-13620H, chạy ứng dụng và bộ phát yêu cầu trên cùng máy. SQLite lưu trên đĩa. Dữ liệu gốc 9 phòng, 13 hóa đơn. Đợt lớn thêm 100 phòng, mỗi phòng có hợp đồng, người thuê, 24 kỳ chỉ số, hóa đơn và thanh toán mẫu. Đây là tải đọc ngắn bằng dữ liệu tổng hợp.

### API tải dữ liệu đầu phiên

Dùng [yêu cầu giống giao diện](../../src/frontend/api.ts#L28) tới `GET /api/bootstrap` với `X-Trozy-Invoices: summary`. Mỗi cấu hình có một lượt làm nóng, 30 lượt tuần tự và 50 lượt theo nhóm 10, dùng lại phiên của mỗi vai. Thời gian tính đến khi đọc và phân tích xong JSON. P50 là trung vị, P95 là mốc 95% lượt đo hoàn thành. **0 lỗi trong 320 lượt đo.** Mười yêu cầu cùng lúc dùng chung một phiên, chưa đại diện cho mười chủ trọ độc lập.

| Dữ liệu | Vai | JSON trả về | P50 / P95 tuần tự | P50 / P95 tải 10 | Thông lượng tải 10 |
|---|---|---:|---:|---:|---:|
| Mẫu | Chủ trọ | 31.697 byte | 14,5 / 18,2 ms | 45,2 / 52,9 ms | 200,2 lượt/s |
| Mẫu | Người thuê | 13.363 byte | 14,9 / 16,7 ms | 34,0 / 38,9 ms | 264,4 lượt/s |
| 109 phòng | Chủ trọ | 2.165.629 byte | 187,8 / 205,9 ms | 1.616,6 / 1.720,4 ms | 6,0 lượt/s |
| 109 phòng | Người thuê | 13.379 byte | 14,9 / 16,8 ms | 34,4 / 45,0 ms | 248,3 lượt/s |

[Đo lại bằng lệnh bàn giao](qa-20261226/performance-recheck.json) thêm 320 lượt, không có lỗi. Ở cùng tải 10 và 109 phòng, P95 chủ trọ là 1.520,9 ms, người thuê 46,7 ms. Cả hai đợt đều cho thấy thời gian tải của chủ trọ tăng rõ theo lịch sử. Lần khôi phục thứ hai cũng khớp cả dữ liệu và tệp.

Chủ trọ nhận đủ 2.413 bản tóm tắt hóa đơn. Người thuê vẫn chỉ thấy 4 hóa đơn phòng mình. [Điểm vào tải dữ liệu](../../src/backend/server.mjs#L348) còn áp dụng chuyển phòng đến hạn, tạo nhắc việc và đồng bộ thông báo. Nên đo riêng thời gian truy vấn, xử lý nhắc việc và tạo JSON trước khi quy nguyên nhân. Ưu tiên thử phân trang lịch sử, tải theo cơ sở hoặc kỳ rồi đo lại bằng cùng cấu hình.

### Mở trang tổng quan bằng Chrome

Dùng bản build rút gọn, 5 ngữ cảnh trình duyệt mới cho mỗi dòng, đăng nhập sẵn, không dùng service worker, không giới hạn CPU hoặc mạng. Thời gian tới tiêu đề tính từ điều hướng đến khi tiêu đề chính hiện và qua thêm hai khung hình. FCP là lúc nội dung đầu tiên hiện, LCP là lúc phần nội dung lớn nhất quan sát được hiện. CLS ghi nhận độ dịch chuyển bố cục trong khoảng quan sát, tới 650 ms sau mốc tiêu đề.

| Vai và kích thước | Dữ liệu | FCP trung vị | LCP trung vị | Tới tiêu đề trung vị | CLS lớn nhất |
|---|---|---:|---:|---:|---:|
| Chủ trọ 1.366 × 900 | Mẫu | 88 ms | 156 ms | 461,1 ms | 0,033 |
| Chủ trọ 1.366 × 900 | 109 phòng | 104 ms | 320 ms | 631,8 ms | 0,033 |
| Người thuê 390 × 844 | Mẫu | 88 ms | 476 ms | 477,4 ms | 0,117 |
| Người thuê 390 × 844 | 109 phòng | 80 ms | 472 ms | 472,7 ms | 0,117 |

Màn hình hẹp có dịch chuyển nhiều hơn khi dữ liệu hiện ra. Kiểm thêm vị trí nút bấm trên máy thật. Không thấy tràn ngang toàn trang, lỗi JavaScript chưa xử lý hoặc vùng cảnh báo trong lần mở 23 trang chủ trọ và 18 trang người thuê. Ba mã nhóm điều hướng trả về tổng quan đã loại khỏi số trang. Các phép đo ngắn này chưa phản ánh tương tác kéo dài, INP thực tế, mạng di động hay thời gian phản hồi của bản triển khai.

### Kiểm tra bản sao đầy đủ

Chạy [lệnh sao lưu](../../src/backend/backup.mjs) với nguồn và đích SQLite riêng của phiên thử. Bản sao 6.213.632 byte. Mất 156,1 ms để tạo, 333,7 ms để mở bản sao, đăng nhập hai vai và lấy dữ liệu. SQLite trả `integrity_check = ok`. Sáu bảng được đối chiếu bằng hàm băm khớp trước khi đăng nhập lại, gồm 7.600 bản ghi nghiệp vụ, 3 người dùng, 1 tệp, 2 phiên, 5 phiên bản lược đồ và bảng sự kiện truy cập trống. Đọc lại đúng nội dung tệp và số định danh mẫu với khóa thử. Chủ trọ thấy 2.413 hóa đơn, người thuê thấy 4.

Hai lần khôi phục đều thực hiện trên cùng máy có khóa. Chưa đánh giá mất máy, mất khóa, độ sẵn sàng dài hạn, mức mất dữ liệu tối đa hay thời gian khôi phục cam kết. [Dữ liệu đo, từng lần mở và kiểm tra bản sao](qa-20261226/performance.json).

## 5. Đánh giá đủ 10 yêu cầu phi chức năng của Vision

| Mã | Nhận định | Bằng chứng và giới hạn |
|---|---|---|
| NFR-01 · Phân quyền | Đạt trong mẫu | Các kiểm tra vai, quyền trên bản ghi, tệp, phòng khác đạt. Khi tăng dữ liệu người thuê vẫn chỉ thấy hóa đơn của mình. Chưa đủ để chứng nhận an toàn toàn hệ thống |
| NFR-02 · Dữ liệu cá nhân | Một phần | Có kiểm che số, quyền truy cập ảnh, từ chối giấy tờ không phù hợp, số định danh mẫu không nằm dạng rõ trong bản ghi và khôi phục được. Cần rà thời hạn lưu, đồng ý và vòng đời ảnh trên môi trường triển khai |
| NFR-03 · Tương thích | Đạt trong mẫu | Chrome và WebKit đạt 6 nhóm chung. Kiểm thêm 41 lượt trang theo vai. Cần thử Safari/iOS và Android thật, nhất là camera và chọn ảnh |
| NFR-04 · Dễ dùng, minh bạch | Một phần | Chi tiết khoản thu và báo chuyển tách được với biên nhận. F01–F03 cho thấy thiếu cảnh báo số chốt và khoản đã tính. Màn hình hẹp có dịch chuyển bố cục |
| NFR-05 · Chính xác và xác nhận | **Chưa đạt** | F02, F03. Các ca tải ảnh, xét riêng điện và nước, yêu cầu chụp lại có chạy. Chưa có 100 ảnh đủ điều kiện để kết luận mục tiêu 90% đọc đúng |
| NFR-06 · Xử lý lỗi và chống trùng | **Chưa đạt** | Có nhập tay khi tắt AI, phục hồi kết nối, thử lặp nháp và xác nhận tiền. F01 vẫn tính hai lần khi đổi thứ tự |
| NFR-07 · Toàn vẹn và lịch sử | **Chưa đạt về tính nhất quán** | Ca lịch sử, thu dư, hoàn tiền và hoàn cọc có bằng chứng. F01–F03 ảnh hưởng nợ và số liệu. F04–F05 cần quy định sau quyết toán |
| NFR-08 · Phụ thuộc dịch vụ | Một phần | Luồng thuê cốt lõi dùng được khi tắt dịch vụ mô hình. Chưa đo hạn mức, độ trễ và gián đoạn dài của nhà cung cấp thật |
| NFR-09 · Tốc độ, sẵn sàng, phục hồi | Đã đo, chưa nghiệm thu | Đã đo tải và mở bản sao. Vision còn để ngỏ ngưỡng. Cần chốt số người đồng thời, P95, thời gian phục hồi, mất dữ liệu cho phép và theo dõi môi trường thật |
| NFR-10 · Tài liệu và truy vết | Một phần | Đã liên kết 73 UC với kịch bản và trạng thái mã gốc. Còn 47 mã thiếu lượt chạy, 3 mã vướng. Hai liên kết phiếu và đối chiếu ngày 25/12 trong [mục lục](README.md) trỏ tới thư mục Thu-tay hiện không có. Năm gói ZIP cá nhân vẫn hiện diện. Chưa xác minh đủ mọi nguyên mẫu và báo cáo tuần |

## 6. Điều kiện kiểm lại trước khi nghiệm thu

1. **Ưu tiên F01–F02.** Thử cả hai thứ tự lập hóa đơn, nháp cũ, nhập sai điện hoặc nước, sửa đúng quy trình và hai phiên cùng phát hành. So số phải thu ở chủ trọ, người thuê, sổ công nợ và PDF. Không còn khoản bị tính hai lần hoặc chỉ số lệch.
2. **Tiếp theo F03–F05.** Kiểm tra chuỗi tháng sau khi sửa chỉ số. Chốt chính sách tháng cuối và truy thu sau đóng rồi đưa điều kiện đó vào ca kiểm. Thử lại cả hợp đồng bình thường và trường hợp có thay công tơ.
3. **Hoàn tất bằng chứng còn thiếu.** Chạy 47 mã còn lại theo [bảng mã](qa-20261226/doi-chieu.md). UC01-TC06 cần hộp thư thử và Worker đã triển khai. UC28-TC07 cần ít nhất 100 ảnh tốt với đáp án độc lập chốt trước, hiện phần kiểm điều kiện chỉ nhận diện 5 ảnh thăm dò. UC36-TC01 cần môi trường đối soát ngân hàng được phép. Chưa gửi thư ra ngoài hay chuyển tiền thật.
4. **Đo lại sau sửa.** Giữ quy mô 109 phòng làm mốc, tăng số tài khoản độc lập, thử cả ghi và đọc trên môi trường kiểm thử, đo lại màn hình hẹp và khôi phục từ máy khác.

Các mã ca mới có thể chạy lại bằng [bộ kiểm thử riêng](qa-20261226/README.md). Báo cáo giữ nguyên kết quả lỗi để nhóm có mốc so sánh khi sửa.

