# Chạy Trozy trên Cloudflare Free

Trozy phục vụ giao diện React và API trên cùng một địa chỉ HTTPS. Worker kiểm tra phiên đăng nhập và quyền từng phòng. D1 giữ tài khoản, dữ liệu nghiệp vụ, lịch sử xác minh và thông tin tệp. Workers KV giữ nội dung tệp riêng tư.

Bản demo PA4 chạy trên tài khoản Cloudflare riêng của nhóm từ ngày 26/11/2026. Thư mục dự án trên máy đã gắn với profile Wrangler `trozy-team`. Cấu hình `wrangler.jsonc` chỉ định tài khoản, D1 và KV của nhóm. Để phát hành phiên bản tiếp theo, chạy `npm run cf:check`, áp dụng các migration D1 mới bằng `npm run cf -- d1 migrations apply DB --remote` rồi chạy `npm run cf -- deploy`. Migration `0004_tenant_link_requests.sql` tạo bảng yêu cầu liên kết UC18. Các tài khoản Trozy hiện có dùng tiếp mật khẩu cũ. [Mở Trozy PA4](https://trozy.nhom11.workers.dev)

## Chạy thử trên máy

Dùng Node.js 24 trở lên. Trên checkout mới, chạy `npm ci` ở thư mục gốc. Các lệnh sau dùng dữ liệu mô phỏng trong `data/cloudflare-local/`.

```powershell
npm run cf:init
npm run cf:seed -- --local
npm run build
npm run cf:dev
```

Chạy lệnh seed **một lần trên database trống**. Nó tạo hai chủ trọ và một người thuê với mật khẩu ngẫu nhiên và in đường dẫn tệp tài khoản trong `.secrets/`. Trên máy đã khởi tạo, dùng lại tệp này và chỉ chạy hai lệnh cuối khi cần khởi động. Mở địa chỉ Wrangler in ra, mặc định là `http://localhost:8787`. Khóa mã hóa cục bộ nằm trong `.dev.vars`. Git bỏ qua khóa, tệp tài khoản và dữ liệu mô phỏng.

```powershell
npm test
npm run cf:check
```

Lệnh thứ hai chạy TypeScript, build giao diện và đóng gói Worker bằng Wrangler dry-run. Có thể chạy các bước trên mà chưa đăng nhập Cloudflare.

## Khởi tạo thêm một bản demo trên tài khoản khác

Các bước dưới đây dành cho một bản cài mới. Tạo một bản sao cấu hình và điền `account_id` của tài khoản đích trước khi tạo D1 và KV.

1. Dùng tài khoản Cloudflare của nhóm với gói Workers Free. Trong thư mục dự án, đăng nhập và tạo một D1 database cùng một KV namespace.

   ```powershell
   npm run cf -- login
   npm run cf -- d1 create trozy
   npm run cf -- kv namespace create FILES
   ```

2. Điền UUID do Wrangler trả về vào `database_id` của binding `DB` và `id` của binding `FILES` trong `wrangler.jsonc`. Giữ `migrations_dir`. Nếu tài khoản đã có tài nguyên dành cho Trozy, dùng ID của chúng. Tên Worker mặc định là `trozy`.

3. Tạo một khóa ngẫu nhiên 32 byte dạng **64 ký tự hex**, lưu trong trình quản lý mật khẩu của nhóm. Thiết lập secret rồi áp dụng migration trên D1 của nhóm. Wrangler có thể hỏi tạo Worker lần đầu khi đặt secret. Giữ cùng khóa qua các lần phát hành để đọc được trường định danh đã mã hóa.

   ```powershell
   npm run cf -- secret put TROZY_DATA_KEY
   npm run cf -- d1 migrations apply DB --remote
   ```

4. Với bản demo PA4 trên D1 mới, tạo tài khoản và dữ liệu giả bằng lệnh dưới đây. Lưu tệp mật khẩu được in ra ở nơi riêng tư. Bộ seed chỉ đọc dữ liệu mẫu được tạo trong bộ nhớ. Các tài khoản và tệp từ `data/trozy.sqlite` không được sao chép.

   ```powershell
   npm run cf:seed -- --remote
   ```

5. Build và phát hành. Lấy URL HTTPS thực tế từ đầu ra của Wrangler. Khi tài khoản chưa có subdomain workers.dev, tạo subdomain trong màn hình Workers của Cloudflare theo hướng dẫn của Wrangler.

   ```powershell
   npm run cf:check
   npm run cf -- deploy
   ```

6. Mở `/api/health` trên URL vừa phát hành. Dùng hai cửa sổ trình duyệt để đăng nhập người thuê và chủ trọ. Gửi ảnh điện hoặc nước cho kỳ đang mở, mở ảnh ở phía chủ trọ rồi xác minh. Đăng nhập chủ trọ thứ hai để kiểm tra quyền. Tải một hóa đơn PDF và kiểm tra dữ liệu còn sau khi tải lại trang. Có thể theo dõi CPU và lỗi trong Workers > Metrics khi thực hiện các thao tác này.

## Thời hạn ảnh và dung lượng

- Ảnh công tơ đi qua Worker, tối đa **5 MiB mỗi ảnh**. Mỗi ảnh có khóa KV riêng với thời điểm hết hạn. Trozy dùng cùng giờ Việt Nam ở tháng kế tiếp, lấy ngày cuối tháng nếu cần. Ví dụ, ảnh tải ngày 31/01 hết hạn ngày 28/02 trong năm thường.
- Sau thời điểm đó, người có quyền mở ảnh nhận HTTP 410. Chủ trọ có thể yêu cầu chụp lại. Biên nhận, kết quả đã duyệt, hóa đơn và lịch sử vẫn còn ở D1.
- Ảnh phòng, ảnh đại diện và tài liệu dùng chung kho KV với ảnh công tơ. Chúng có mục đích riêng và không áp dụng hạn một tháng. Dự toán **khoảng 1.000 ảnh** tương ứng trung bình 1 MB/ảnh khi toàn bộ 1 GB còn trống. Nếu mỗi tệp gần 5 MiB, sức chứa khoảng 190 tệp. Khi hết phần dung lượng đã dành, API báo kho đầy. Cloudflare còn giới hạn số lần ghi KV mỗi ngày. [Giới hạn KV](https://developers.cloudflare.com/kv/platform/limits/)
- D1 Free cho phép tối đa 500 MB mỗi database. Workers Free có ngân sách CPU 10 ms mỗi yêu cầu. Ảnh công tơ gửi trực tiếp dạng nhị phân từ màn hình chụp. Các nút PDF trên giao diện cloud tạo bản PDF ngay trong trình duyệt từ dữ liệu đã kiểm tra quyền. [Giới hạn D1](https://developers.cloudflare.com/d1/platform/limits/) · [Giới hạn Workers](https://developers.cloudflare.com/workers/platform/limits/)

## Email và OCR

Chủ trọ chọn **Tạo tài khoản chủ trọ** trên trang đăng nhập hoặc mở [trang đăng ký](https://trozy.nhom11.workers.dev/?action=register-landlord). Trozy giữ yêu cầu email trong 7 ngày. Khi có kênh gửi thư, liên kết có hiệu lực 24 giờ và dùng một lần. Người giữ hộp thư tự điền tên, điện thoại và đặt mật khẩu để đăng nhập vào khu quản lý riêng. Email cũ đã có tài khoản vẫn đăng nhập như trước.

Khi dịch vụ thư tạm ngừng, yêu cầu mới nằm trong bảng D1 `landlord_signups`. Lịch hàng giờ thử gửi tối đa 5 yêu cầu đang chờ mỗi lượt, dùng `TROZY_PUBLIC_URL` làm địa chỉ của liên kết. Có thể yêu cầu lại trên trang đăng ký sau 10 phút. Chạy đủ migration, gồm `0007_tenant_stays.sql`, trước khi phát hành phiên bản này. Chọn một trong hai kênh gửi thư sau.

- Với Brevo, dùng địa chỉ gửi đã xác minh của nhóm, đặt `BREVO_API_KEY` và `MAIL_FROM` bằng `npm run cf -- secret put <tên>`, rồi thử đăng ký với một hộp thư nhóm kiểm soát. OTP đặt lại mật khẩu có hiệu lực 10 phút. [API email giao dịch của Brevo](https://developers.brevo.com/reference/send-transac-email)
- Nếu nhóm có dịch vụ thư riêng chạy trên Workers, có thể thêm Service Binding tên `MAILER`. Worker gọi nội bộ `POST /auth` với `to`, `kind` và `url` hoặc `otp`. Với thông báo trong ứng dụng, `POST /notification` nhận `id`, `to`, `subject`, `text` và có thể có `attachment` dạng `{name, content}` với nội dung base64. Trả HTTP 2xx khi nhận thành công. Email của thông báo mới được gửi ngay sau thao tác tạo ra nó, tối đa sáu email mỗi lượt. Lịch hàng giờ gửi phần còn lại và thử lại email lỗi, tối đa ba lần cho mỗi email.

Với B03, Worker dùng Gemini Vision cho ảnh công tơ mới. Worker giữ ảnh gốc trong KV, kiểm tra định dạng và kích thước, bỏ siêu dữ liệu khỏi bản gửi. Khi không thể chuẩn bị bản gửi, chủ trọ kiểm tra thủ công hoặc yêu cầu chụp lại. Chủ trọ kiểm tra ảnh trước khi lưu. Đặt `TROZY_METER_VISION_ENABLED=off` nếu chỉ muốn xác minh thủ công. Xem [quy trình công tơ](METER-READER.md).

## Lịch chạy nền

`wrangler.jsonc` khai báo hai lịch theo giờ UTC. Lịch ở phút 15 chạy toàn bộ việc: gửi thư đang chờ, dọn tệp tải lên dở dang, nhắc hạn và lập hóa đơn nháp. Lịch ở phút 0, 30 và 45 chỉ nhắc hạn và lập hóa đơn nháp.

- Mỗi lượt xử lý tối đa 4 chủ trọ, tương ứng 384 lượt mỗi ngày. Mỗi chủ trọ được xử lý khi sang ngày mới hoặc khi dữ liệu thay đổi. Chủ trọ không có thay đổi không bị đọc lại dữ liệu.
- Lịch cũng tách tài khoản người thuê đã trả phòng và tất toán. [Điều kiện tách](requirements/FEATURE-COVERAGE.md#tách-tài-khoản-khi-trả-phòng--quyết-định-ngày-28122026)
- Một chủ trọ gặp lỗi được thử lại ở lượt sau và không chặn những người còn lại. Lượt có lỗi hiện là thất bại trong nhật ký Cloudflare.
- Từ ngày lập hóa đơn của mỗi cơ sở, hệ thống lập nháp cho phòng đủ dữ liệu và gửi chủ trọ một thông báo liệt kê phòng còn thiếu cùng lý do. Phòng được lập nháp ở lượt sau khi đã đủ dữ liệu.

## Gemini

Worker gọi Gemini cho B01, B03, B04 và UC16. Trong **Workers & Pages → trozy → Settings → Variables and Secrets**, thêm secret kiểu **Secret** tên `GEMINI_API_KEY` ở production rồi chọn **Deploy**. Có thể nhập khóa qua CLI bằng `node scripts/cloudflare.mjs cli secret put GEMINI_API_KEY --profile trozy-team`. Tên model có thể ghi đè bằng biến `GEMINI_MODELS`. Khóa chỉ được dùng ở máy chủ.

`placement.region` trong `wrangler.jsonc` đặt Worker chạy gần Singapore. Mạng ở Việt Nam có lúc được chuyển tới trung tâm Hong Kong của Cloudflare, và Gemini API không phục vụ yêu cầu đi từ Hong Kong. Khi đó Gemini trả HTTP 400, ảnh công tơ không có đề xuất và trợ lý chuyển sang kết quả tra cứu cục bộ. Giữ cấu hình này khi phát hành lại.

Sau khi đăng nhập, mở **Trợ lý Trozy → Kiểm tra** để xem cấu hình. Thử soạn một thông báo nháp với dữ liệu mẫu và kiểm tra nhãn Gemini để xác nhận có phản hồi thật. Khi thiếu khóa hoặc dịch vụ gián đoạn, B01 tra cứu theo quyền, B04 có quy tắc dự phòng và UC16 cho phép nhập tay. B02 tính bằng thống kê.

UC16 nhận ảnh JPG, PNG hoặc WebP tối đa 5 MiB của chủ trọ và đọc ảnh ngay trong trình duyệt bằng mô hình tiếng Việt đi kèm. Trình duyệt loại trang không rõ hoặc có dấu hiệu CCCD. Khi chủ trọ đồng ý, Worker kiểm tra lại phần chữ đã lọc và chỉ gửi phần này đến Gemini. Ảnh gốc ở lại trên thiết bị. Đối chiếu và chọn các trường rồi lưu biểu mẫu như thường lệ. Với tài liệu thật có thông tin cá nhân, dùng Gemini API qua dự án Google Cloud đã liên kết tài khoản thanh toán đang hoạt động. Dùng tài liệu giả lập khi thử gói miễn phí. [Điều khoản Gemini API](https://ai.google.dev/gemini-api/terms)
