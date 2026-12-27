# Trozy · Kiểm thử PA5 ngày 27/12/2026

**457/457 ca trong phạm vi PA5 đã đạt (100%), 0 Fail, 0 Blocked.** Ngày 27/12/2026, người dùng xác nhận bốn ca cần thử trực tiếp. Các lượt chạy tự động được ghi riêng. Kết quả ban đầu và xác nhận bổ sung nằm trong [chỉ mục minh chứng](Evidence/run-index.json).

| File | Cách dùng |
| --- | --- |
| [Báo cáo chính thức C.4 (PDF)](Trozy_PA5_C4_Bao_cao_kiem_thu_tu_dong.pdf) | Kết quả của 8 tác nhân, bản đồ 72 chức năng, độ phủ mã và phụ lục 2.414 lượt. Bốn bản xuất coverage được đính kèm trong PDF. |
| [Test Plan](Trozy_PA5_Test_Plan.docx) | Kế hoạch v2.1 theo [mẫu RUP](../../../docs/templates/rup_tstpln.docx). Gồm mục tiêu, phạm vi, môi trường và phân công. |
| [Test Cases](Trozy_PA5_Test_Cases.xlsx) | Theo [mẫu Test Cases v1.1](<../../../docs/templates/test-cases template-v1.1.xlsx>). Mở **Features** để chọn UC và **Test cases** để xem các bước, kết quả, người thử và ngày thử. Dòng có chữ *continued* là phần tiếp theo của cùng một ca. |
| [Test Report](Trozy_PA5_Test_Report.xlsx) | Hai sheet của [mẫu Test Report v1.1](<../../../docs/templates/test-report template-v1.1.xlsx>) trình bày tổng kết và lỗi. Như bản PA4 đã điền, **Case results** ghi kết quả theo mã ca và **Session evidence** dẫn tới minh chứng. |
| [Automated Testing Report](Trozy_PA5_Automated_Testing_Report.xlsx) | Báo cáo độc lập. Tra lượt chạy theo bộ, tệp và mã trong **Case results**. **Testing agents** và **Unit components** nối script với thành phần. **Functional coverage**, **Code coverage** và **Coverage exports** cho biết cách tính độ phủ. |

Test Plan, Test Cases và Test Report dùng chung danh sách mã ca chức năng. Báo cáo cuối ghi riêng **2.414 lượt chạy tự động** có bao gồm lượt chạy lặp. Nộp báo cáo PDF cho mục C.4. Workbook đi kèm cho phép lọc và đối chiếu minh chứng. [Mẫu trống cũ](Trozy_PA5_Automated_Testing_Template.xlsx) chỉ dùng tham khảo.

Bản PA5 đã phát hành ngày 27/12/2026. [Kiểm tra sau phát hành](Evidence/public-528d1d73.json) xác nhận 29 tệp JS, CSS và manifest trên public trùng với bản build đã thử. Kiểm thử local dùng dữ liệu giả để đối chiếu 50 lựa chọn ngân hàng với danh mục BIN và kiểm tra QR trên Chrome và WebKit. Người dùng đã xác nhận VietQR hoạt động. Báo cáo không lưu thông tin giao dịch ngân hàng.

## 1. Cấu hình tài khoản nhận tiền và kiểm tra VietQR

Chọn đúng môi trường cần thử. Web public và local lưu dữ liệu riêng. Để kiểm tra bản triển khai, cả hai vai cùng đăng nhập trên web public với cơ sở thử riêng. Dùng dữ liệu giả trên bản demo dùng chung.

**Dùng một cơ sở thử riêng mà bạn được phép quản lý.** Phiếu LOCAL của Quang có sẵn thông tin giả và giao dịch mẫu để so sánh. Giữ nguyên dữ liệu của phiếu đó. Thử vai chủ và vai thuê bằng hai hồ sơ trình duyệt trên cùng môi trường. Chọn đúng phòng đã liên kết và một hóa đơn thử đã phát hành, còn nợ, chưa có báo chuyển đang chờ.

1. **Chủ trọ** chọn cơ sở trên thanh điều hướng. Mở [Cài đặt trên web public](https://trozy.nhom11.workers.dev/#settings) → **Thông tin nhận tiền**. Trên điện thoại, bấm ☰ ở góc trên trái và cuộn xuống dưới **Trợ lý Trozy**. Trên máy tính, tìm **Cài đặt** trong thanh bên trái hoặc nhập tên mục vào ô tìm kiếm. Chỉ chủ trọ thấy mục này. Kiểm tra tên cơ sở bên trên biểu mẫu. Trozy lưu riêng theo cơ sở, không cần chỉnh `.env`.
2. Chọn **Ngân hàng** trong danh sách, nhập **Số tài khoản** (1–19 ký tự chữ hoặc số, giữ số 0 đầu) và **Tên chủ tài khoản** như tại ngân hàng. Trozy tra mã ngân hàng theo lựa chọn. Không gửi STK, mật khẩu hoặc OTP qua chat.
3. Bấm **Xem thử VietQR** nếu đồng ý để Trozy gửi thông tin tài khoản tới VietQR tạo mã. Quét bằng ứng dụng ngân hàng để kiểm tra người nhận và dừng trước bước chuyển. Mã thử này chưa có số tiền và nội dung của hóa đơn. Nếu sai thông tin, dừng và kiểm tra lại.
4. Bấm **Lưu cấu hình**. Sau khi thấy thông báo lưu thành công, tải lại trang và kiểm tra đúng cơ sở. Cấu hình áp dụng cho hóa đơn còn nợ của cơ sở đó. Ứng dụng lưu lịch sử thay đổi, nên tránh nhập thông tin thật vào dữ liệu demo chia sẻ.
5. **Người thuê** mở **Hóa đơn → Chi tiết**. Quét mã của hóa đơn và đối chiếu ngân hàng, người nhận, số tài khoản, số tiền còn phải trả và nội dung chuyển khoản hiển thị. Nếu một phần đã được xác nhận, số tiền trên QR phải giảm tương ứng. Khi nợ bằng 0, QR phải ẩn. Nếu ảnh lỗi, kiểm tra các thông tin chuyển khoản dạng chữ.
6. **Chỉ đối soát khi có giao dịch thử được phép và có căn cứ xác nhận tiền về.** Khi người thuê bấm **Tôi đã chuyển khoản**, nhập số tiền, ngày chuyển và nội dung hoặc mã giao dịch rồi bấm **Gửi chờ xác nhận**, khoản nợ phải giữ nguyên trong lúc chờ.
7. **Chủ trọ** mở **Lịch sử thanh toán** (menu gọn hiển thị **Thanh toán**) → **Thanh toán & số dư** → **Báo chuyển khoản chờ xác nhận**. Đối chiếu giao dịch độc lập. Nếu khớp, bấm **Xác nhận nhận tiền** và hoàn tất xác nhận. Kiểm tra đúng một biên nhận, lịch sử người thuê, số dư và QR sau khi tải lại. Thử nhánh từ chối bằng dữ liệu giả, số dư phải giữ nguyên.

**Chỉ cần xem QR thì dừng ở bước 5.** Trong lần kiểm thử tự động, Trozy dùng tài khoản giả và sổ thử. Xác nhận VietQR của người dùng được ghi riêng. Khi vận hành, chủ trọ cần đối chiếu tiền về trước khi xác nhận thanh toán.

## 2. Kết quả kiểm thử trực tiếp ngày 27/12/2026

| Mã | Phạm vi | Xác nhận của người dùng |
| --- | --- | --- |
| UC36-TC01 | VietQR | Đạt. Người dùng xác nhận luồng VietQR hoạt động. |
| UC01-TC06 | Kích hoạt qua Gmail | Đạt. Liên kết chỉ dùng được một lần. |
| GAP-05 | Gemini Vision | Đạt. Người dùng xác nhận chức năng đề xuất chỉ số công tơ hoạt động. |
| GAP-06 | PWA trên điện thoại | Đạt. Người dùng xác nhận cài đặt thành công. |

Khi chạy lại, lưu một bản theo ngày. Điền kết quả, trạng thái, người thử, ngày thử và ghi chú trong **Test cases**. Cập nhật cùng mã trong **Case results** của báo cáo và bổ sung bằng chứng vào **Session evidence**. Bảng **Results by use case** tính từ các dòng trong **Case results**. Nếu thêm ca, mở rộng vùng công thức để bao gồm ca mới. Nếu có lỗi, ghi mã lỗi trong **Bug report** và cột **Defect** của các ca liên quan. Che thông tin thanh toán và mã xác thực trong minh chứng.

### Phạm vi thử ảnh công tơ

Nhóm đã loại bài đo độ chính xác OCR trên 100 ảnh (UC28-TC07) khỏi PA5. GAP-05 chỉ cần một ảnh điện và một ảnh nước để kiểm tra luồng đề xuất của Gemini Vision và bước duyệt của chủ trọ.

### Các thao tác nên diễn tập thêm trước vấn đáp

Những thao tác này dùng để diễn tập demo. Theo [kế hoạch cá nhân](../../../docs/test/PA5-REMAINING-TEST-PLAN.md) và [phiếu LOCAL của nhóm](../Local/README.md), ưu tiên các luồng sau.

- Quên mật khẩu, nhận OTP mới và kiểm tra lại đăng nhập khi mạng vừa phục hồi.
- Thêm hoặc đổi giá dịch vụ từ kỳ sau, so hai bản nháp hóa đơn ở hai kỳ liên tiếp.
- Chủ yêu cầu chụp lại công tơ có lý do, người thuê đọc lý do và gửi lại ảnh. Kiểm tra camera và xoay màn hình trên điện thoại.
- Yêu cầu trợ lý soạn thông báo cắt nước đúng khung giờ, tìm phòng trống rồi hỏi một phiếu sửa chữa cụ thể. Đối chiếu nguồn trích dẫn trước khi gửi.
- Đối chiếu công nợ với biên nhận PDF và Excel. Thử quyết toán, hoàn cọc và trạng thái phòng sau trả phòng trên dữ liệu mẫu.

## 3. Đọc kết quả và chạy lại

Đối chiếu [đề PA5](../PA5-24C01.pdf) với danh sách Full của PA5 và `cases` trong [chỉ mục kết quả](Evidence/run-index.json). Ba tài liệu [PA4](../../PA4/) cung cấp bố cục và lịch sử. Từ 451 ca trong bản Full, bỏ UC28-TC07 và đưa 7 ca đề xuất vào thực thi. Kết quả gồm **424 giữ nguyên + 11 cập nhật + 15 thử lại + 7 bổ sung = 457**. Có 455 ca gắn với UC và 2 ca vận hành. UC64 và nhánh nghiên cứu UC70-TC06 không thuộc danh sách thực thi.

Trong 457 ca, **453** dùng minh chứng có công cụ hỗ trợ và **4** do người dùng xác nhận. Kết quả thử lại 15 ca liên quan 12 mã DEF đều đạt. **Bug report** còn giữ 3 lỗi và 2 quyết định nghiệp vụ F01–F05 của lần rà soát ngày 26/12. Đây là mã riêng của [nhật ký xử lý](../../../docs/test/KHAC-PHUC-F01-F05-20261226.md). Không phát hiện lỗi mới được xác nhận trong đợt thực thi chính.

### Kiểm thử tự động

Mỗi UC phát hành có ít nhất 5 kịch bản system độc lập. Bộ system có 364 kịch bản cho 72 UC phát hành cùng 5 kiểm tra trạng thái tắt của UC64. Phạm vi tính theo bản phát hành là 72/72. Nếu tính cả UC64 thì phạm vi là 72/73 (98,63%). Bộ giao diện chạy cùng nhóm 126 kịch bản trên Chrome và WebKit, đều đạt ở cả hai trình duyệt. Số UC có kịch bản riêng trong bộ UI là 55/72. Khi vấn đáp cần phân biệt mức tối thiểu của bộ system với số luồng UI.

Để xem ví dụ sinh ca theo bảng tham số, tìm VT-0096 và VT-0097 trong **Case results** và đối chiếu `it.each` trong [billing.spec.mjs](../../../tests/unit/billing.spec.mjs). Các ca Python do nhóm viết sẵn, dùng `unittest` để tự tìm và chạy. Xem [ocr_inputs.py](../../../tests/unit/ocr_inputs.py) để giải thích việc mô phỏng đầu vào hợp đồng giấy.

| Phép đo | Câu lệnh | Hàm | Nhánh |
| --- | ---: | ---: | ---: |
| Unit JS/TS | 86,07% | 80,22% | 80,09% |
| Unit Python | 89,66% | 100,00% | 88,89% |
| System JS/TS | 82,72% | 79,11% | 74,16% |

Ngưỡng 80% trong đề áp dụng cho câu lệnh mỗi cấp và độ phủ chức năng. Bảng tính từ số đếm gốc và làm tròn hai chữ số. System tính cả các tệp JS/TS thực thi chưa nạp ở mức 0, gồm Ollama, backup và outbox. Dịch vụ AI và Python bên ngoài không thuộc phép đo system JS/TS. Bằng chứng gồm [chỉ mục từng kết quả](Evidence/run-index.json), [system lần chính](Evidence/system-coverage.json), [lần kiểm tra lại sau khi tiếp tục lượt chạy bị ngắt](Evidence/system-recheck.json) đạt 82,66% câu lệnh, cùng [unit](../Unit/Ket-qua.md).

Chạy từ thư mục gốc với Node 24 và thư viện đã cài qua `npm ci`. Đọc [hướng dẫn unit](../Unit/README.md) để chuẩn bị Python. Các lệnh có thể chạy độc lập.

```powershell
npm.cmd run test:unit
npm.cmd test
npm.cmd run check:pages
npm.cmd run test:system -- --current
npm.cmd run test:system -- --archive --webkit
```

- Lệnh system cần Playwright. Phiên này dùng Playwright 1.62.1 có sẵn. Nếu thư viện ở ngoài trình phân giải package của dự án, đặt `TROZY_QA_PLAYWRIGHT` thành URL file của `playwright/index.mjs`. Nếu dùng Chrome có sẵn, đặt `TROZY_QA_CHROME` thành đường dẫn tệp chạy. Runner tìm Chromium và WebKit của Playwright trong `.cache/playwright`.
- Chế độ `--current` chạy nhóm hiện hành. Chế độ đầy đủ cần `docs/test`, `pa/PA4/evidence/L6-20261129/PA4-L6-Evidence.zip` nguyên vẹn và Python có pypdf (đã thử 6.21.4). Đặt `PA5_PYTHON` cho lệnh system nếu Python mặc định thiếu pypdf. Bộ thử giải nén ở thư mục riêng, giữ nguyên gói PA4.
- Đường dẫn kết quả được in cùng dòng `System test evidence`. Mở `system.json` của lượt đầy đủ để xem độ phủ. Tệp Excel là ảnh chụp số liệu của lượt ngày 27/12. Lệnh test không tự ghi đè ba workbook.

Trên máy Windows đã dùng cho lượt này, có thể dùng lại công cụ có sẵn bằng khối PowerShell sau tại thư mục gốc. Các biến chỉ áp dụng cho tiến trình chạy lệnh. Trên máy khác, chọn đúng Python có pypdf và đường dẫn Playwright tương ứng.

```powershell
$prior = $env:TROZY_QA_PLAYWRIGHT, $env:TROZY_QA_CHROME, $env:PA5_PYTHON
try {
    $toolsRoot = Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies'
    $env:TROZY_QA_PLAYWRIGHT = ([uri](Get-Item -LiteralPath (Join-Path $toolsRoot 'node/node_modules/playwright/index.mjs')).FullName).AbsoluteUri
    $env:TROZY_QA_CHROME = Join-Path $env:ProgramFiles 'Google/Chrome/Application/chrome.exe'
    $env:PA5_PYTHON = Join-Path $toolsRoot 'python/python.exe'
    node scripts/run-project.mjs tests/system/run.mjs --archive --webkit
} finally {
    $env:TROZY_QA_PLAYWRIGHT, $env:TROZY_QA_CHROME, $env:PA5_PYTHON = $prior
}
```
