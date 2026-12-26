# Trozy · Đối chiếu đợt kiểm thử Skydive ngày 20/12/2026

Tài liệu này ghi nhận hiện trạng trước khi sửa. Xem [kết quả sửa và kiểm thử lại ngày 22/12](KHAC-PHUC-SKYDIVE-20261222.md) để biết hành vi hiện tại trên bản local.

Rà soát ngày 22/12/2026. [Nhật ký gốc của Sky](SKYDIVE-TEST-PROGRESS-2026-12-20.md) mô tả thao tác của chủ trọ và người thuê tại localhost trên Node và SQLite demo. **Ưu tiên kiểm tra trước khi dùng để thu tiền** là mốc công tơ sau bàn giao, giới hạn kỳ thu khi trả phòng và giá thuê ở nháp cũ.

## Sky đã thay đổi gì

- **Một thay đổi mã ứng dụng ở máy này.** So nội dung 132 tệp trong `src` với [bản phát hành 18/12](TROZY-RELEASE-20261218.md) tại `1ca2c03`, sau khi chuẩn hóa xuống dòng, chỉ [Field trong ui.tsx, dòng 57](../../src/frontend/ui.tsx#L57) khác. Cuộn dọc khi ô số đang được chọn sẽ làm ô mất tiêu điểm để tránh tăng hoặc giảm số. Sky ghi đã thử lại Giá thuê và Số tiền thực nhận. Bản dựng trong `dist` cũng có xử lý này.
- **Giới hạn của bản sửa.** Đã kiểm tra sự kiện trên React trong jsdom. Ô số của Field mất tiêu điểm khi cuộn dọc và vẫn gọi hàm xử lý được truyền vào. [FormDialog](../../src/frontend/pages/Tenancy.tsx#L43) dùng ô nhập riêng. Ô số tiền cọc vẫn giữ tiêu điểm trong cùng phép thử. Chưa có bằng chứng ô đó thực sự đổi số khi cuộn trên từng trình duyệt.
- **Không tìm thấy thay đổi mã máy chủ, Worker, kiểm thử, gói phụ thuộc hay cấu hình triển khai do đợt này.** Nhánh main cục bộ ở `66b9dae`, chậm 21 commit so với mốc origin/main hiện lưu. Các khác biệt cũ về tài liệu, lưu trữ và tệp dự án trong Git không thể quy hết cho Sky. Không thấy commit mới của Sky hoặc bằng chứng triển khai bản sửa lên web công khai trong hồ sơ đã kiểm tra.
- **Có thay đổi dữ liệu demo.** Sky dùng `tmp/skydive-20261220-0857.sqlite`, tạo dữ liệu thử, cập nhật giá, ghi thu, hoàn tiền, bàn giao và xuất tệp trong `tmp`. Bản xuất cuối còn 11 phòng tại cơ sở thử, các hóa đơn, phiên bản giá và dấu vết giao dịch thử. Không thấy tệp trong `data/` được ghi mới từ 19/12. Phạm vi xác minh chỉ gồm bản làm việc và bằng chứng ở máy này. Không kiểm tra cơ sở dữ liệu công khai hay tài khoản ngân hàng.

## Các trường hợp cần ưu tiên

### 1. UC50, UC32–33, UC41 và UC52 · Biên bản nhận phòng mới chặn phát hành nháp cũ

**Sky gặp lỗi và đã khoanh vùng. Đối chiếu lại tái hiện được.** Phòng 101 đã có biên bản nhận ngày 01/07/2026 được cả hai bên xác nhận. Trong [dữ liệu mẫu](../../src/backend/seed.mjs#L16), hợp đồng lại chưa có trường `openingReadings`. Tháng 10 chốt 1.362 kWh và 120 m³. Tháng 12 dùng mốc này và chốt 1.400 kWh và 125 m³.

1. Mở nháp tháng 12 trước biên bản mới. Tổng 3.988.000đ và xem trước được.
2. Tạo thêm biên bản nhận phòng ngày 20/12 với chỉ số 1.400 và 125. Sau khi chỉ chủ xác nhận, phép thử độc lập vẫn xem được nháp.
3. Người thuê xác nhận. [Xử lý bàn giao](../../src/backend/domain.mjs#L1431) ghi mốc đầu kỳ mới. [Hàm chọn chỉ số](../../src/backend/domain.mjs#L261) ưu tiên mốc tháng 12 hơn kỳ tháng 10. Xem trước và [phát hành](../../src/backend/domain.mjs#L1076) đều trả 400 với thông báo “Chỉ số cũ phải khớp chỉ số chốt kỳ trước”.
4. Đối chứng trên bản sao trong RAM, chỉ bỏ mốc mới thì nháp lại xem được đúng tổng ban đầu. Nếu hợp đồng đã có mốc đầu kỳ từ biên bản khác, xác nhận thêm bị từ chối 409. Lỗi đã chứng minh ở hợp đồng thiếu mốc, chưa thể suy rộng cho mọi hợp đồng.

**Hệ quả.** [Quyết toán](../../src/backend/domain.mjs#L691) còn bị chặn bởi nháp tháng 12 và hai hóa đơn tháng 01, 02/2027 đã phát hành nhưng mỗi hóa đơn còn thiếu 4.080.000đ. Hóa đơn cuối 04/2027 đã thu đủ. Khoản hư hỏng thử 80.000đ chưa đi hết quy trình quyết toán, hoàn cọc và đóng hợp đồng. Không sửa chỉ số đã chốt để bỏ qua cảnh báo.

### 2. UC22, UC32–33, UC51–52 · Lập riêng vẫn phát hành được hóa đơn sau tháng trả phòng

**Sky thấy phòng 101 không có trong danh sách lập theo lô. Kiểm tra bổ sung phát hiện bất nhất khi lập riêng.** Hai bên xác nhận trả ngày 30/04/2027 và đã tất toán hóa đơn cuối. Hợp đồng đang quyết toán, ngày hết hạn gốc 30/06/2027. Dữ liệu thử có chỉ số chốt tháng 5.

- [Tạo theo lô](../../src/backend/domain.mjs#L912) chỉ lấy hợp đồng đang hoạt động nên loại 101.
- Trong [Lập hóa đơn](../../src/frontend/pages/Core.tsx#L291), chọn 101 và 05/2027, xem trước rồi xác nhận. [Máy chủ](../../src/backend/domain.mjs#L939) lấy hạn hợp đồng gốc khi trạng thái là `terminating`, chưa giới hạn theo ngày trả đã thỏa thuận. Biểu mẫu React nối với nghiệp vụ SQLite trong RAM phát hành được hóa đơn thường **4.080.000đ**, trong đó 3.600.000đ tiền thuê. Đây là rủi ro ghi công nợ sai kỳ. Sky chưa phát hành hóa đơn tháng 5 cho phòng 101 trong dữ liệu đã xuất. Không có giao dịch tiền thật trong phép thử.

### 3. UC20–25, UC32–33 · Nháp cũ có thể giữ giá thuê thấp hơn phụ lục

**Sky đã chỉnh tay trước khi phát hành.** Nháp 01/2027 có sẵn giữ 3.500.000đ sau phụ lục hiệu lực 01/01 nâng giá lên 3.600.000đ. [Mở nháp](../../src/frontend/pages/Core.tsx#L298) lấy lại giá cũ và [máy chủ](../../src/backend/domain.mjs#L969) ưu tiên giá gửi lên. Khi thử giữ nguyên nháp trong RAM, xem trước và phát hành được tổng 3.980.000đ. Tính mới cùng kỳ cho tổng 4.080.000đ.

Chênh lệch **100.000đ** là rủi ro khi không phát hiện nháp cũ. Hóa đơn Sky thực sự phát hành đã đúng 4.080.000đ. Cần thống nhất khi nào phải nhắc đối chiếu giá và khi nào được giữ giá đã thỏa thuận riêng.

## Báo cáo, tệp và giao diện

| Phạm vi | Kết quả đối chiếu | Ảnh hưởng và cách xử lý tạm |
| --- | --- | --- |
| UC62 · In báo cáo | Sky thấy lỗi trong VS Code và xem trước Chrome. Mở lại PDF dọc thấy bảng “Hiệu quả theo cơ sở” dừng ở Công nợ, có thanh cuộn tĩnh. [CSS in](../../src/frontend/styles.css#L679) chưa xử lý bảng rộng như chế độ màn hình. | Bảng thiếu Chi phí và Dòng tiền ròng. Hai thẻ tổng vẫn hiện. Khổ ngang đã hiện đủ cột trong xem trước của Sky, ghi chú sang trang 2. CSV có đủ các cột. |
| UC62, UC66 · XLSX | **Kiểm tra bổ sung.** Sky đã xuất báo cáo và nhập lại mẫu phòng qua web. ExcelJS đọc được hai tệp, nhưng trình đọc Open XML từ chối vì [bộ xuất](../../src/frontend/simple-xlsx.ts#L32) dùng `styles.xml` và `worksheet.xml` thay cho `styles+xml` và `worksheet+xml` trong ContentType. | Đổi đúng hai khai báo trên bản sao RAM thì cả hai tệp mở được bằng trình đọc này. Cả 16 ô tiêu đề và dữ liệu của báo cáo khớp CSV. Chưa thử Microsoft Excel. Sổ thu chi UC43 dùng chung bộ xuất, chưa trực tiếp thử tệp đó. |
| UC34 · PDF hóa đơn | Sky thấy ô vuông trên HD-10-301 v2. Dựng lại bằng Poppler cũng thấy. [Dòng điều chỉnh](../../src/backend/business-documents.mjs#L56) dùng mũi tên mà phông Roboto thường đi kèm PDF thiếu ký tự. | Hai giá trị 5.571.500đ và 5.671.500đ vẫn đọc được. Lỗi ký tự phân cách. |
| Cọc, xe, tiện ích, tài liệu | Sky thấy thông báo lỗi cũ sau khi sửa dữ liệu. Đã tái hiện ở ô cọc với phản hồi lỗi mô phỏng và khi đóng, mở lại biểu mẫu tài liệu. [FormDialog](../../src/frontend/pages/Tenancy.tsx#L19) và [useTask](../../src/frontend/pages/Operations.tsx#L25) xóa lỗi khi gửi lại. | Người dùng có thể tưởng dữ liệu đang nhập vẫn sai. Ca chọn lại tệp TXT của Sky lưu được. |
| UC49 · Tài sản | [Lịch sử](../../src/frontend/pages/Operations.tsx#L86) hiện `good → broken`, đã đối chiếu trên React. | Danh sách chính vẫn hiện “Hư hỏng”. Phạm vi lỗi là nhãn trong lịch sử. |
| UC50–51 · Bàn giao | [Danh sách](../../src/frontend/pages/Tenancy.tsx#L459) ghi “Chờ xác nhận” cho bản nháp, [chi tiết](../../src/frontend/pages/Tenancy.tsx#L464) ghi “Bản nháp”. Phòng 102 mới có chủ xác nhận đã hiện “Đã xác nhận” trên danh sách. | Khó phân biệt ai còn phải xác nhận. Chi tiết vẫn ghi riêng xác nhận của người thuê. |

## Phạm vi thực tế của đợt test

[Phạm vi dự án](../requirements/FEATURE-COVERAGE.md) có 23 module, 73 UC. [Phạm vi PA5](../../pa/PA5/Thu-tay/Doi-chieu-UC.md) có 451 mã ca cho 72 UC phát hành, UC64 là phần tùy chọn. Nhật ký Sky không đánh dấu kết quả theo từng mã ca. Bảng sau chỉ ghi phần có bằng chứng thủ công trong đợt 20/12. Một thao tác đi qua module chưa đủ để kết luận cả module đạt.

| Module | UC | Bằng chứng thủ công và giới hạn |
| --- | --- | --- |
| M01 · Tài khoản | 01–07 | Đăng nhập sai, chủ và thuê đăng nhập đúng. Chưa xác minh đầy đủ OTP và thư ngoài. |
| M02 · Cơ sở | 08–11 | Chủ độc lập không thấy dữ liệu chủ kia trong một số màn hình. Chưa thử trọn vòng đời cơ sở. |
| M03 · Phòng | 12–14 | Lọc phòng trống, nhập phòng và chặn trùng. Chưa đóng lượt thuê để kiểm trạng thái cuối. |
| M04 · Người thuê | 15–19 | Dùng tài khoản đã liên kết. Chưa có bằng chứng đầy đủ về tạo hồ sơ, chuyển phòng, mời liên kết. |
| M05 · Hợp đồng | 20–25 | Chặn kích hoạt chồng lịch, phụ lục, yêu cầu trả phòng. Còn rủi ro giá nháp và kỳ thu. |
| M06 · Công tơ | 26–29 | Chặn số giảm, chốt điện nước, đổi giá. Chưa nghiệm thu luồng ảnh và OCR độc lập. |
| M07 · Dịch vụ | 30–31 | Có quan sát dòng phí dịch vụ và xe trên hóa đơn. Chưa đủ ca quản lý dịch vụ và thay đổi phạm vi. |
| M08 · Hóa đơn | 32–35 | Nháp, phát hành, điều chỉnh, lịch sử và quyền tải PDF. Xem ba trường hợp ưu tiên. |
| M09 · Thu tiền | 36–39 | Báo chuyển khoản, xác nhận, trả dư, hoàn tiền, chặn mã trùng. Chưa thử chuyển thật, hủy và gửi đồng thời trong đợt thủ công. |
| M10 · Cọc | 40–41 | Chặn vượt cọc, hoàn thử 100.000đ. Quyết toán cuối còn dở. |
| M11 · Thu chi | 42–43 | Thêm, sửa, xóa khoản chi, đối chiếu một bút toán do xác nhận tiền. |
| M12 · Cổng thuê | 44 | Có nhắc việc, xem hóa đơn và bàn giao của phòng mình. |
| M13 · Sửa chữa | 45–48 | Tạo, tiếp nhận, hoàn tất, đánh giá. Chưa đủ nhánh từ chối, ảnh và chi phí thực. |
| M14 · Tài sản | 49 | Tạo, đổi tình trạng, xem lịch sử. Còn nhãn tiếng Anh. |
| M15 · Bàn giao | 50–52 | Nhận, trả, phản hồi, xác nhận lại, minh chứng, hóa đơn cuối. Chưa hoàn tất đóng lượt thuê. Theo đối chiếu PA3 của Sky, UC50 không yêu cầu cụ thể định dạng PDF. |
| M16 · Thông báo | 53–55 | Nhận được một số thông báo và cảnh báo. Chưa kiểm toàn bộ lịch, kênh và tùy chọn. |
| M17 · Hỗ trợ | 56–57 | Gửi, đính kèm, trả lời, giải quyết và mở lại giữ trao đổi. |
| M18 · Tài liệu | 58–59 | Phiên bản, tệp theo phòng và chặn tải tệp riêng. Ba bản tải TXT đã đối chiếu giống tệp thử. |
| M19 · Xe, tiện ích | 60–61 | Trùng biển, xác nhận phí, ngừng tính phí theo kỳ, trùng lịch, hủy và đặt lại. |
| M20 · Báo cáo | 62–64 | Đối chiếu một kỳ, lọc chi phí người thuê. Lỗi PDF dọc và XLSX nêu trên. UC64 tùy chọn. |
| M21 · Quản trị dữ liệu | 65–68 | Đổi và khôi phục giá, nhập Excel và CSV hỗn hợp, xuất JSON, xem nhật ký. Bỏ lịch đặt loại mảng bookings nhưng nhật ký còn tham chiếu. Chưa thử khôi phục toàn bộ. |
| M22 · Phân tích | 69–70 | Xem lịch sử, cảnh báo hai phía và đánh dấu đã kiểm tra. [Quy tắc lọc](../../src/ai/anomalies.mjs#L26) loại tháng 12 do thiếu tháng 11. Đã tính lại đúng 5 kỳ, mốc 89 kWh. Chưa có căn cứ gọi đây là lỗi. |
| M23 · Trợ lý | 71–73 | Chưa thấy ca thủ công cho hỏi đáp, giải thích hóa đơn hoặc soạn nháp thông báo bằng trợ lý trong nhật ký. |

**Tách riêng tự động.** Bốn nhóm kết quả trong `tmp/pa-audit15` gồm accounts (21), operations (25), property (25) và rent (37). Cả 108 mã ca thuộc 37 UC đều ghi Pass trên HTTP Node và SQLite cô lập. Log `run-ui.log` báo thiếu Playwright trước khi chạy UI. Các tệp này có thời gian trước thay đổi Field. Sau sửa, Sky ghi 319/319 kiểm thử Node đạt và build thành công. Đây là các bộ khác nhau, không cộng thành số ca thủ công. Kết quả bản 18/12 cũng thuộc đợt khác.

## Bằng chứng và cách tái kiểm

- Dùng bản xuất trước và sau trong `tmp/skydive-uc67.json`, `tmp/skydive-uc67-after.json` và `tmp/skydive-uc67-no-bookings.json`. Nạp bản sao vào SQLite trong bộ nhớ, gọi nghiệp vụ hiện tại và biểu mẫu React trong jsdom. Tái hiện thêm lỗi bàn giao trên dữ liệu mẫu mới. Không ghi vào SQLite hay tệp xuất của Sky.
- Đã xem ảnh kết xuất từ `tmp/skydive-bao-cao-2026.pdf` và `tmp/Hoa-don-HD-10-301-v2.pdf`. Đối chiếu báo cáo CSV, XLSX ngày 01/01–20/12/2026 và mẫu `trozy-mau-rooms.xlsx`. Các tệp trong `tmp` là bằng chứng cục bộ, không đi kèm Git.
- Ưu tiên thử lại ba ca tiền ở trên với hồ sơ riêng. Sau đó kiểm tra báo cáo dọc, XLSX trên Excel thật, thông báo lỗi sau khi đổi dữ liệu, xác nhận hai bên và toàn bộ luồng trả phòng. Cần đợt riêng cho Worker D1/KV, email, thiết bị thật, kiểm định OCR trên ít nhất 100 ảnh độc lập và đối chiếu thanh toán thực tế.
