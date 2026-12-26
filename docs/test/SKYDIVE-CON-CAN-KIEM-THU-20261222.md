# Trozy · Bàn giao cho Sky kiểm thử tiếp

## Lời nhắn có thể gửi nguyên văn cho Sky

> Sky, hãy tiếp tục kiểm thử thủ công trên web Trozy theo tệp này. Đọc “Điểm dừng” trước. Ưu tiên làm xong phòng 101 trên bản sao local, sau đó thử lại 9 nhóm lỗi, chạy các mã còn thiếu và bổ sung các nhánh chưa thử. Thao tác qua giao diện với đúng vai trò. Sau mỗi lượt, ghi bằng chứng và cập nhật điểm dừng ngay trong tệp này. Nếu vướng một ca, ghi rõ lý do và tiếp tục các ca độc lập. Giữ nguyên mã nguồn, dữ liệu gốc và tài khoản của nhóm. Báo lại các lỗi tái hiện được, ca bị chặn và bước kế tiếp.

## Điểm dừng

- **Lần cuối Sky ghi kết quả** ngày 20/12/2026. Đang dở quyết toán phòng 101, cơ sở An Nhiên, hợp đồng `contract_01`. Bản sửa 22/12 đã được kiểm tra riêng tại máy. Sky cần xác nhận lại trên giao diện.
- **Bước tiếp theo** mở nháp tháng 12/2026 và kiểm tra tổng 3.988.000đ. Chưa thu tháng 01 và 02/2027. Hóa đơn cuối tháng 04/2027 đã thu đủ.
- **Theo dõi lượt chạy** ghi ngày, môi trường, bản dựng, thư mục bản sao, mã ca cuối, ca bị chặn và bước kế tiếp vào mục này. Nếu tiếp tục một lượt đang chạy, dùng lại đúng bản sao. Trước khi thu hoặc hoàn, kiểm tra số dư và biên nhận để tránh ghi lặp.

## Chọn đúng môi trường

| Mục đích | Cách vào |
| --- | --- |
| Tiếp tục đúng dữ liệu Sky | Mở bản sao SQLite của ngày 20/12 trên máy theo hướng dẫn cuối tệp. Chọn nút **Chủ trọ** hoặc **Người thuê** trong mục tài khoản mẫu rồi bấm **Đăng nhập**. Mở hai hồ sơ trình duyệt riêng hoặc một cửa sổ thường và một cửa sổ ẩn danh. |
| Kiểm thử nhóm PA5 | Dùng [web nhóm](https://trozy.nhom11.workers.dev) và `Tai-khoan.txt` trong đúng gói ZIP cá nhân được cấp. Các phòng cùng mã của mỗi người có dữ liệu riêng. Dùng bộ này khi được phân công thử trên web nhóm. |
| Phân biệt nhanh | `/api/health` của bản Sky trả `database=sqlite`. Web nhóm trả `database=d1`. Các tài khoản PA5 và Sprint 5 không có trong SQLite demo. Kiểm tra phiên bản trước khi kết luận lỗi đã sửa trên web công khai. |

Giữ riêng tệp đăng nhập, mật khẩu, mã OTP, khóa dữ liệu, cookie và bản sao SQLite. Dùng tiền, chứng từ và thông tin giả lập cho mọi nghiệp vụ. Không chuyển tiền thật, không phát thông báo ra ngoài nhóm thử và không ghi đè tài liệu của người khác.

## Thứ tự kiểm thử

- [ ] **Lượt 1 · 3 UC đang dở** — UC22, UC41, UC52. Hoàn tất luồng 101 bên dưới.
- [ ] **Lượt 2 · 9 nhóm đã sửa** — kiểm tra lại theo bảng hồi quy. Tách riêng hồ sơ cho ca đổi giá và nhận phòng trùng.
- [ ] **Lượt 3 · 10 UC về tiền, điện nước và hợp đồng** — UC23, UC24, UC28, UC29, UC30, UC31, UC35, UC36, UC38, UC43.
- [ ] **Lượt 4 · 16 UC về tài khoản, cơ sở và cư trú** — UC01, UC02, UC04, UC05, UC06, UC07, UC08, UC09, UC10, UC11, UC13, UC15, UC16, UC17, UC18, UC19. Dùng tài khoản thử riêng cho đổi mật khẩu, đăng xuất mọi thiết bị hoặc thay liên kết.
- [ ] **Lượt 5 · 5 UC về thông báo và trợ lý** — UC53, UC54, UC71, UC72, UC73. Kiểm tra người nhận, giới hạn dữ liệu theo vai trò và xác nhận trước khi gửi.
- [ ] **Lượt 6 · 38 UC đã có thao tác** — bổ sung các nhánh còn thiếu theo bảng bên dưới. Tận dụng kết quả của lượt 2 khi điều kiện và kỳ vọng trùng nhau.

Lượt 1, 3, 4 và 5 bao gồm **34 UC khác nhau**. Lượt 2 kiểm tra các thay đổi cắt ngang nhiều UC. UC64 là phần tùy chọn.

## Căn cứ phân loại

Đối chiếu ngày 22/12/2026 theo [nhật ký Sky ngày 20/12](SKYDIVE-TEST-PROGRESS-2026-12-20.md), các bản xuất demo trong `tmp/skydive-uc67*.json` và ma trận PA5 cũ ở B6:G78 (xem [đối chiếu hiện hành](../../pa/PA5/Thu-tay/Doi-chieu-UC.md)). Chỉ xét thao tác thủ công có bằng chứng của Sky. Không tính kết quả tự động, lượt thử cá nhân của nhóm hay [lượt đối chứng sau sửa](KHAC-PHUC-SKYDIVE-20261222.md) vào phần Sky đã thử.

**Trong 72 UC phát hành, 25 UC chưa có bằng chứng thử riêng, 6 UC mới có dấu vết liên quan và 41 UC có thao tác trực tiếp.** Trong 41 UC này, 3 UC thuộc luồng trả phòng cần làm tiếp. Mỗi UC chỉ xuất hiện một lần trong bảng. Chưa có bằng chứng không đồng nghĩa với chưa từng thao tác. Sổ PA5 còn ghi Not Run cho 451 ca, nhật ký không đánh dấu từng mã TC nên chưa thể kết luận số ca Sky đã đạt.

## Nên tiếp tục từ phòng 101

1. Đối chiếu đúng cơ sở và phòng. Kiểm tra nháp 12/2026 hiển thị chỉ số từ 1.362 đến 1.400 kWh, nước từ 120 đến 125 m³. Xem trước rồi phát hành đúng **3.988.000đ**. Không mở khóa hoặc sửa chỉ số để vượt cảnh báo.
2. Kiểm tra hệ thống vẫn chặn quyết toán khi còn nợ. Thử lập kỳ 05/2027 sau khi chốt trả phòng ngày 30/04/2027, phải bị chặn cho lượt thuê cũ.
3. Ghi thu mô phỏng riêng cho tháng 12/2026 và hai hóa đơn 01–02/2027 mỗi kỳ 4.080.000đ. Tổng phải thu sau khi phát hành nháp là **12.148.000đ** nếu đúng mốc gốc. Kiểm tra từng biên nhận, công nợ và dòng sổ. Không thu lại tháng 04/2027 hoặc HD-10-101.
4. Thử đề nghị khấu trừ 80.000đ từ cọc 3.500.000đ có minh chứng. Kiểm tra phía thuê phản hồi, chủ điều chỉnh nếu cần và hai bên đồng ý. Nếu giữ mức 80.000đ, hoàn thử **3.420.000đ**. Kiểm tra không hoàn hai lần, hợp đồng kết thúc, phòng về trống và người thuê chỉ xem được lịch sử thuộc quyền của mình.
5. Trên hồ sơ khác, thử khoản vượt cọc, tiền hoàn bằng 0 và phòng cần bảo trì. Nếu một ca kẹt, giữ bằng chứng, ghi thông báo chính xác và tiếp tục ca độc lập.

## Kiểm tra lại 9 nhóm đã sửa trên bản local

| Xong | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| ☐ | Nhận lại cùng một lượt thuê đã có xác nhận hai bên | Chặn biên bản trùng. Với hồ sơ cũ đã có hai biên bản, nháp 12/2026 dùng 1.362 kWh và 120 m³ làm chỉ số đầu, vẫn phát hành đúng tổng. |
| ☐ | Sau khi hai bên chốt trả 30/04/2027, thử lập riêng và lập theo lô kỳ 05 | Không tạo, lưu hay phát hành được hóa đơn thường cho lượt thuê này. Kiểm tra trước khi đóng hợp đồng để thấy đúng tình huống ban đầu. |
| ☐ | Trên hồ sơ riêng, tạo nháp trước khi tăng giá thuê từ 3.500.000đ lên 3.600.000đ | Nháp lệch giá phải được đối chiếu. Có thể dùng giá phụ lục hoặc xác nhận giữ mức thỏa thuận. Chênh lệch đúng 100.000đ nếu các dòng khác giữ nguyên. Đừng sửa hóa đơn 01/2027 đã phát hành của 101 để thử lại. |
| ☐ | In báo cáo 01/01–20/12/2026 theo chiều dọc, khổ A4 và Letter | Đủ 7 cột, kể cả Chi phí và Dòng tiền ròng. Không bị cắt hay in thanh cuộn. |
| ☐ | Tải lại XLSX báo cáo, mẫu phòng, mẫu người thuê và sổ thu chi | Mở được tệp. Đối chiếu cùng bộ lọc với CSV hoặc giao diện. Kiểm tra đủ hai trang tính của sổ và số 0 đầu điện thoại mẫu. Ghi tên phần mềm đã dùng. |
| ☐ | Tải lại PDF hóa đơn HD-10-301 phiên bản 2 | Đọc được thay đổi từ 5.571.500đ đến 5.671.500đ, không có ô vuông. |
| ☐ | Thử nhập sai rồi sửa ở cọc, xe, tiện ích, tài liệu. Cuộn dọc ở ô cọc, giá thuê và tiền nhận | Lỗi cũ biến mất khi sửa, chọn tệp khác hoặc mở lại. Cuộn dọc không làm đổi số. |
| ☐ | Đổi tình trạng tài sản và mở lịch sử | Nhãn trước và sau bằng tiếng Việt, kể cả trạng thái hư hỏng. |
| ☐ | So danh sách với chi tiết biên bản ở từng bước xác nhận | Hai nơi cùng ghi **Bản nháp**, **Chờ người thuê xác nhận** hoặc **Đã xác nhận hai bên** theo đúng bước. |

## 25 UC chưa thấy Sky kiểm thử riêng

| Mã UC | Nhóm | Những gì Sky đã ghi và việc còn cần thử |
| --- | --- | --- |
| UC01, UC02, UC04, UC05, UC06, UC07 | Tài khoản | Đăng ký, xác minh email và OTP, đăng xuất một phiên hoặc toàn bộ thiết bị, đổi và quên mật khẩu, sửa hồ sơ, tùy chọn nhận tin. Sky đã đăng nhập và đổi vai, chưa ghi thử mất quyền truy cập sau đăng xuất. |
| UC08, UC13 | Cơ sở và phòng | Tạo, sửa, ngừng sử dụng cơ sở hoặc khu nhà. Chuyển trạng thái phòng, kể cả phòng có người ở cần bảo trì. |
| UC15, UC16, UC17, UC18, UC19 | Người thuê | Tạo và sửa hồ sơ, đọc hợp đồng bằng OCR, thêm người ở hoặc chuyển phòng, mời và liên kết tài khoản, gửi yêu cầu cập nhật thông tin. Dùng tài khoản mẫu đã liên kết chưa chứng minh các bước này. |
| UC23, UC24 | Hợp đồng | Lọc hợp đồng sắp hết hạn, gửi nhắc. Người thuê mở, tải PDF và xác nhận đúng phiên bản hợp đồng hoặc phụ lục. |
| UC28 | OCR công tơ | Thử ảnh rõ, mờ, thiếu số và trường hợp không nhận dạng được. Người thuê chỉ gửi ảnh, chủ trọ kiểm tra ảnh gốc và quyết định số chốt. |
| UC30 | Dịch vụ | Thêm, sửa giá, ngừng dịch vụ, chọn phạm vi, thêm phụ thu hoặc giảm trừ. |
| UC35, UC36, UC43 | Hóa đơn, VietQR và sổ thu chi | Người thuê yêu cầu rà soát hóa đơn. Chủ trọ cấu hình tài khoản nhận và kiểm tra mã QR theo số còn nợ. Lọc sổ thu chi theo tháng và danh mục, xuất Excel hoặc in PDF. Báo cáo tổng hợp UC62 là màn hình khác. |
| UC53, UC54 | Thông báo | Chủ trọ chủ động gửi theo phòng hoặc cơ sở. Kiểm tra nhắc hạn theo lịch, tránh gửi lặp và tôn trọng tùy chọn email. |
| UC71, UC72, UC73 | Trợ lý AI | Hỏi đáp và giải thích hóa đơn, truy vấn đúng phạm vi từng vai trò, soạn nháp thông báo rồi thử hủy và duyệt gửi trong môi trường thử. Gợi ý loại phiếu sửa chữa thuộc UC46. |

## 6 UC mới có bằng chứng gián tiếp

| Mã UC | Nhóm | Những gì Sky đã ghi và việc còn cần thử |
| --- | --- | --- |
| UC09, UC10, UC11 | Cấu hình và tổng quan cơ sở | Sky thử ngày thu 32, xem số phòng trong báo cáo và mở nội quy chia sẻ. Cần kiểm tra lưu cấu hình từng cơ sở, tổng quan phòng theo trạng thái, thông tin và nội quy theo hợp đồng của người thuê. |
| UC29, UC31 | Màn hình dành cho người thuê | Sky đã xem thống kê tiêu thụ và các khoản trên hóa đơn. Cần kiểm riêng màn hình điện nước theo kỳ và danh sách dịch vụ, đơn giá, số lượng, lịch sử giá. |
| UC38 | Công nợ | Đã đối chiếu số nợ giảm sau xác nhận thu. Cần mở danh sách công nợ, lọc, gửi nhắc cho phòng còn nợ và kiểm tra lịch sử nhắc. |

## 3 UC thuộc luồng trả phòng còn dở

| Mã UC | Nhóm | Những gì Sky đã ghi và việc còn cần thử |
| --- | --- | --- |
| UC22, UC41, UC52 | Chấm dứt, quyết toán và đóng lượt thuê | Sky đã duyệt yêu cầu trả, hai bên xác nhận bàn giao, đã thu hóa đơn cuối và thử trường hợp còn nợ bị chặn. Thiếu xác nhận phương án khấu trừ, hoàn cọc cuối, đóng hợp đồng và kiểm tra trạng thái phòng. |

## 38 UC còn lại đã có thao tác trực tiếp

| Mã UC | Nhóm | Những gì Sky đã ghi và việc còn cần thử |
| --- | --- | --- |
| UC03, UC12, UC14 | Đăng nhập và phòng | Đăng nhập đúng, sai, lọc phòng trống, tạo và tìm phòng. Còn sửa, ngừng phòng và lịch sử thuê. |
| UC20, UC21, UC25 | Hợp đồng | Đã thử chồng lịch, phụ lục, yêu cầu trả phòng. Bản xuất có phiếu move_out được xử lý. Còn gia hạn theo yêu cầu người thuê, rút đề nghị và thay đổi giá giữa tháng. |
| UC26, UC27, UC32, UC33, UC34 | Điện nước và hóa đơn | Đã đổi giá, nhập và chốt số, lập nháp, điều chỉnh, phát hành và tải PDF. Còn thay công tơ, gửi lại ảnh, kiểm tra số theo người hoặc mức cố định và thử lại các nháp sau sửa. |
| UC37, UC39, UC40, UC42 | Ghi thu và cọc | Đã báo chuyển khoản, xác nhận, chặn mã trùng, thu dư, hoàn thử và thao tác sổ. Còn kiểm tra QR đến lịch sử biên nhận, gửi lặp đồng thời, từ chối hoặc hủy, PDF biên nhận và nhận cọc hợp lệ trên hồ sơ mới. |
| UC44, UC45, UC46, UC47, UC48, UC49 | Cổng thuê, sửa chữa và tài sản | Có nhắc việc, tạo phiếu, gợi ý phân loại, xử lý, đánh giá và lịch sử tài sản. Còn ảnh thật, chi phí khác 0, mở lại phiếu sửa chữa và trường hợp AI không trả kết quả. |
| UC50, UC51, UC55 | Bàn giao và nhận tin | Đã nhận phòng, trả phòng, phản hồi biên bản trả và xem thông báo. Còn phản hồi khi nhận phòng, ảnh, đổi lịch và trạng thái đọc riêng từng người. |
| UC56, UC57, UC58, UC59, UC60, UC61 | Hỗ trợ, tài liệu, xe và tiện ích | Đã gửi và mở lại phiếu hỗ trợ, thử phiên bản, tải tệp, kiểm một số quyền, phí xe và trùng lịch. Còn giới hạn tệp, quyền chéo phòng và nhiều người đặt cùng lúc. |
| UC62, UC63, UC65, UC66, UC67, UC68, UC69, UC70 | Báo cáo, dữ liệu và phân tích | Đã thử báo cáo, chi phí, cấu hình giá, nhập CSV và Excel, xuất JSON, nhật ký, thống kê và xử lý cảnh báo. Còn lọc đa cơ sở, mở Excel thật, nhập hồ sơ thuê, giới hạn dung lượng, yêu cầu xóa thông tin liên hệ và cảnh báo sai. |

## Phạm vi tùy chọn

| Mã UC | Nhóm | Những gì Sky đã ghi và việc còn cần thử |
| --- | --- | --- |
| UC64 | Nghiên cứu tùy chọn | Dự báo công nợ, doanh thu và phòng trống. Không tính vào 72 UC phát hành. |

## Giới hạn môi trường

Sky thử trên Node và SQLite demo. Cần kiểm riêng email và OTP thực, Worker D1/KV, thiết bị thật và độ chính xác OCR với ít nhất 100 ảnh độc lập. Không cần chuyển tiền thật để thử quy trình ghi nhận trên dữ liệu demo. Các giới hạn này không cộng thêm UC.

## Nhật ký để Sky cập nhật

Mỗi lần chạy ghi một dòng theo mã UC–TC trong PA5 nếu xác định được. Ca ngoài sổ dùng mã riêng và nêu UC liên quan. Ghi **Đạt** khi đã quan sát đủ kết quả và dữ liệu sau thao tác, **Lỗi** nếu sai kỳ vọng, **Bị chặn** nếu thiếu điều kiện và **Chưa chạy** nếu chưa thao tác. Đính kèm đường dẫn bằng chứng đã che dữ liệu riêng. Với lỗi, thêm các bước tái hiện, mức ảnh hưởng và trạng thái sau khi tải lại. Ghi lại mã hóa đơn, phiếu hoặc chứng từ để đối chiếu ở lượt kế tiếp.

| Ngày, bản và môi trường | Mã ca, vai trò, phòng, kỳ | Thao tác và kỳ vọng | Kết quả thực tế | Trạng thái và bằng chứng | Việc tiếp theo |
| --- | --- | --- | --- | --- | --- |
| _Điền khi chạy_ | | | | | |

Cuối buổi, tổng hợp số ca theo từng trạng thái, liệt kê lỗi còn mở, rồi cập nhật **Điểm dừng** ở đầu tệp. Không lấy số ca tự động hoặc trạng thái của cả module làm kết quả thủ công.

## Cách mở bản sao phòng 101 trên Windows

Mở PowerShell tại `D:\Trozy`, dùng Node 24 và bản `dist` đã sửa. **Lần đầu** giữ `resume = ''` để sao lưu bằng công cụ của dự án. Công cụ lấy cả thao tác đã ghi trong WAL, tránh mất dữ liệu cuối buổi nếu chỉ chép tệp `.sqlite`. Ghi lại tên thư mục mà lệnh in ra. **Lần sau** điền đúng tên thư mục đó vào `resume`, ví dụ `resume = 'sky-tiep-Ab1234'`. Nếu thiếu tệp hoặc sai trạng thái, dừng phần 101 và ghi lý do.

```powershell
@'
import {existsSync, mkdtempSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {projectDirectory} from './src/shared/project-paths.mjs';
const resume = '';
const source = 'tmp/skydive-20261220-0857.sqlite';
if (!existsSync('dist/index.html') || !projectDirectory('tmp')) throw Error('Kiểm tra thư mục dự án và bản dựng.');
if (resume && !/^sky-tiep-[a-zA-Z0-9_-]{6}$/.test(resume)) throw Error('Sai tên thư mục bản sao.');
const dir = resume ? 'tmp/' + resume : mkdtempSync('tmp/sky-tiep-');
if (!resume) {
  if (!existsSync(source) || !existsSync('tmp/.trozy-data-key')) throw Error('Thiếu bản gốc hoặc khóa.');
  const result = spawnSync(process.execPath, ['src/backend/backup.mjs', dir], {
    env: {...process.env, TROZY_DB_PATH: source}, stdio: 'inherit'
  });
  if (result.status !== 0) throw Error('Tạo bản sao không thành công.');
}
for (const file of ['trozy.sqlite', '.trozy-data-key', 'backup.json']) {
  const path = dir + '/' + file;
  if (!projectDirectory(path) || !existsSync(path)) throw Error('Kiểm tra lại bản sao trước khi chạy.');
}
console.log('Bản sao của lượt này', dir);
Object.assign(process.env, {
  TROZY_DB_PATH: dir + '/trozy.sqlite', TROZY_SEED_DEMO: 'false',
  TROZY_AI_ENABLED: 'false', TROZY_AI_AUTO_START: 'false',
  TROZY_METER_AUTOMATIC_ENABLED: 'false', TROZY_METER_READER_ENABLED: 'false',
  SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '',
  GEMINI_API_KEY: '', GEMINI_API_KEYS: '', TROZY_SECURE_COOKIES: 'false'
});
const {createApp} = await import('./src/backend/server.mjs');
const app = createApp();
app.server.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + app.server.address().port));
process.once('SIGINT', async () => { await app.close(); process.exit(0); });
'@ | node --input-type=module
```

Giữ cửa sổ PowerShell trong khi thử. Mở đúng địa chỉ vừa in. Kiểm tra `/api/health` trả `sqlite` và `local-outbox`. Bản này tắt gửi thư ra ngoài, AI trực tuyến và đọc tự động công tơ. Dùng hộp thư phát triển khi thử OTP cục bộ. Các nhánh cần nhà cung cấp thật hoặc bộ đọc ảnh phải đánh dấu riêng.

Dừng máy chủ bằng Ctrl+C. Giữ riêng bản sao trong khi còn cần tiếp tục lượt thử. Khi kết thúc, dọn riêng tệp tạm của lượt này sau khi đã lưu bằng chứng cần giữ. Giữ nguyên cơ sở dữ liệu và tệp minh chứng gốc của Sky.
