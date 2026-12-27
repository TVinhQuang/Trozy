# Kiểm thử đơn vị Trozy · PA5

Mở [kết quả lượt chạy đầy đủ](Ket-qua.md) để xem số ca đạt, ca thất bại theo từng bộ và độ phủ. Ngày 08/12/2026, cả ba lỗi UNIT-01, UNIT-02 và UNIT-03 bên dưới đã có bản sửa và ca hồi quy đạt trên mã nguồn local. Giữ các bước tái hiện để thử bản triển khai, ghi phiên bản web và kết quả quan sát vào [kế hoạch nghiệm thu cá nhân](../../../docs/test/PA5-REMAINING-TEST-PLAN.md).

## Chạy trên máy đang làm Trozy

Từ PowerShell tại thư mục gốc của dự án, chạy lệnh sau. Bộ unit tự tạo dữ liệu trong từng ca và có thể chạy cả khi web local đang tắt.

```powershell
npm.cmd run test:unit
```

Lệnh chạy Vitest cho JavaScript/TypeScript, sau đó chạy unittest và coverage.py cho Python, kể cả khi Vitest phát hiện lỗi. Mã thoát khác 0 báo có ca thất bại, thiếu công cụ hoặc độ phủ câu lệnh hoặc nhánh dưới 80% ở một trong hai phần. Báo cáo vẫn ghi lại các ca đã chạy. Để chạy riêng từng phần khi sửa một ca, dùng `npm.cmd run test:unit -- --js` hoặc `npm.cmd run test:unit -- --python`. Chạy lại lệnh đầy đủ để cập nhật bảng tổng hợp.

Trên máy mới, dùng Node 24 trở lên và chạy `npm.cmd ci` ở thư mục dự án. Đặt `PA5_PYTHON` để chọn trình thông dịch. Nếu bỏ trống, bộ chạy dùng môi trường `.venv` của dự án khi có, sau đó dùng `python` trên Windows hoặc `python3` trên Linux/macOS. Bộ đã chạy trên Python 3.12.10 với coverage.py 7.10.7. Lệnh dưới đây chuẩn bị các thư viện còn thiếu trong `.runtime/pa5-unit/python-tools` và dùng lại NumPy và Pillow nếu runtime đã có.

```powershell
npm.cmd run test:unit -- --setup-python
```

## Các bộ đang kiểm tra gì

| Nhóm | Hành vi được kiểm tra |
| --- | --- |
| Hóa đơn, giá và kỳ tính | Kiểm tra từng khoản của hóa đơn mẫu 4.000.000 đồng, điện nước theo chỉ số, thay công tơ, phạm vi và hiệu lực dịch vụ, phụ lục giữa kỳ, phát hành trùng và điều chỉnh hóa đơn. |
| Thu tiền, công nợ và cọc | Thu thiếu, đủ hoặc dư tiền, chống ghi thu hai lần, phân bổ số dư, biên nhận, trần cọc, hoàn và khấu trừ cọc. |
| Tài khoản, cơ sở và lưu trú | Đăng nhập, mở biểu mẫu OTP, tải lại sau lỗi, tùy chọn người dùng, phạm vi dữ liệu hai vai, phòng trùng số ở hai cơ sở, phiên bản hợp đồng và quyền xem sau trả phòng. |
| Vòng đời thuê | Xác nhận biên bản hai bên, lập và hủy lịch chuyển phòng, thời điểm nhắc nợ và hết hạn, đề xuất từ hợp đồng giấy, kiểm tra dữ liệu trước khi xác nhận. |
| Điện nước và AI | Kiểm thử gửi ảnh, đề xuất Gemini Vision, mất kết nối, chụp lại, nhập tay, duyệt và chốt kỳ. Các bài Python kiểm tra ảnh hợp đồng giấy và khởi tạo thư viện. |
| Vận hành cơ sở | Hai lượt đặt tranh một chỗ, khung giờ liền kề, tiến trình phiếu sự cố và hỗ trợ, thông báo đã đọc, tài sản, dữ liệu nhập trùng, xem trước xuất và xử lý yêu cầu riêng tư. |
| Giao diện và lưu dữ liệu | Component theo vai người dùng, trạng thái hóa đơn, bảng tổng hợp phòng, lỗi API, giao diện liên kết hồ sơ và gửi email, xung đột phiên bản lưu và hoàn nguyên giao dịch. |

Mã test mới nằm ở [tests/unit](../../../tests/unit). Bộ chạy dùng lại các kiểm thử Node và D1 trong cùng tiến trình. Kiểm thử đọc công tơ dùng phản hồi Gemini mô phỏng. Bản ghi, HTTP, dịch vụ thư hoặc mô hình được thay bằng dữ liệu kiểm soát ở các ca cần chúng. Kết quả render component xác nhận nội dung hoặc hành vi được nêu trong từng ca. Kết quả thao tác thực tế của năm thành viên vẫn ghi riêng trong phiếu thử PA5 của từng người trong gói nhóm chia riêng.

## Ba lỗi đã sửa cần đối chiếu trên web

### UNIT-01 · Thu phí dịch vụ trước ngày hiệu lực · UC30/UC32

**Hiện tượng trước khi sửa.** Với một dịch vụ phòng có giá 100.000 đồng, hiệu lực lần đầu ngày 01/12/2026 và chưa từng có giá cũ, nháp tháng 11/2026 tính thêm 100.000 đồng. Kỳ vọng phần đóng góp của dịch vụ này là 0 đồng. Ca đối chứng có một giá cũ hợp lệ đã lấy đúng giá cũ. [Ca tính hóa đơn](../../../tests/unit/billing.spec.mjs) · [Quy tắc tính dịch vụ](../../../src/backend/domain.mjs)

1. Dùng vai chủ và một phòng thử có hợp đồng hiệu lực trong kỳ, đủ dữ liệu để xem nháp và chưa phát hành hóa đơn kỳ đó. Nếu tháng 11 đã có hóa đơn thì dùng kỳ mở khác. Ví dụ dùng tháng 12 và đặt ngày hiệu lực dịch vụ là 01/01 năm kế tiếp.
2. Xem nháp và ghi lại tổng tiền trước khi thêm dịch vụ. Tạo **dịch vụ mới**, đặt tên dễ nhận diện, giá 100.000 đồng/phòng, chỉ áp dụng cho phòng thử, ngày hiệu lực là ngày đầu **tháng sau**. Lưu rồi mở lại dịch vụ để đối chiếu ngày.
3. Lập lại bản xem trước cho đúng phòng và đúng kỳ cũ. Kỳ vọng tổng giữ nguyên và không thu 100.000 đồng cho dịch vụ mới. Chụp ngày hiệu lực, dòng phí và tổng trước/sau. Có thể kết thúc ở bước xem nháp.

### UNIT-02 · Người thuê thiếu lý do chụp lại ảnh · UC27, KT-07

**Hiện tượng trước khi sửa.** Chủ trọ từ chối ảnh với lý do “Mặt số bị nhòe, vui lòng chụp lại.” Ở dữ liệu trả cho đúng người thuê, phiếu chuyển sang `rejected` nhưng thiếu lý do và danh sách thông báo cá nhân rỗng. Kỳ vọng theo KT-07 là người gửi đọc được lý do cần chụp lại. Các ca kiểm tra gửi lại ảnh và bảo toàn chỉ số đã chốt đã đạt. [Ca ảnh điện nước](../../../tests/unit/meter-ai.spec.mjs) · [Lượt 14 trên web](../../../docs/test/PA5-REMAINING-TEST-PLAN.md#lượt-14--ảnh-công-tơ-và-chốt-kỳ)

1. Mở hai phiên trình duyệt với chủ trọ và người thuê của cùng phòng. Dùng ảnh đang chờ duyệt hoặc để người thuê gửi một ảnh mới trong kỳ thử.
2. Chủ trọ chọn yêu cầu chụp lại, nhập lý do cụ thể rồi xác nhận. Ghi phòng, kỳ và loại công tơ để đối chiếu đúng ảnh.
3. Ở vai thuê, tải lại trang, mở phiếu ở danh sách tất cả trạng thái và kiểm tra thông báo cá nhân. Chụp màn hình ở cả hai vai. Ghi riêng trạng thái phiếu, nội dung lý do thực sự nhìn thấy và việc có thể gửi ảnh mới.

### UNIT-03 · Nút “Thử kết nối lại” giữ màn hình lỗi ở phiên khách · UC03

**Hiện tượng trước khi sửa.** Yêu cầu tải phiên đầu tiên nhận HTTP 503. Sau khi bấm thử lại, yêu cầu mới đã tới API giả lập và nhận HTTP 401 đúng cho người chưa đăng nhập. Giao diện vẫn ghi “Chưa kết nối được máy chủ”. Kỳ vọng hiện “Mừng bạn trở lại.” Ca đối chứng mở ứng dụng lúc API sẵn sàng và trả 401 ngay ở lần đầu đã đạt. [Ca component đăng nhập](../../../tests/unit/auth-screen.spec.mjs) · [Xử lý tải phiên](../../../src/frontend/App.tsx)

1. Mở web local bằng cửa sổ ẩn danh chưa đăng nhập. Trong DevTools, dùng Network request blocking để chặn riêng đường dẫn `*/api/bootstrap`, rồi tải lại trang. Đợi thấy “Thử kết nối lại”. Cách này mô phỏng mất kết nối ban đầu, còn ca tự động dùng HTTP 503.
2. Bỏ chặn, giữ nguyên trang và bấm **Thử kết nối lại**. Trong Network, kiểm tra lần gọi mới tới `/api/bootstrap` nhận 401.
3. Ghi tiêu đề màn hình ngay sau lần gọi này. Sau khi lưu bằng chứng mới tải lại cả trang làm đối chứng. Nếu lần gọi vẫn lỗi mạng hoặc 503 thì chưa đạt điều kiện tái hiện.

Khi ghi vào workbook, có thể dùng các mã UNIT-01/02/03 để nối ca tự động với ảnh chụp và mã lỗi thủ công. Chỉ đánh dấu kết quả thủ công sau khi trực tiếp thao tác.

## Phần còn thiếu và cách kiểm tiếp

| Phần | Bằng chứng hiện có và việc còn làm |
| --- | --- |
| Hóa đơn, hợp đồng, giao diện nghiệp vụ | Còn nhiều nhánh sửa, hủy, bấm lưu và xử lý lỗi chưa được chạy. Ưu tiên viết ca cho biểu mẫu tạo dịch vụ theo ngày, trả phòng kèm quyết toán và lỗi lưu điều chỉnh hóa đơn. Dùng UNIT-01 để kiểm trước tác động tới số tiền. |
| Máy chủ local và Cloudflare | Lượt 20:39 ngày 08/12 phủ 81,17% câu lệnh trong `server.mjs`, 81,15% trong `worker.mjs` và 87,30% trong `cloudflare/auth.mjs`. Hai bộ xử lý HTTP đã được thử với đăng ký, liên kết người thuê, hợp đồng, hóa đơn, phiếu sửa chữa và ảnh công tơ. [Ca Node và Worker](../../../tests/unit/application-routes.spec.mjs) |
| Hàng đợi và kết quả Gemini Vision | Có kiểm tra đổi ảnh, từ chối kết quả sai, nhập tay, trễ phản hồi và duyệt sau khi đọc lại. Kết quả kết nối với hai ảnh giả lập chưa đủ để nghiệm thu UC28-TC07 trên 100 ảnh độc lập. [Ca kiểm thử Gemini](../../../tests/unit/vision-proposals.spec.mjs) |
| Trợ lý tìm phòng | Đã sửa lỗi từ “phòng” sau khi bỏ dấu khớp nhầm từ khóa “hỏng”. Trên web, chọn cơ sở có phòng trống, hỏi “Có những phòng trống nào?” và đối chiếu từng phòng trong câu trả lời. [Ca trên hai máy chủ](../../../tests/unit/application-routes.spec.mjs) |
| Thư xác thực và khôi phục mật khẩu | Đã kiểm nội dung liên kết, OTP, thông báo trên màn hình và phản hồi của nhà cung cấp giả lập. Worker đã báo kênh gửi sẵn sàng ở lần kiểm cấu hình ngày 08/12. Ca nhận thư và hoàn tất xác thực qua hộp thư thật đang chờ nghiệm thu. [Kế hoạch thử tay](../../../docs/test/PA5-REMAINING-TEST-PLAN.md) |
| Dự báo UC64/B05 | Mã đăng ký mặc định có B01, B02, B04. B05 được khai báo là điểm mở rộng. Chưa có bằng chứng cho dự báo công nợ, doanh thu và phòng trống bằng nhà cung cấp mặc định. Ghi trạng thái nghiên cứu/chưa triển khai nếu nhóm giữ phạm vi đó. [Đăng ký mô hình](../../../src/ai/register.mjs) · [Khai báo điểm mở rộng](../../../src/backend/extensions.mjs) |

**Gợi ý cho năm thành viên khi thử tay.** Dũng có thể bắt đầu từ UNIT-03. Lâm thử UNIT-01 ở bản nháp trước khi phát hành, rồi thử UNIT-02 bằng hai vai. Quốc đối chiếu từng bước trả phòng với trạng thái hợp đồng và biên bản cuối cùng. Quang đối chiếu số dư, biên nhận và tổng thực thu sau khi một khoản thanh toán được phân bổ. Huy thử tạo phiếu sửa chữa ở vai thuê, xử lý ở vai chủ, rồi quay lại vai thuê để kiểm tra phản hồi và trạng thái sau khi tải lại. Ba việc sau là các luồng cần bằng chứng bổ sung.

PA5 yêu cầu ít nhất 80% độ phủ câu lệnh cho bộ unit và đo riêng bộ system. Trong bộ unit, nhóm có thể xem riêng số đo JS/TS và Python để xác định phần cần bổ sung. Tỷ lệ ca đạt và độ phủ chức năng theo use case là hai số liệu khác với độ phủ câu lệnh. Chưa có bảng xác nhận mọi use case đạt từ bộ này.

Từ 26/12, nhóm kiểm tra thêm ngưỡng 80% nhánh riêng cho JS/TS và Python. Vitest dùng lại các bài kiểm tra nghiệp vụ Node, D1 giả lập và các luồng API của bộ system bằng cách gọi trực tiếp bộ xử lý với SQLite riêng. Các lượt này có kiểm tra thành phần và tích hợp trong tiến trình. Khi báo cáo số lượng, không cộng lặp các ca dùng chung với Node hay system. Xem [báo cáo kiểm thử tự động PA5](../Testing/README.md) để đối chiếu kết quả phát hành.

## Bằng chứng xuất sau mỗi lần chạy

| Tệp | Cách đọc |
| --- | --- |
| [Ket-qua.md](Ket-qua.md) | Tóm tắt lượt đầy đủ gần nhất, tên các ca thất bại, số câu lệnh đã chạm trên tổng số. |
| `results.xml` | JUnit của JS/TS. Tìm theo tên ca để xem kỳ vọng, kết quả và vị trí assertion. |
| `python-results.json` | Kết quả từng phương thức Python, phiên bản Python và công cụ đo. |
| [coverage-summary.json](coverage/coverage-summary.json) và `coverage/lcov.info` | Số liệu JS/TS theo tệp và dòng. Mẫu số gồm cả mã thực thi trong src chưa được gọi. |
| `coverage/python.json` | Dòng và nhánh Python đã chạy hoặc còn thiếu theo tệp trong src/ai. |
