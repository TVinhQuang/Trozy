# Trozy · Kết quả sửa và kiểm thử lại PA0–PA5

Ngày 13/12/2026 · Môi trường cục bộ · Chủ trọ và người thuê

**Kết luận** — Đã sửa và kiểm tra lại 14 nhóm R01–R14 của [đợt dò trước](QA-PA0-PA5-20261213.md). Đã đạt ngưỡng 80% câu lệnh ở hai bộ đo riêng theo cấu hình dự án. Phần thử trên thiết bị thật, ngân hàng, bộ ảnh độc lập và môi trường triển khai vẫn cần nghiệm thu riêng. Bản sửa nằm trong mã nguồn cục bộ. Không triển khai, sửa dữ liệu kinh doanh hay ký thay sổ PA5 cá nhân.

## 1. Hai phép đo độc lập

| Phạm vi JS/TS | Câu lệnh | Dòng | Hàm | Nhánh | Kết quả |
|---|---:|---:|---:|---:|---|
| [Vitest trong tests/unit](pa5-fixes-20261213/unit-coverage.json) | **80,36%** · 10.861/13.515 | 90,68% | 75,02% | 72,53% | 543/543, 40 tệp |
| [System](pa5-fixes-20261213/system-coverage.json) | **81,14%** · 11.000/13.556 | 87,75% | 78,23% | 71,68% | 97/101 tệp được thực thi |
| Kiểm tra bổ sung khi bỏ 39 ca xử lý yêu cầu khỏi Vitest | **68,28%** · 9.229/13.515 | 75,50% | 68,65% | 61,30% | 504/504, lệnh trả lỗi ngưỡng |

- Mốc trước đây cho riêng thư mục unit là 77,59%. Bộ này kiểm tra mô-đun, thành phần giao diện và 39 ca gọi trực tiếp bộ xử lý Node/Worker với yêu cầu và dịch vụ giả lập. Một số ca đi qua nhiều lớp. Nếu yêu cầu unit thuần, 80,36% chưa chứng minh được mốc đó. Ngay cả sau khi loại 39 ca vẫn có kiểm thử thành phần. Không đưa các tệp kiểm thử HTTP ngoài thư mục vào Vitest.
- Mốc system trước đây là 49,89%. Phép đo mới lấy V8 từ ứng dụng Node, Worker có D1 mô phỏng và mã chạy trên Chrome. Đã loại bộ đếm unit, lượt chạy dở và WebKit khỏi phép cộng. Kiểm tra theo danh sách tệp trong src, bao gồm cả bốn tệp chưa chạy với 0 lượt trúng. Vite và Vitest ánh xạ mã giao diện khác nhau, dẫn đến khác 41 câu lệnh trong mẫu số. Cả hai giữ ngưỡng 80% câu lệnh cho toàn bộ nguồn JS/TS.
- Mức system theo phần gồm backend 90,20%, dùng chung 84,43%, giao diện 77,58%, Cloudflare 72,94% và AI 68,66%. Bốn tệp chưa chạy là ai/ollama.mjs, backend/backup.mjs, backend/outbox.mjs và cloudflare/pdf.mjs. Nên ưu tiên thêm nhánh lỗi và khôi phục ở các phần còn thấp. Không suy ra số liệu Python hay tỷ lệ nhận đúng OCR từ bảng này.

## 2. Tình huống tự động độc lập

- [Danh sách từng UC và kết quả](pa5-fixes-20261213/uc.json) có **369/369** ca. Mỗi ca tạo máy chủ, cơ sở dữ liệu trong bộ nhớ và phiên riêng. 354 ca qua HTTP, 15 ca dùng trình duyệt. Mỗi UC có tối thiểu 5 ca. UC18 và UC28 mỗi UC có 6, UC72 có 7.
- Trong đó **364 ca thuộc 72 UC phát hành**. Năm ca UC64 chỉ xác nhận B05 chưa bật và không ghi dữ liệu. Một số ca kiểm tra từng bộ lọc, trường dữ liệu hoặc điều kiện từ chối. Không coi đây là năm hành trình giao diện đầy đủ cho từng UC.
- [157 ca bổ sung](pa5-fixes-20261213/system-cases.json) gồm 47 ca giao diện, 22 hành trình, 16 ca tài khoản và quản lý, 13 ca tài chính và hợp đồng, 11 ca ảnh mẫu, 39 ca trợ lý, 3 ca điều hướng và 6 ca phục hồi. Tổng bộ mới đạt **526/526**. Chạy chéo 107 ca giao diện trên WebKit 26.5 đạt 107/107, thêm 6/6 ca hồi quy trên cả Chrome và WebKit.
- [Hồi quy](pa5-fixes-20261213/regressions.json) gồm 79 kiểm tra từ 10 nhóm trình duyệt cũ và 24/24 câu trợ lý. Phát lại 22 kịch bản PA4 có 401/404 mã đạt, 3 mã cần môi trường ngoài. Bản sao chạy thử dùng tên cột mới, phiên bản khi xóa và mốc kỳ tính phí xe mới. Giữ nguyên kho lưu trữ gốc.
- [Kiểm tra kỹ thuật](pa5-fixes-20261213/technical.json) gồm 314/314 ca Node, 134 tổ hợp trang, vai trò và cơ sở, 87 cặp màu khai báo. TypeScript và Vite thành công. Nhóm lấy số đo system gồm 97 ca Node, 2 ca HTTP ảnh và 26 ca Worker. Các nhóm chồng lấn nên không cộng thành một tổng ca duy nhất.

## 3. Đối chiếu từng lỗi

| Mã | Điều đã sửa và kết quả kiểm tra |
|---|---|
| R01 | Kiểm tra lại hóa đơn khi xác nhận. Phiên A đã xem 3.860.000 đồng, B đổi phí làm tổng thành 3.970.000 đồng. A nhận 409, hóa đơn vẫn là nháp. Phải xem lại mới phát hành được. Đổi lý do phí dù giữ số tiền cũng bị phát hiện. |
| R02 | Gửi lại cùng phụ phí 75.000 đồng sau mất phản hồi chỉ tạo một dòng. Thử đồng thời trên Worker cũng trả cùng mã bản ghi. |
| R03 | Nhận, hoàn, khấu trừ cọc có mã thao tác. Hoàn 100.000 từ 3.500.000 đồng rồi thử lại vẫn còn 3.400.000 đồng ở cả hai vai trò. |
| R04 | Sửa và xóa bút toán kiểm tra phiên bản. Không ghi đè 525.000 đồng bằng dữ liệu 450.000 đồng của cửa sổ cũ. Có ca cho cả Node và Worker. |
| R05 | Nháp trợ lý giữ cơ sở và phòng gốc. Không gửi nếu thiếu đích, sai cơ sở hoặc khoản nợ đã thay đổi. Kiểm tra lại khi người thuê đã trả hết giữa lúc soạn và gửi. |
| R06 | Kỳ cũ chưa chốt hiển thị khoản nước khoán 49.000 đồng ngay cả khi điện còn thiếu số. |
| R07 | Tab chủ trọ thứ hai tự đổi tổng cọc từ 17 triệu còn 16,75 triệu sau khoảng 4,3 giây trong lần thử cục bộ. Đã thêm thay đổi phí và thu chi vào dấu hiệu đồng bộ. |
| R08 | Đặt ngày khác thì bộ lọc theo ngày vừa đặt. Chủ hủy lịch, người thuê đang mở trang thấy lịch biến mất sau lượt đồng bộ. |
| R09 | Câu hỏi có P 101, khoảng phòng, nhiều phòng, tháng rút gọn và phòng trống được phân biệt. Câu nhập mơ hồ được hỏi lại. So sánh hóa đơn chỉ ghép cùng lượt thuê. |
| R10 | Tiêu đề phiếu có mã dài 82 ký tự không đẩy trang 320 px ra ngoài khung. |
| R11 | Đảo khoảng ngày chặn xuất CSV, Excel và in. Tên tệp gắn đúng tháng hoặc khoảng ngày đang lọc. |
| R12 | Đổi nhãn thành “Tiền thu phân bổ vào hóa đơn”. Ví dụ thu 2.437.500, hoàn 150.000, tiền ròng 2.287.500, phân bổ hóa đơn 2.037.500 đồng. Giữ nguyên phép tính và số liệu lịch sử. |
| R13 | Thêm giới hạn phút cho từng tiện ích. Máy giặt mẫu chấp nhận 60 phút, từ chối 61 và 360 phút. Cùng người thuê không thể giữ hai suất trùng giờ của cùng tiện ích, cho phép đặt liền kề. |
| R14 | Mã phòng và tên dài xuống dòng. Bảng hóa đơn ở cả hai vai trò không cuộn ngang tại 320, 390 và 1.440 px với dữ liệu thử. Kết quả chỉ áp dụng cho bảng đã đo. |

### Lỗi tìm thêm trong lúc kiểm thử

- Hai lần ghi đồng thời trên Worker từng trả một lỗi 409 cho cùng yêu cầu thu cọc hoặc tạo phí. Worker giờ đọc lại trạng thái vừa lưu và trả bản gốc cho đúng mã thao tác. Dùng lại mã với số tiền khác vẫn nhận 409.
- Hộp nhắc hạn hợp đồng từng mở thêm xác nhận “Đã đọc và đồng ý”. Đã kiểm tra chỉ có một hộp, người thuê nhận thông báo và trạng thái đồng ý không đổi.
- Trên WebKit, bấm mục trong menu có thể đóng menu trước khi xử lý. Hộp thoại tải bất đồng bộ có thể bỏ lỡ phím Escape. Đã sửa và chạy lại bằng chuột cùng bàn phím.
- Đã chặn số điện thoại quá ngắn khi sửa hồ sơ và xử lý yêu cầu thiếu mã bản ghi để tránh lỗi máy chủ. Người thuê chỉ gửi ảnh công tơ. Chỉ chủ nhà được xác minh. Dùng đề xuất chưa tự chốt chỉ số hay tạo hóa đơn.

## 4. Việc còn lại và quyết định cần biết

1. **Dữ liệu hiện hữu** — Mặc định chọn 0 phút là không giới hạn. Không tự suy thời lượng từ mô tả tiện ích cũ. Chủ trọ cần đặt trường “Tối đa mỗi lượt” nếu muốn áp dụng giới hạn cho tiện ích đó. Không hợp nhất tự động các khoản cũ nghi trùng.
2. **Phạm vi chống lặp** — Cùng biểu mẫu thử lại giữ mã thao tác. Mở biểu mẫu mới được coi là ý định mới. Ứng dụng gửi mã kiểm tra bản xem trước. API cũ vẫn hỗ trợ phát hành trực tiếp một bước khi không gửi mã đó. Không tự ghép hóa đơn cũ thiếu mã hợp đồng với hợp đồng hiện tại.
3. **Kiểm chứng bên ngoài** — UC01-TC06 cần thư thật trên Worker triển khai. UC28-TC07 cần bộ ảnh độc lập có nhãn. UC36-TC01 cần giao dịch ngân hàng thật. Người dùng giữ phần OCR và chuyển khoản. UC27-TC03 và UC28-TC01/02/03/05 chưa có kết quả OCR thật từ lần chạy này. Camera dùng ảnh và luồng hình giả lập. [Hướng dẫn thử camera và Safari](CAMERA-SAFARI-20261213.md).
4. **Vận hành** — Chưa xác nhận D1, email, nhà cung cấp AI trên môi trường thật, tải kéo dài hay khôi phục đầy đủ. Các ca đồng thời dùng dữ liệu mẫu. [Phép đo tải đợt trước](qa-doclap-tiep-20261213/ket-qua.json) là mốc tham khảo. Còn gói Excel, PDF và phông lớn.
5. **Hồ sơ** — UC02-TC05 và TC07 mâu thuẫn về mở lại liên kết đã xác minh. Giữ hành vi theo PA3 AF4, thông báo đã xác minh, không cấp phiên mới. [Nhật ký PA5 cá nhân](PA5-CANHAN-TEST-REPORT.md) vẫn ở lượt 12 đã được xác nhận. Ca tự động không thay cho kết quả thao tác của thành viên.

## 5. Cách tái kiểm tra

Từ thư mục dự án, bộ unit JS/TS dùng `npm run test:unit -- --js`. Muốn đo riêng cấu hình loại 39 ca bộ xử lý thì đặt `TROZY_UNIT_NO_ROUTES=1` cho tiến trình Vitest. Lệnh unit mặc định ghi vào thư mục báo cáo PA5. Lần này đã chuyển đầu ra vào thư mục tạm để bảo toàn báo cáo cũ.

Bộ system dùng `npm run test:system -- --webkit` hoặc bỏ `--webkit` để chỉ dùng Chrome và máy chủ. [Trình chạy](../../tests/system/run.mjs) cần Python, Playwright và trình duyệt đã có. Có thể chỉ định qua PA5_PYTHON, TROZY_QA_PLAYWRIGHT và TROZY_QA_CHROME. WebKit dùng bộ đã cài ở .cache/playwright. Các kịch bản dùng dữ liệu thời điểm tháng 12/2026 và một số mốc lịch sử cố định. Khi chạy ở tháng khác cần kiểm tra lại các giả định về ngày.

Trình chạy khôi phục bản sao PA4 đã đối chiếu mã băm vào tmp/pa-audit15 khi đường dẫn còn trống. Dùng `npm run test:system -- --verify --webkit` để kiểm tra kết quả còn lưu và tính lại độ phủ. Lượt này chạy từng nhóm trong thư mục thử rồi chạy bước xác minh chung. Sau dọn dẹp cần chạy lại từ đầu nếu muốn tạo lại dữ liệu V8 thô. Sáu tệp JSON liên kết ở trên giữ kết quả đã rút gọn.
