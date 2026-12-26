# Trozy · Kiểm thử độc lập sau đợt sửa ngày 13/12/2026

**Khuyến nghị tạm hoãn mở rộng sử dụng các tính năng ghi cọc, sửa sổ nhiều phiên và gửi nhắc nợ từ trợ lý.** Hai tình huống đầu đã làm sai số tiền trong dữ liệu mẫu. Với tính năng nhắc nợ, màn hình cho xác nhận gửi sang sai nhóm người nhận. Kịch bản dừng trước khi gửi.

[Bảng kết quả nghiệp vụ, trợ lý và hiệu suất](qa-doclap-tiep-20261213/ket-qua.json) · [Số đo từng trang](qa-doclap-tiep-20261213/bo-cuc.json) · [Đợt kiểm thử sau sửa trước đó](QA-KHACPHUC-20261213.md)

## Phạm vi và cách đọc

- Dựng lại giao diện Vite từ thư mục làm việc hiện tại, có các thay đổi cục bộ trên nền Git `66b9dae`. Bản dựng thành công, gói chính `index-CN1mHWR0.js`. Chỉ thêm tài liệu và mã kiểm thử. Không sửa ứng dụng, triển khai, ghi vào sổ thật hay gửi thông báo.
- Chủ trọ và người thuê dùng các phiên trình duyệt tách biệt, tiếng Việt, múi giờ Việt Nam. Chrome 158.0.8127.108 và Playwright WebKit 26.5 trên Windows. Máy chủ cục bộ, SQLite trong bộ nhớ, dữ liệu mẫu, chặn truy cập ngoài và service worker trong phiên trình duyệt. Đối chiếu giao diện với phản hồi HTTP và bản ghi đã lưu.
- Các tình huống nghiệp vụ dưới đây có cùng kết quả trên cả hai trình duyệt. Sáu nhóm thử trên mỗi trình duyệt không ghi nhận ngoại lệ JavaScript của trang. Lỗi về số liệu và trạng thái vẫn xuất hiện. Câu hỏi B01 và phép đo tải chạy trực tiếp ở phía máy chủ.
- Các mức ưu tiên dưới đây dựa trên tác động nếu gặp tình huống đó. Số lần tái hiện trong bộ ca chủ đích không cho biết tần suất trên người dùng thật. Một số phép thử dùng kỳ vọng về tính tiện dụng hoặc cách hiểu nhãn. Các mục này được ghi riêng.
- Chưa kiểm chứng Safari và camera thiết bị thật, máy chủ triển khai, Cloudflare D1, tải kéo dài, việc phục hồi qua service worker hoặc dịch vụ AI từ xa. Theo phân công, người dùng kiểm tra OCR và chuyển khoản thật. [Hướng dẫn thử Safari và camera](CAMERA-SAFARI-20261213.md). Lượt này không đo lại độ bao phủ Vitest.

## Ba việc cần ưu tiên trước khi dùng với dữ liệu thật

### 1. Ghi cọc hai lần khi mất phản hồi · P0

Trong **Tiền cọc & hoàn cọc → Ghi nhận cọc**, nhập 100.000 đồng cho hợp đồng mẫu `contract_01`. Cho yêu cầu đầu tới máy chủ, xác nhận máy chủ trả 200 rồi ngắt riêng đường trả kết quả về trang. Giao diện báo lỗi kết nối và đề nghị thử lại. Bấm lưu lần nữa trên biểu mẫu đang mở. Hai yêu cầu giống nhau đều được máy chủ chấp nhận, tạo hai bản ghi. Dữ liệu tải mới của người thuê cũng phản ánh số dư sai.

Ba thao tác dưới đây chạy nối tiếp, mỗi dòng lấy số dư thực tế ngay trước thao tác làm mốc. Đơn vị là đồng.

| Ý định ghi một lần | Số dư đầu | Đúng sau một lần | Thực tế sau thử lại |
|---|---:|---:|---:|
| Hoàn cọc | 3.500.000 | 3.400.000 | 3.300.000 |
| Khấu trừ | 3.300.000 | 3.200.000 | 3.100.000 |
| Nhận cọc | 3.100.000 | 3.200.000 | 3.300.000 |

- Thử riêng hai yêu cầu nhận cọc đồng thời cùng mã thao tác vẫn tạo hai mã giao dịch. Hoàn hết số dư thì lần hai bị chặn vì đã hết tiền. Thử vượt số dư bị từ chối, người thuê không có nút ghi cọc.
- Đối chứng hoàn tiền **hóa đơn** 23.000 đồng, thử lại trên cùng biểu mẫu chỉ ghi một lần. Tải lại trang và mở mới biểu mẫu tạo mã thao tác mới, cùng dữ liệu lại được ghi thêm. Đây là giới hạn của cách nhận biết ý định theo biểu mẫu.
- `src/frontend/pages/Tenancy.tsx:337` gửi thông tin cọc thiếu mã thao tác. `src/backend/domain.mjs:905–912,1223–1229` chưa đưa ghi cọc qua cơ chế chống lặp. Nên gắn mã ổn định cho mỗi ý định, ghi nguyên tử trên SQLite và D1, từ chối dùng lại mã với dữ liệu khác và có cách tra kết quả sau mất kết nối.
- **Tạm thời** nếu lưu báo lỗi, tải lại và kiểm tra lịch sử theo hợp đồng, số tiền, ngày, loại giao dịch trước khi nhập lại. Không tự động xóa các dòng giống nhau trong sổ cũ.

[Ảnh lúc mất phản hồi](qa-doclap-tiep-20261213/chrome-deposit-lost.png) · [Kịch bản mất phản hồi](qa-doclap-tiep-20261213/money.mjs) · [Kịch bản đồng thời và biên](qa-doclap-tiep-20261213/bounds.mjs)

### 2. Phiên sửa cũ ghi đè số tiền mới · P0

Hai phiên chủ trọ cùng mở **Sổ thu chi → Sửa** khoản “Thay khóa cổng ra vào” 450.000 đồng trong tháng 10/2026. Phiên A đổi thành 525.000 đồng và lưu thành công. Phiên B chỉ đổi diễn giải thành “Đã thay khóa và bàn giao đủ chìa”. Máy chủ trả 200. Đọc lại thấy diễn giải mới nhưng số tiền quay về **450.000 đồng**, mất phần điều chỉnh 75.000 đồng, không có cảnh báo.

Biểu mẫu B gửi cả số tiền cũ mà không gửi phiên bản bản ghi. Xem `src/frontend/pages/Tenancy.tsx:412` và `src/backend/domain.mjs:507–514`. Nên kiểm tra phiên bản ngay khi cập nhật hoặc xóa, báo xung đột và cho so sánh với bản mới. Tiêu chí đạt là giữ được 525.000 đồng hoặc yêu cầu người dùng giải quyết xung đột trước khi ghi. Trước mắt, tránh sửa cùng khoản ở hai cửa sổ.

[Ảnh biểu mẫu cũ trước khi lưu](qa-doclap-tiep-20261213/chrome-edit-old.png) · [Kịch bản sổ thu chi](qa-doclap-tiep-20261213/ledger.mjs)

### 3. Nháp nhắc nợ đổi cơ sở, mất người nhận cụ thể · P0 về rủi ro gửi nhầm

1. Ở An Nhiên, hỏi “Soạn nhắc nợ phòng 101 tháng 10/2026”. Mở nháp, thấy phòng 101 được chọn và số tiền 2.037.500 đồng.
2. Đóng nháp, đổi sang Bình Minh, mở lại nháp cũ. Nội dung và số tiền cũ vẫn còn. Cơ sở nhận đã thành Bình Minh, không phòng nào được chọn.
3. Giao diện quy ước bỏ trống là toàn cơ sở, nút **Xác nhận gửi thông báo** vẫn dùng được. Đã chặn đường gửi và dừng trước nút cuối. Ghi nhận **0 lần gọi gửi**. Chưa có bằng chứng thông báo bị phát ra.
4. Thử riêng trên B01 với phòng 101 tháng 09/2026 đã thanh toán, trợ lý vẫn tạo nháp nhắc nợ với danh sách phòng và nguồn rỗng.

Xem `src/frontend/pages/Assistant.tsx:28,51,69` và `src/ai/copilot-engine.mjs:153–155`. Nên ràng buộc nháp với cơ sở, phòng và hóa đơn gốc. Kiểm tra lại công nợ khi mở và xác nhận. Chặn gửi khi đổi cơ sở, hết nợ hoặc không còn người nhận hợp lệ. Gửi toàn cơ sở phải có lựa chọn rõ ràng. Trong lúc chờ sửa, bỏ nháp cũ khi đổi cơ sở và đối chiếu người nhận trước khi gửi.

[Ảnh gốc](qa-doclap-tiep-20261213/chrome-same-site.png) · [Ảnh sau đổi cơ sở](qa-doclap-tiep-20261213/chrome-other-site.png) · [Kịch bản nháp](qa-doclap-tiep-20261213/draft.mjs)

## Các lỗi đồng bộ và trợ lý cần xử lý tiếp · P1

| Hiện tượng | Kết quả tái hiện và đối chứng | Hướng xử lý |
|---|---|---|
| Chủ trọ khác phiên nhìn thấy tổng cọc cũ | Phiên A hoàn 250.000 đồng. Phiên B đang hiển thị, sau hai lượt kiểm tra cập nhật trong 9,52 giây trên Chrome và 8,91 giây trên WebKit vẫn thấy 17.000.000 đồng. API và trang sau tải lại đều là 16.750.000 đồng. Người thuê thấy đúng 3.250.000 đồng mà không cần tải lại. | `src/backend/server.mjs:71–83` chưa tính dữ liệu cọc vào mã phiên bản của chủ trọ. Bổ sung tín hiệu cập nhật khi tiền cọc thay đổi, kiểm tra thêm các giao dịch thu chi. |
| Chủ hủy nhưng người thuê vẫn thấy “Đã đặt” và “Huỷ lịch” | Đặt máy giặt ngày 14/12 từ 08:00 đến 09:00. Chọn ngày đó để xem. Chủ hủy qua API. Sau hai lượt kiểm tra trong 9,79 và 9,40 giây, API ghi đã hủy nhưng trang vẫn hiển thị lịch còn hiệu lực. Tải lại trang thì lịch biến mất, bật “Hiện lịch đã huỷ” thấy đúng trạng thái. | `src/backend/tenant-updates.mjs:6–19` chưa theo dõi lịch đặt trong mã phiên bản người thuê. Cập nhật theo phạm vi được xem, kiểm tra khi chuyển lại tab. |

Cả hai ca đều có hai phản hồi kiểm tra cập nhật thành công nhưng mã phiên bản không đổi. Phép thử xác nhận tình trạng cũ trong thời gian quan sát, chưa đo thời gian tự khôi phục tối đa.

[Kịch bản đồng bộ cọc](qa-doclap-tiep-20261213/sync.mjs) · [Ảnh sau hủy](qa-doclap-tiep-20261213/chrome-booking-after-cancel.png) · [Kịch bản đặt lịch](qa-doclap-tiep-20261213/booking.mjs)

### Trợ lý B01 trả sai phạm vi hoặc thiếu kết quả

Trong [24 câu hỏi có chủ đích](qa-doclap-tiep-20261213/questions.mjs), **6 câu chưa đạt**. Bộ thử dùng dữ liệu được lọc theo vai trò trước khi gọi bộ xử lý cục bộ. Không suy ra độ chính xác chung của trợ lý từ mẫu này.

| Cách hỏi | Phản hồi | Kỳ vọng |
|---|---|---|
| “Công nợ P 101 tháng 10/2026” | Lấy ba hóa đơn, 12.424.500 đồng | Chỉ phòng 101, 2.037.500 đồng, hoặc hỏi lại |
| “phòng 101 đến 102” và “phòng 101 + 102” | Chỉ lấy phòng 101 trong cả hai câu | Hỏi lại khi chưa hỗ trợ nhiều phòng. Nếu hỗ trợ thì tổng đúng là 6.853.000 đồng |
| “Công nợ phòng 101 T9/2026” và “Công nợ phòng 101 09-2026” | Lấy nợ tháng 10 cho cả hai câu | Tháng 9 đã trả hết, hoặc yêu cầu xác nhận kỳ |
| “Phòng nào còn trống?” | Trả cả tám phòng dù tóm tắt ba phòng trống | Chỉ liệt kê ba phòng trống như khi hỏi “Phòng trống” |

Các đối chứng hỏi tiếp về phòng 102, đổi sang tháng 9 bằng cách viết đầy đủ và giới hạn người thuê khi hỏi phòng khác đều đạt. Một số ca chấp nhận từ chối an toàn. Ví dụ “phòng số: 101” không tìm được phòng dù có dữ liệu, nên vẫn cần cải thiện khả năng hiểu câu hỏi. Nên chuẩn hóa mã phòng, kỳ và truy vấn nhiều phòng tại `src/ai/copilot-engine.mjs:40–80,229–230`. Khi không chắc chắn, yêu cầu xác nhận thay vì tự mở rộng phạm vi.

## Giao diện, xuất dữ liệu và tính tiện dụng

### Tràn trang khi người thuê nhập mã dài · P1 trên điện thoại

Qua giao diện hỗ trợ, tạo một yêu cầu có tiêu đề hợp lệ dài 82 ký tự, trong đó có một chuỗi liền 64 ký tự. Máy chủ trả 201. Trên cả hai trình duyệt, trang Tổng quan người thuê từ 320 px rộng thành **499 px**. Thử quy tắc `overflow-wrap:anywhere` tạm trong trang đang chạy đưa độ rộng về 320 px. Cần cho phần tử chứa tiêu đề co lại và xuống dòng tại `src/frontend/pages/Dashboard.tsx:176`, giữ khả năng đọc toàn bộ mã.

Trong [phép đo riêng dùng nhiều trường dài cùng lúc](qa-doclap-tiep-20261213/edges.mjs), 24 màn hình chủ trọ và 19 màn hình người thuê × 4 cấu hình × 2 trình duyệt cho **344 lượt**. Dùng tên cơ sở, tên người, mã phòng, tiêu đề hỗ trợ và diễn giải dài. Ở 390 px, tăng cỡ chữ gốc CSS lên 150%, các cấu hình khác giữ 100%.

| Khung nhìn | Tràn toàn trang trên từng trình duyệt | Cuộn bên trong bảng trên từng trình duyệt |
|---|---|---|
| 320 × 700 | Tổng quan người thuê +221 px | Không |
| 390 × 844 | Tổng quan người thuê +393 px | Không |
| 1024 × 768 | Không | Không |
| 1440 × 900 | Tổng quan người thuê +51 px | Hóa đơn chủ trọ +83 px và người thuê +6 px |

Tổng cộng **6 lượt tràn toàn trang và 4 lượt bảng cần cuộn**. Các nút bị tràn trùng với 6 lượt tràn trang nên chỉ tính một lần. Bảng cuộn cục bộ trên màn hình lớn có mức ưu tiên thấp. Khác biệt với đợt trước nằm ở dữ liệu dài. Không phát hiện bảng cần cuộn trên hai cấu hình điện thoại đã đo. [Ảnh với một tiêu đề dài](qa-doclap-tiep-20261213/webkit-long-ticket.png)

### Lọc ngày và đặt lịch · P2

- **Sổ thu chi** chọn từ 31/10 đến 01/10/2026. Màn hình báo sai thứ tự ngày, khóa Excel và in, nhưng nút xuất CSV vẫn tải tệp chỉ có tiêu đề. Đảo về 01–31/10 thì có bốn dòng dữ liệu. Cả hai tệp đều mang tên `So-thu-chi-tat-ca.csv`. Dùng cùng điều kiện kiểm tra cho mọi nút và đưa khoảng ngày vào tên tệp. Xem `src/frontend/pages/Tenancy.tsx:353,376,403` và [ảnh lọc ngược](qa-doclap-tiep-20261213/chrome-ledger-date.png).
- **Tiện ích dùng chung** đặt cho ngày mai thành công nhưng bộ lọc vẫn ở hôm nay. Người thuê dễ tưởng chưa lưu. Chuyển tới ngày vừa đặt hoặc hiện nút xem lịch mới. Xem `src/frontend/pages/Tenancy.tsx:477–485`.

### Các điểm cần thống nhất về nghiệp vụ

- **Báo cáo ngày 26/10/2026** nhận 2.437.500 đồng, trong đó 400.000 đồng trả dư, hoàn lại 150.000 đồng. Dòng tiền ròng **đúng 2.287.500 đồng**. Cột “Đã thu thực tế” ghi 2.037.500 đồng, bằng phần phân bổ vào hóa đơn. Phép so với tiền thu ròng không đạt do khác cách hiểu. Nên ghi rõ “Đã cấn vào hóa đơn” hoặc tách riêng tiền nhận, tiền hoàn và số phân bổ. Chưa có căn cứ kết luận sai sổ từ nhãn này. Xem `src/frontend/pages/Core.tsx:412–427` và [ảnh báo cáo](qa-doclap-tiep-20261213/chrome-cash-report.png).
- **Máy giặt chung** mô tả “Mỗi lượt tối đa 60 phút”. Máy chủ nhận cả 60, 61 và 360 phút. Hiện giới hạn chỉ nằm trong mô tả. Nếu muốn áp dụng, nên có trường cấu hình số phút và kiểm tra ở cả giao diện lẫn máy chủ.
- **Sử dụng nhiều suất cùng lúc** cùng người đặt 11:00–12:00 hai lần bị chặn đúng ở lần hai, nhưng đặt thêm 11:01–11:59 được chấp nhận. Người khác đặt 11:30–12:00 bị từ chối, còn 12:00–13:00 được nhận. Cần xác định một người có được đặt nhiều máy đồng thời hay không trước khi giới hạn. Xem `src/backend/domain.mjs:381–405`.

## Hiệu suất khi tăng lịch sử điện nước

[Phép đo](qa-doclap-tiep-20261213/years.mjs) giữ 400 phòng, gồm 391 phòng bổ sung có lịch sử thay đổi. Mỗi mức chạy bốn đợt, mỗi đợt một chủ trọ và chín người thuê đồng thời. Đo HTTP `/api/bootstrap` với hóa đơn dạng tóm tắt từ luồng riêng, tính cả đọc và giải mã JSON. **120/120 yêu cầu thành công**, kiểm tra đúng người dùng, số phòng và giới hạn chỉ số theo phòng. Một tài khoản mẫu được đối chiếu thêm, chỉ thấy bốn tháng thuộc hợp đồng.

| Lịch sử | Bản ghi chỉ số | Trung vị | P95 | Chậm nhất | Số dòng chỉ số đọc trung bình mỗi yêu cầu |
|---|---:|---:|---:|---:|---:|
| 4 tháng | 1.577 | 88 ms | 136 ms | 154 ms | 3.154 |
| 12 tháng | 4.705 | 148,5 ms | 254 ms | 263 ms | 9.410 |
| 24 tháng | 9.397 | 320 ms | 616 ms | 689 ms | 18.794 |

Số lần đọc danh sách chỉ số giữ ở hai lần mỗi yêu cầu, nhưng lượng dữ liệu đọc tăng theo toàn bộ lịch sử. Trung vị tăng khoảng 3,6 lần. Nên lọc theo người thuê, phòng và thời gian hợp đồng ngay ở truy vấn, đo lại với cùng ma trận và kiểm tra riêng tải kéo dài trên môi trường triển khai. Lô này không tạo cảnh báo điện nước. Không dùng kết quả cục bộ này để cam kết thời gian tải trang thực tế.

## Chạy lại

Dùng Node và Playwright đã có, Chrome và WebKit tương ứng. Chọn thư mục tạm mới trong dự án và dựng Vite vào thư mục con `dist`. Đặt `TROZY_QA_DIST` trỏ tới bản dựng này, `TROZY_QA_PLAYWRIGHT` là URL tệp mô-đun nếu Playwright không có trong dự án và `TROZY_QA_CHROME` trỏ tới Chrome. Để lưu ảnh, đặt `TROZY_QA_SCREENSHOTS` tới thư mục tạm riêng đã tạo. Dùng [môi trường kiểm thử](qa-doclap-20261213/runtime.mjs) với dữ liệu mẫu mới mỗi lần chạy.

```powershell
$qa = 'docs/test/qa-doclap-tiep-20261213'
foreach ($browser in 'chrome','webkit') {
  foreach ($case in 'money','ledger','draft','booking','bounds','sync','edges') {
    node scripts/run-project.mjs "$qa/$case.mjs" $browser
  }
}
node scripts/run-project.mjs "$qa/questions.mjs"
node scripts/run-project.mjs "$qa/years.mjs"
```

Đọc kết quả từng lệnh. Mã thoát 1 kèm điều kiện sai là phát hiện cần xem xét. Kiểm tra riêng các lỗi thực thi và trường `inconclusive` trước khi kết luận. Lần đầu kịch bản biên gặp hộp thoại tự mở sau khi tạo yêu cầu hỗ trợ. Đã sửa thao tác chờ và đóng hộp thoại của kịch bản rồi chạy lại hai trình duyệt, giữ nguyên điều kiện đo. Hai tệp JSON lưu kết quả hoàn tất, không còn ca chưa xác định.

