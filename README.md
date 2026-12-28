# Trozy — Smart Rental Management System

Trozy là ứng dụng web quản lý nhà trọ của **Nhóm 11**, môn **Nhập môn Công nghệ phần mềm — 24C01**. Chủ trọ quản lý cơ sở, phòng, hợp đồng, điện nước và thu chi. Người thuê xem thông tin phòng, gửi ảnh công tơ, báo thanh toán và theo dõi yêu cầu ngay trên web.

| Nội dung | Địa chỉ và tình trạng ngày 28/12/2026 |
| --- | --- |
| Demo PA5 | [Mở Trozy trên Cloudflare](https://trozy.nhom11.workers.dev). Demo chạy mã nguồn `4e9cfd0`, phát hành ngày 28/12/2026. |
| Mã nguồn | [Kho GitHub](https://github.com/TVinhQuang/Trozy/tree/main). Nhánh `main` đã có các thay đổi ngày 28/12 từ [PR #7](https://github.com/TVinhQuang/Trozy/pull/7). Bản kiểm thử PA5 ngày 27/12 dựa trên `66b9dae` kèm thay đổi local. [Mã định danh bản đã thử](pa/PA5/Testing/Evidence/run-index.json) |
| Hồ sơ kiểm thử PA5 | [Test Plan](pa/PA5/Testing/Trozy_PA5_Test_Plan.docx) · [Test Cases](pa/PA5/Testing/Trozy_PA5_Test_Cases.xlsx) · [Test Report](pa/PA5/Testing/Trozy_PA5_Test_Report.xlsx) · [Auto Testing](pa/PA5/Testing/Trozy_PA5_Automated_Testing_Report.xlsx) |
| Phạm vi bản public | Bản PA5 hỗ trợ chọn ngân hàng, tự tra BIN và xem thử VietQR. [Kết quả kiểm tra sau phát hành](pa/PA5/Testing/Evidence/public-528d1d73.json). |
| Phạm vi theo đặc tả | [23 module và 73 use case](docs/requirements/FEATURE-COVERAGE.md), kèm mã nguồn, kiểm thử và điều kiện vận hành |
| Theo dõi công việc | [Jira của Nhóm 11](https://projectse-1.atlassian.net/welcome/software?projectId=10001) |

## Chức năng đang có

| Module | Chủ trọ và người thuê có thể làm gì |
| --- | --- |
| **M01 · Tài khoản** | Đăng ký, xác thực email, liên kết tài khoản người thuê bằng lời mời, cập nhật hồ sơ và tùy chọn thông báo, đổi mật khẩu hoặc khôi phục qua OTP email. Khi lượt thuê đã đóng và tất toán, tài khoản người thuê được tách khỏi hồ sơ cũ, giữ danh sách nơi đã ở và nhận được mã mời của chủ trọ mới. Dữ liệu được giới hạn theo vai trò, cơ sở và hồ sơ thuê. |
| **M02–M03 · Cơ sở và phòng** | Quản lý nhiều cơ sở, khu/dãy, nội quy, trạng thái và lịch sử phòng. Nhớ cơ sở đang chọn theo tài khoản, lọc danh sách phòng, xuất Excel và ghi nhận bảo trì khi phòng còn người ở. |
| **M04–M05 · Hồ sơ và hợp đồng** | Quản lý người đại diện và thành viên phòng, nhập tay số CCCD, mã hóa khi lưu và che khi hiển thị theo quyền. Lập hợp đồng nháp, kích hoạt lưu trú theo ngày, chuyển phòng có lịch sử, lập phụ lục đổi giá có ngày hiệu lực, tải PDF và ghi nhận đã đọc theo phiên bản. Chủ trọ hủy được hợp đồng đang chờ hiệu lực, kèm lý do, số cọc hoàn và số giữ lại. Người thuê gửi, theo dõi hoặc rút đề nghị gia hạn hay trả phòng. |
| **M06–M07 · Điện nước và dịch vụ** | Cấu hình giá theo công tơ, theo người hoặc cố định. Tách sản lượng theo từng thiết bị khi thay công tơ giữa kỳ. Người thuê gửi ảnh gốc, chủ trọ mở ảnh, xác minh từng loại và chốt kỳ. Phí dịch vụ áp dụng theo phòng hoặc hợp đồng và có lịch sử giá. |
| **M08–M09 · Hóa đơn, thanh toán và công nợ** | Từ ngày lập hóa đơn của cơ sở, hệ thống tự lập nháp cho phòng đủ dữ liệu và báo phòng còn thiếu. Chủ trọ cũng có thể tự lập nháp, kiểm tra dòng tiền, phát hành, điều chỉnh có lịch sử và tải PDF. Người thuê yêu cầu rà soát, dùng VietQR theo số còn nợ và báo đã chuyển khoản. Chủ trọ xác nhận tiền thực nhận, xử lý thu thiếu hoặc thu thừa, xuất biên nhận PDF, lọc công nợ theo kỳ và nhắc nhiều phòng trong một lần. |
| **M10–M11 · Cọc và thu chi** | Đối chiếu công nợ, khấu trừ hư hỏng có căn cứ và ghi chi khi hoàn cọc thực tế. Khoản hoàn cọc dùng để đối chiếu, không tính vào tổng chi. Điều chỉnh biên nhận cập nhật hóa đơn và sổ thu chi có lưu lịch sử. Sổ hỗ trợ lọc, tổng hợp theo tháng, xuất Excel và in hoặc lưu PDF qua trình duyệt. |
| **M12–M13 · Cổng người thuê và sửa chữa** | Xem phòng, hợp đồng, nội quy, dịch vụ, hóa đơn và biên nhận. Gửi phiếu sửa chữa kèm minh chứng rồi theo dõi, xác nhận kết quả, đánh giá hoặc phản hồi. Chủ trọ xem gợi ý phân loại sau khi phiếu đã được lưu. |
| **M14–M15 · Tài sản và bàn giao** | Quản lý tài sản theo phòng. Biên bản nhận và trả phòng lưu tình trạng, chỉ số và danh sách tài sản tại thời điểm lập. Hai bên đối chiếu hư hỏng và quyết toán trước khi đóng lượt thuê. |
| **M16–M17 · Thông báo và hỗ trợ** | Gửi thông báo theo cơ sở hoặc phòng, nhận nhắc theo hạn và xem trạng thái gửi. Khi một bên xác nhận hoặc thay đổi việc liên quan đến bên kia, thông báo nổi hiện 7 giây trên màn hình đang mở của người nhận. Mọi thông báo mới được gửi kèm email theo tùy chọn của người nhận. Người thuê mở phiếu hỗ trợ, chủ trọ phản hồi, từ chối hoặc mở lại kèm lý do và hai bên theo dõi theo quyền. Gửi email cần cấu hình dịch vụ của môi trường. |
| **M18–M19 · Tài liệu, phương tiện và tiện ích** | Tra cứu nội quy và tài liệu theo phiên bản, tải tài liệu đúng phạm vi phòng hoặc hợp đồng, xác nhận phương tiện trước khi tính phí và đặt tiện ích theo sức chứa và giờ mở cửa. |
| **M20–M21 · Báo cáo và dữ liệu** | Xem tổng quan theo cơ sở và chi phí cá nhân theo kỳ. Thiết lập mặc định theo cơ sở, xem trước khi nhập Excel/CSV, xuất hoặc sao lưu bản ghi JSON theo phạm vi. Có nhật ký nghiệp vụ và nhật ký truy cập riêng, cùng quy trình UC67 cho yêu cầu xóa dữ liệu hoặc nhận bản sao. |
| **M22–M23 · Phân tích và trợ lý** | So sánh tiêu thụ điện nước, xem và rà soát cảnh báo. Trợ lý trả lời theo dữ liệu được cấp quyền, giải thích hóa đơn và soạn nháp thông báo để người dùng kiểm tra trước khi gửi. |

Luồng chính đi từ thiết lập cơ sở và phòng, tiếp nhận người thuê, lập hợp đồng và ghi cọc đến xác minh chỉ số, lập hóa đơn, xác nhận thu tiền, bàn giao và quyết toán. [Bảng đối chiếu chức năng](docs/requirements/FEATURE-COVERAGE.md)

### UC67 — Xuất, sao lưu, xóa và nhận bản sao dữ liệu

- Chủ trọ chọn cơ sở và loại bản ghi, xem trước rồi xuất JSON. JSON chứa tham chiếu tệp, ảnh và tài liệu vẫn được lưu ở kho tệp riêng.
- Người thuê có tài khoản liên kết gửi yêu cầu của mình trong **Tài khoản** và xem kết quả từng trường. Với người gửi bên ngoài hoặc thành viên chưa có tài khoản, chủ trọ chọn đúng hồ sơ, ghi nhận việc đối chiếu danh tính và quyền đại diện nếu có.
- Với yêu cầu nhận bản sao, chủ trọ ghi nhận người yêu cầu, đối chiếu danh tính, xem trước rồi tải tệp JSON trong 24 giờ. Tệp chỉ gồm dữ liệu người đó được phép xem, không có thông tin người ở cùng.
- Phạm vi xóa là **số điện thoại và email liên hệ trong hồ sơ thuê**. Trozy xét từng trường khi người đó đã rời phòng, đã tất toán nghĩa vụ và trường liên hệ đã hết mục đích sử dụng cho yêu cầu đang xử lý. Email đăng nhập, hợp đồng, hóa đơn, biên nhận, cọc, bàn giao, minh chứng và nhật ký được giữ cùng lý do.
- Chủ trọ xem trước kết quả, xác nhận rồi máy chủ kiểm tra lại điều kiện trong giao dịch. Có thể xử lý một phần, giữ dữ liệu, hủy hoặc từ chối. Nhật ký lưu người xử lý và kết quả. Với người gửi bên ngoài, chủ trọ có thể tải phiếu kết quả để giao trực tiếp và ghi nhận đã giao. [Quyết định UC67](docs/requirements/FEATURE-COVERAGE.md#uc67--quyết-định-ngày-27112026) · [Kiểm thử UC67](tests/privacy-requests.test.mjs)

## Bản demo trên Cloudflare

Bản demo PA5 dùng **Cloudflare Workers** cho API và giao diện, **D1** cho dữ liệu nghiệp vụ, **Workers KV** cho tệp riêng tư. Ảnh công tơ giới hạn 5 MiB mỗi ảnh và được giữ một tháng. Bản ghi xác minh và hóa đơn lưu ở D1. Worker nhắc hạn và lập hóa đơn nháp mỗi 15 phút, gửi thư đang chờ mỗi giờ. Trang đăng nhập cho phép bắt đầu đăng ký chủ trọ qua email. Ngày 27/12/2026, API health xác nhận D1 hoạt động và bản demo có cấu hình gửi thư. [Mở Trozy](https://trozy.nhom11.workers.dev) · [Đăng ký chủ trọ](https://trozy.nhom11.workers.dev/?action=register-landlord) · [Hướng dẫn Cloudflare](docs/CLOUDFLARE.md)

### Cài Trozy trên điện thoại

Mở demo bằng **Safari trên iPhone** hoặc **Chrome trên Android**. Sau khi đăng nhập, làm theo bảng **Thêm Trozy vào màn hình chính**. Có thể mở lại hướng dẫn từ trang đăng nhập hoặc **Tài khoản của tôi**. PWA dùng mạng để tải dữ liệu và gửi ảnh công tơ.

### AI, OCR và các điều kiện vận hành

| Khả năng | Cloudflare | Node/SQLite trên máy |
| --- | --- | --- |
| **B01 · Trợ lý**, **B02 · Cảnh báo điện nước**, **B04 · Gợi ý phân loại sửa chữa** | Gemini diễn đạt câu trả lời theo quyền và đề xuất phân loại phiếu đã lưu. B02 tính bằng thống kê. Khi Gemini gián đoạn, B01/B04 dùng tra cứu và quy tắc. | Cùng bộ xử lý Gemini và cùng cơ chế dự phòng. |
| **B03 · Đọc công tơ** | Gemini Vision đề xuất chỉ số từ ảnh mới khi có khóa. Chủ trọ kiểm tra ảnh và xác nhận hoặc nhập tay. | Cùng quy trình Gemini Vision cho điện và nước. Không cần cài bộ đọc công tơ trên máy. |
| **UC16 · Hợp đồng giấy** | Trình duyệt đọc ảnh, sàng lọc CCCD và trang không rõ. Chủ trọ đồng ý gửi phần chữ hợp đồng đã lọc đến Gemini rồi đối chiếu và chọn trường điền vào bản nháp. Có thể nhập tay. | Cùng quy trình, dùng khóa Gemini trong môi trường Node. |

Đặt `GEMINI_API_KEY` trong Cloudflare Worker hoặc trong `.env` khi chạy Node. Với hợp đồng thật có dữ liệu cá nhân, dùng khóa của dự án Google Cloud đã bật thanh toán. [Cấu hình Gemini](docs/CLOUDFLARE.md#gemini) · [Điều khoản Gemini API](https://ai.google.dev/gemini-api/terms)

Người thuê chỉ gửi ảnh công tơ. Khi tính năng bật, máy chủ gửi ảnh mới tới Google Gemini. Chủ trọ đối chiếu ảnh gốc và xác nhận trước khi ghi chỉ số. Ảnh CCCD được quản lý bên ngoài Trozy. [Hướng dẫn và cấu hình công tơ](docs/METER-READER.md) · [Tích hợp AI](<docs/analysis and design/AI-INTEGRATION.md>)

**UC64/B05** về dự báo công nợ, doanh thu và phòng trống là đề tài nghiên cứu tùy chọn. VietQR cung cấp thông tin chuyển khoản và chủ trọ xác nhận khoản thu. Ký số hợp đồng, đối soát ngân hàng tự động và ứng dụng native nằm ngoài phạm vi phát hành hiện tại.

## Chạy trên máy

**[Kiểm thử PA5 theo phân công cá nhân](pa/PA5/Local/README.md)** · Dùng Node.js 24, chạy `npm ci`, `npm run build`, rồi `npm run pa5:local -- huy`. Thay `huy` bằng tên của bạn trong bảng phân công. Lệnh in đường dẫn phiếu và tệp tài khoản riêng, đồng thời chạy cả web và API trên máy bạn. Không cần ZIP.

### Chạy bản demo chung

Để kiểm tra [bản sửa F01–F05 ngày 26/12](docs/test/KHAC-PHUC-F01-F05-20261226.md), hãy dùng bản mới nhất trên nhánh `main` và địa chỉ máy cục bộ bên dưới. Nên dùng thư mục clone mới để thử với dữ liệu mẫu riêng. Mỗi máy có cơ sở dữ liệu riêng, nên khi kiểm tra giao nhận hóa đơn và thông báo, hãy mở hai hồ sơ trình duyệt cùng trỏ về một máy chủ Trozy. Dùng một hồ sơ cho chủ trọ và một hồ sơ cho người thuê.

Cần **Node.js 24 trở lên** và npm. Từ thư mục gốc của repo, chạy:

```powershell
npm ci
npm run dev
```

Mở `http://127.0.0.1:5173`. API mặc định chạy ở cổng `3001`, SQLite lưu trong `data/trozy.sqlite`. Khi dữ liệu người dùng đang trống và seed demo được bật, bản Node tạo các tài khoản mẫu dưới đây.

| Vai trò | Email | Mật khẩu mẫu trên máy |
| --- | --- | --- |
| Chủ trọ | `chu@trozy.vn` | `Trozy@2026` |
| Người thuê | `thue@trozy.vn` | `Trozy@2026` |
| Chủ trọ độc lập để kiểm tra phân quyền | `khac@trozy.vn` | `Trozy@2026` |

Chép `.env.example` thành `.env` khi cần cấu hình môi trường riêng. Có thể đặt `TROZY_DB_PATH` tới một tệp SQLite mới để thử với dữ liệu độc lập. Thư xác thực trên máy vào outbox cục bộ khi chưa thiết lập SMTP. Dependency, runtime, model, cache, tệp tạm và dữ liệu riêng của Trozy đặt trong thư mục dự án. [Cấu hình bản Node](docs/IMPLEMENTATION.md) · [Biến môi trường mẫu](.env.example)

Để chạy bản đã build, dừng tiến trình dev rồi dùng `npm run build` và `npm start`. Mở `http://127.0.0.1:3001`. Để chạy Worker bằng D1/KV mô phỏng hoặc phát hành lên Cloudflare, làm theo hướng dẫn riêng. [Hướng dẫn Worker](docs/CLOUDFLARE.md)

## Kiểm thử và phát hành

**Kiểm thử chức năng ngày 27/12/2026** đạt 457/457 ca, gồm 455 ca thuộc 72 use case phát hành và 2 ca vận hành. Có 453 ca được đối chiếu bằng công cụ và 4 ca do người dùng xác nhận trực tiếp.

**Kiểm thử tự động** ghi nhận 2.414 lượt đạt, gồm 1.240 lượt unit. Các bộ có chạy lặp. Tổng này được báo cáo riêng với 457 ca chức năng. Mỗi use case phát hành có ít nhất 5 kịch bản system. Bộ UI chạy 126 kịch bản trên mỗi trình duyệt và có mã đối chiếu cho 55/72 use case. [Cách đọc kết quả, phạm vi và minh chứng](pa/PA5/Testing/README.md).

**Kiểm tra mã nguồn ngày 28/12/2026** đạt 309 test Node và 1.250 test Vitest. CI đạt đủ bốn bước trên PR #7 và trên `main`. Kết quả này tách riêng khỏi số liệu PA5 ở trên.

[Báo cáo chính thức PA5, mục C.4 (PDF)](pa/PA5/Testing/Trozy_PA5_C4_Bao_cao_kiem_thu_tu_dong.pdf)


Chạy riêng bộ kiểm thử đơn vị PA5 bằng `npm run test:unit` tại thư mục gốc. Mỗi lần chạy đầy đủ cập nhật số ca đạt, ca lỗi và độ phủ mã nguồn. [Cách chạy và thử lại lỗi trên web](pa/PA5/Unit/README.md) · [Kết quả unit PA5](pa/PA5/Unit/Ket-qua.md)

**System test PA5** dùng `npm run test:system -- --archive --webkit` để chạy kịch bản HTTP, trình duyệt, hồi quy PA4 và đo độ phủ JS/TS. Lệnh cần Node 24, Playwright với Chromium hoặc Chrome và WebKit, Python có pypdf, thư mục `docs/test` và gói bằng chứng PA4. Xem [cấu hình và kết quả kiểm thử PA5](pa/PA5/Testing/README.md). Chạy `npm run test:system -- --current` khi chỉ cần các ca hiện hành trên Chromium hoặc Chrome. Chế độ này không tính độ phủ của bộ đầy đủ.

```powershell
npm test
npm run check:pages
npm run build
npm run cf:check
```

GitHub Actions chạy kiểm thử Node, render trang, build production và đóng gói thử Cloudflare Worker khi có PR hoặc push vào `main`. Build hiện có cảnh báo kích thước một số gói JavaScript. [Workflow CI](.github/workflows/ci.yml) · [Các lần chạy CI](https://github.com/TVinhQuang/Trozy/actions/workflows/ci.yml) · [Chỉ mục kiểm thử](docs/test/README.md)

Ngày 27/12/2026, [kiểm tra sau phát hành](pa/PA5/Testing/Evidence/public-528d1d73.json) đối chiếu thành công 29 tệp public với bản build. [API health](https://trozy.nhom11.workers.dev/api/health) xác nhận D1 hoạt động. Yêu cầu lấy dữ liệu khi chưa đăng nhập trả về 401. Người dùng đã xác nhận liên kết Gmail chỉ dùng được một lần, VietQR, Gemini Vision và cài PWA. Với ảnh công tơ, nhóm kiểm tra luồng chủ trọ duyệt đề xuất. Bài đo độ chính xác OCR theo tập ảnh đã được loại khỏi PA5.

## Mã nguồn và tài liệu PA

| Vị trí | Nội dung |
| --- | --- |
| [`src/frontend/`](src/frontend/) · [`public/`](public/) | Giao diện React/TypeScript, manifest và biểu tượng PWA. |
| [`src/backend/`](src/backend/) · [`src/shared/`](src/shared/) | API Node/SQLite, quyền truy cập, nghiệp vụ và các quy tắc dùng chung. |
| [`src/cloudflare/`](src/cloudflare/) · [`cloudflare/migrations/`](cloudflare/migrations/) | Worker, xác thực, email, D1, KV và migration. |
| [`src/ai/`](src/ai/) · [`scripts/`](scripts/) · [`tests/`](tests/) | Trợ lý, OCR, lệnh chạy dự án và bộ kiểm thử. |
| [`docs/`](docs/) | Yêu cầu, thiết kế, hướng dẫn và kiểm thử. [Mốc tiến độ 26/11](docs/PROJECT-STATUS.md) lưu kết quả lịch sử. |
| [PA0](pa/PA0/) · [PA1](pa/PA1/) · [PA2](pa/PA2/) | Thiết lập nhóm, kế hoạch, Vision, đặc tả, prototype và báo cáo. Kế hoạch v2.0 ở [Project Plan PA2](<pa/PA2/rup_sdpln_sp (2.0).docx>). |
| [PA3](pa/PA3/) · [PA4](pa/PA4/) | Kiến trúc, sơ đồ, UI và báo cáo PA3. Đề PA4 và hướng dẫn demo. [Đặc tả use case v2.1](<pa/PA3/Use case model, specifications (PA3) v2.1.docx>) cập nhật UC20 · [Thay đổi đặc tả PA3 v2](pa/PA3/Changes.md) · [Hướng dẫn demo](docs/CLOUDFLARE.md) |
| [PA5](pa/PA5/README.md) | Hồ sơ kiểm thử chức năng, báo cáo tự động, minh chứng và phạm vi còn cần rà soát trước khi nộp. |

Jira dùng để quản lý sprint và truy vết module, use case, task, test case. GitHub lưu mã nguồn, Pull Request và kết quả CI. Khi sửa tài liệu hoặc mã nguồn, ghi rõ phạm vi và minh chứng kiểm tra trong PR. Giữ dữ liệu demo ở dạng giả lập và để secret, `.env`, dữ liệu thật, ảnh định danh và runtime ngoài Git.

## Nhóm 11

| Thành viên | Vai trò theo Project Plan v2.0 |
| --- | --- |
| Trần Vinh Quang | PM / Scrum Master / AI Lead |
| Phạm Đặng Thiên Quốc | PO / Business Analyst |
| Phạm Nguyễn Trường Huy | Architect / Backend Developer |
| Nguyễn Đức Dũng | Frontend / UI/UX Developer |
| Đặng Biên Phúc Lâm | QA / Documentation |
