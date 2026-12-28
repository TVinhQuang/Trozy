# Đối chiếu phạm vi Trozy · 27/11/2026

Bảng này đối chiếu bản làm việc trên máy với 23 module và 73 use case của PA3 v2. PA1 và PA2 cung cấp mục tiêu và các luồng ban đầu. Khi tài liệu khác nhau, dùng sửa đổi PA3 v2 và quyết định sau PA3 của nhóm. Cột cuối dẫn tới nơi có thể kiểm tra hành vi. Các điều kiện triển khai và phạm vi nghiên cứu tùy chọn được ghi ở cuối bảng.

**Căn cứ:** [Vision PA1](../../pa/PA1/Vision_Document%20%281.0%29.docx) · [Vision PA2](../../pa/PA2/Team11_Trozy_Vision_PA2_Version_2.0_Polished.docx) · [Đặc tả PA2](../../pa/PA2/TROZY_Use-case_Model_and_Specification_EN.docx) · [Đặc tả PA3](../../pa/PA3/Use%20case%20model%2C%20specifications%20%28PA3%29.docx) · [Thay đổi PA3](../../pa/PA3/Changes.md) · [Chức năng chi tiết của web](Ch%E1%BB%A9c%20n%C4%83ng%20chi%20ti%E1%BA%BFt%20c%E1%BB%A7a%20web.docx).

| Module | Use case | Luồng và ràng buộc đã đối chiếu | Mã hoặc kiểm thử |
| --- | --- | --- | --- |
| M01 · Tài khoản | UC01–UC07 | Đăng ký, xác thực email, đăng nhập, đăng xuất phiên hiện tại hoặc mọi thiết bị, đổi và khôi phục mật khẩu, sửa hồ sơ. Tùy chọn thông báo theo chủ đề và kênh. Nhắc hạn hóa đơn vẫn hiện trong ứng dụng. | [API Node](../../src/backend/server.mjs) · [Xác thực cloud](../../src/cloudflare/auth.mjs) · [Tùy chọn](../../src/shared/notification-preferences.mjs) |
| M02 · Cơ sở | UC08–UC11 | Quản lý cơ sở, khu/dãy, nội quy, ngày lập hóa đơn và dịch vụ. Chủ trọ xem tổng quan phòng theo cơ sở. Người thuê xem thông tin và nội quy của nơi đang ở. | [Kiểm thử cơ sở](../../tests/property-management.test.mjs) · [Dashboard](../../src/frontend/pages/Core.tsx) |
| M03 · Phòng | UC12–UC14 | Lập hồ sơ phòng, tìm phòng, xem lịch sử thuê và đổi trạng thái. Bảo trì phòng có người ở được ghi riêng. Khi trả phòng, cờ bảo trì quyết định phòng có thể cho thuê lại hay chưa. | [Phòng và nghiệp vụ](../../src/backend/domain.mjs) · [Lưu trú](../../src/backend/occupancy.mjs) |
| M04 · Người thuê | UC15–UC19 | Hồ sơ đại diện và thành viên, nhận/chuyển/rời phòng, mời liên kết tài khoản, tự tách tài khoản khi lượt thuê đã tất toán, xem hồ sơ và gửi yêu cầu sửa. Số CCCD nhập tay, được che khi hiển thị. UC16 đọc ảnh trên thiết bị, sàng lọc CCCD và trang thiếu dấu hiệu hợp đồng thuê. Sau khi chủ trọ đồng ý, Gemini nhận phần chữ đã lọc để đề xuất trường đối chiếu trên Node và Worker. | [Quản lý người thuê](../../src/frontend/pages/Tenancy.tsx) · [Kiểm thử quyền](../../tests/security.test.mjs) |
| M05 · Hợp đồng | UC20–UC25 | Lưu nháp, xem PDF, xác nhận hợp đồng, kiểm tra trùng lịch, vào ở từ ngày hiệu lực, gia hạn, lập phụ lục, kết thúc và xem lịch sử phiên bản. Giá thuê tính theo ngày hiệu lực của phụ lục. Tháng đổi giá giữa kỳ cần số tiền hai bên thỏa thuận. Người thuê xem, xác nhận, gửi hoặc rút đề nghị. | [Nghiệp vụ và ca hồi quy](../../tests/backend.test.mjs) · [Giá theo kỳ](../../src/shared/contract-rent.mjs) |
| M06 · Công tơ | UC26–UC29 | Cấu hình giá theo công tơ, người hoặc mức cố định. Theo dõi từng đoạn khi thay thiết bị. Người thuê gửi ảnh và tra cứu theo kỳ. Chủ trọ xem ảnh gốc, xác minh từng loại và chốt. Ảnh của thiết bị cũ giữ trong lịch sử khi cần gửi lại. | [Quy trình gửi ảnh](../../src/backend/meter-workflow.mjs) · [Kiểm thử](../../tests/meter-submissions.test.mjs) |
| M07 · Dịch vụ | UC30–UC31 | Quản lý dịch vụ/phụ thu, đơn vị, mức phí, lịch sử giá và phạm vi phòng/hợp đồng. Người thuê có mục xem dịch vụ áp dụng cho mình. | [Phân quyền dữ liệu](../../src/backend/domain.mjs) · [Điều hướng](../../src/frontend/navigation.ts) |
| M08 · Hóa đơn | UC32–UC35 | Lập nháp theo kỳ hoặc theo phòng đủ dữ liệu, báo chủ trọ phòng còn thiếu trong kỳ tự động, kiểm tra dòng tiền, phát hành, điều chỉnh có lịch sử, tải PDF và gửi yêu cầu rà soát. Dùng chung dòng chi tiết giữa giao diện, PDF và trợ lý. | [Dòng hóa đơn](../../src/shared/invoice-lines.mjs) · [Nghiệp vụ hóa đơn](../../tests/backend.test.mjs) |
| M09 · Thanh toán và công nợ | UC36–UC39 | Cấu hình tài khoản nhận, hiển thị VietQR theo số còn nợ, báo chuyển khoản, chủ trọ xác nhận tiền thực nhận, lập biên nhận PDF. Gửi lặp hiển thị báo chuyển khoản đang chờ hoặc biên nhận đã xác nhận và chỉ tạo một bút toán thu. Lọc công nợ theo cơ sở, trạng thái và hạn, gửi nhắc và tra cứu lịch sử. | [Giao diện thanh toán](../../src/frontend/pages/Core.tsx) · [Kiểm thử cloud và PDF](../../tests/cloudflare.test.mjs) |
| M10 · Cọc | UC40–UC41 | Ghi nhận cọc, khấu trừ có căn cứ, đối chiếu công nợ, theo dõi khoản vượt cọc và ghi chi khi hoàn thực tế. | [Kiểm thử quyết toán](../../tests/backend.test.mjs) |
| M11 · Sổ thu chi | UC42–UC43 | Thêm, sửa, xóa khoản thủ công. Khoản tự sinh truy về chứng từ. Sửa biên nhận cập nhật hóa đơn và dòng sổ trong cùng giao dịch, giữ lý do và giá trị trước/sau. Lọc, tổng hợp theo tháng, xuất Excel hoặc in/lưu PDF bằng hộp thoại in. | [Sổ thu chi](../../src/frontend/pages/Tenancy.tsx) · [Đối chiếu biên nhận](../../src/frontend/receipt-correction.tsx) |
| M12 · Cổng người thuê | UC44 | Tổng quan phòng và hợp đồng hiện tại, nội quy, hóa đơn, yêu cầu sửa chữa và các thao tác người thuê có quyền thực hiện. | [Kiểm thử cổng người thuê](../../tests/tenant-dashboard.test.mjs) |
| M13 · Sửa chữa | UC45–UC48 | Gửi phiếu có minh chứng, AI gợi ý phân loại sau khi gửi, chủ trọ tiếp nhận và ghi kết quả. Người thuê theo dõi, xác nhận, đánh giá hoặc phản hồi. | [Kiểm thử API AI](../../tests/ai-api.test.mjs) · [Kiểm thử đánh giá](../../tests/tenant-dashboard.test.mjs) |
| M14 · Tài sản | UC49 | Quản lý loại, tình trạng, phòng và giá trị tài sản. Thay đổi mới ghi trường trước/sau vào nhật ký. | [Quản lý tài sản](../../src/frontend/pages/Operations.tsx) · [Trường nhật ký](../../src/backend/model.mjs) |
| M15 · Bàn giao | UC50–UC52 | Biên bản nhận/trả phòng lưu tình trạng, chỉ số và danh sách tài sản tại thời điểm lập. Hai bên đối chiếu, giải quyết phần hư hỏng và đóng lượt thuê sau quyết toán. | [Bàn giao và tiền cọc](../../tests/backend.test.mjs) · [Giao diện bàn giao](../../src/frontend/pages/Tenancy.tsx) |
| M16 · Thông báo | UC53–UC55 | Chọn người nhận theo phạm vi, nhắc hóa đơn/hợp đồng/phiếu theo lịch, đọc thông báo. Email tùy cấu hình và tùy chọn của người nhận. Hàng đợi theo dõi trạng thái gửi và phân biệt sắp đến hạn với quá hạn. | [Node](../../src/backend/server.mjs) · [Email Worker](../../src/cloudflare/mail.mjs) · [Kiểm thử lịch](../../tests/cloudflare.test.mjs) |
| M17 · Yêu cầu và phản hồi | UC56–UC57 | Người thuê mở phiếu, chủ trọ trả lời hoặc xử lý, hai bên theo dõi theo quyền. Đề nghị gia hạn/trả phòng liên kết với phiếu và hợp đồng. | [Kiểm tra tương tác](../../scripts/check-support-tickets-ui.mjs) · [Nghiệp vụ](../../src/backend/domain.mjs) |
| M18 · Hồ sơ và tài liệu | UC58–UC59 | Quản lý nội quy, tài liệu, phiên bản và liên kết hợp đồng. Tra cứu, tải tài liệu theo phạm vi của phòng và người thuê. | [Tài liệu](../../src/frontend/pages/Operations.tsx) · [Kiểm thử quyền](../../tests/security.test.mjs) |
| M19 · Xe và tiện ích | UC60–UC61 | Đăng ký và xác nhận phương tiện trước khi tính phí. Quản lý tiện ích, kiểm tra sức chứa và đặt chỗ theo cơ sở. | [Nghiệp vụ](../../src/backend/domain.mjs) · [Giao diện](../../src/frontend/pages/Operations.tsx) |
| M20 · Báo cáo | UC62–UC64 | Dashboard và báo cáo theo cơ sở. Người thuê lọc chi phí theo kỳ, xem tiền phòng, điện nước, khoản khác, giao dịch và hóa đơn gốc. UC64 là phạm vi nghiên cứu tùy chọn. | [Báo cáo và chi phí](../../src/frontend/pages/Core.tsx) · [Kiểm thử UC63](../../tests/tenant-dashboard.test.mjs) |
| M21 · Quản trị dữ liệu | UC65–UC68 | Cấu hình theo cơ sở, điều khoản hợp đồng và ghi chú hóa đơn mặc định. Xem trước nhập Excel/CSV, xuất bản ghi JSON theo phạm vi. Nhật ký nghiệp vụ và nhật ký truy cập chỉ đọc có bộ lọc. UC67 xử lý yêu cầu xóa từng trường liên hệ và yêu cầu nhận bản sao dữ liệu theo quy tắc đã chốt, có xem trước và ghi kết quả. | [Xuất, nhập và nhật ký](../../src/frontend/pages/Operations.tsx) · [Kiểm thử bảng tính](../../tests/spreadsheet.test.mjs) |
| M22 · Phân tích điện nước | UC69–UC70 | Xem lượng tiêu thụ theo kỳ, lọc khoảng thời gian, so sánh biến động và xem cảnh báo. Các đoạn thay công tơ tính vào cả kỳ hiện tại lẫn dữ liệu làm mốc. Chốt kỳ hoặc duyệt đủ ảnh điện và nước sẽ lưu cảnh báo cho chủ trọ và tài khoản người thuê có quyền ở kỳ đó. Mỗi người có trạng thái đã đọc riêng. Chủ trọ có thể đánh dấu cảnh báo sai. | [Phân tích](../../src/ai/anomalies.mjs) · [Kiểm thử](../../tests/anomalies.test.mjs) |
| M23 · Trợ lý AI | UC71–UC73 | Hỏi đáp, truy vấn dữ liệu được phép xem, giải thích các khoản trên hóa đơn và soạn nháp thông báo. Chủ trọ xem lại bản nháp trước khi gửi. | [Trợ lý](../../src/ai/copilot-engine.mjs) · [Kiểm thử ngôn ngữ](../../tests/ai-language.test.mjs) |

## Phạm vi sau PA3 và điều kiện vận hành

- Hai vai trò nghiệp vụ là chủ trọ và người thuê. Chủ trọ đối chiếu tiền nhận và duyệt chứng từ. Xác nhận đã đọc hợp đồng được lưu theo phiên bản. Ký số và đối soát ngân hàng tự động nằm ngoài phạm vi đã chốt.
- B01 hỏi đáp, B02 cảnh báo và B04 hỗ trợ phân loại. B03 dùng Gemini Vision trên Node và Worker để đề xuất chỉ số từ ảnh, chủ trọ đối chiếu ảnh gốc rồi xác nhận hoặc nhập tay. Độ chính xác trên tập đồng hồ thực tế vẫn cần đánh giá riêng. [Quy trình công tơ](../METER-READER.md) · [Môi trường cloud](../CLOUDFLARE.md)
- UC64/B05 dự báo doanh thu, công nợ và phòng trống thuộc phần nghiên cứu tùy chọn. UC67 có xuất và sao lưu bản ghi. JSON xuất từ giao diện chứa tham chiếu tệp. Quy tắc xóa dữ liệu của UC67 đã được nhóm chốt ngày 27/11/2026 và áp dụng cho hồ sơ thuê trên Node và Worker. [Đặc tả thay đổi](../../pa/PA3/Changes.md)
- PWA hỗ trợ thêm vào màn hình chính cho cả hai vai trò. Dữ liệu nghiệp vụ và tải ảnh cần mạng. Gửi email thật cần cấu hình dịch vụ của môi trường. [Kiểm thử PWA](../../tests/pwa.test.mjs) · [Kiểm thử Worker](../../tests/cloudflare.test.mjs)

### UC67 · Quyết định ngày 27/11/2026

| Tình huống | Cách Trozy xử lý |
| --- | --- |
| Người thuê có tài khoản liên kết | Gửi yêu cầu cho chính mình ở Tài khoản. Kết quả từng trường được lưu tại đây. |
| Thành viên chưa có tài khoản hoặc yêu cầu đến từ bên ngoài | Chủ trọ chọn đúng cơ sở, hồ sơ và cá nhân. Chủ trọ ghi nhận việc đối chiếu danh tính trực tiếp và kiểm tra ủy quyền nếu có đại diện. Ảnh CCCD ở ngoài Trozy. |
| Số điện thoại và email liên hệ trong hồ sơ thuê | Xét từng trường. Người có dữ liệu đã rời phòng, đã tất toán và trường đó không còn cần cho yêu cầu đang xử lý. Với thành viên ở cùng phòng, xét đúng hồ sơ cá nhân và chủ trọ xác nhận phần nghĩa vụ của người đó. |
| Email đăng nhập, hợp đồng, hóa đơn, biên nhận, sổ thu chi, cọc, bàn giao, minh chứng, nhật ký và loại chưa có quy tắc | Giữ dữ liệu và nêu lý do. Chính sách phiên bản này không ấn định thời hạn lưu trữ chung. |
| Thực hiện | Chủ trọ xem trước từng mục và xác nhận. Máy chủ kiểm tra lại trước khi ghi trong cùng giao dịch. Có thể giữ toàn bộ, xử lý một phần, hủy hoặc từ chối. Nhật ký ghi người thực hiện và kết quả. Với người gửi bên ngoài, chủ trọ tải phiếu, trả kết quả trực tiếp và ghi nhận đã giao. |
| Nhận bản sao dữ liệu | Chủ trọ ghi nhận người yêu cầu và loại dữ liệu, đối chiếu danh tính, kiểm tra ủy quyền, xem trước rồi tải tệp JSON trong 24 giờ. Tệp chỉ gồm dữ liệu người thuê đó được phép xem, không có thông tin người ở cùng. Thành viên cùng phòng chỉ nhận hồ sơ của mình. Tài khoản đang liên kết được báo khi có bản sao. |

[Mã xử lý UC67](../../src/backend/privacy-requests.mjs) · [Kiểm thử chính sách UC67](../../tests/privacy-requests.test.mjs)

### Tách tài khoản khi trả phòng · Quyết định ngày 28/12/2026

Khi chủ trọ đã đóng lượt thuê và không còn khoản cần xử lý, Trozy tách tài khoản người thuê khỏi hồ sơ cũ. Người thuê đăng nhập bằng email cũ và nhập mã mời của chủ trọ mới. Quyết định này thay luồng xem lại chứng từ sau khi hợp đồng kết thúc (UC44, luồng thay thế 2) kể từ lúc tài khoản được tách.

| Nội dung | Cách Trozy xử lý |
| --- | --- |
| Điều kiện tách | Hồ sơ đã rời phòng, hợp đồng đã đóng, không còn hóa đơn chưa thu đủ, báo chuyển khoản chờ đối soát, tiền trả dư, tiền cọc, khoản phí hoặc quyết toán dang dở. Không còn yêu cầu dữ liệu UC67 đang chờ. Kết quả UC67 chưa đọc được giữ tối đa 7 ngày. |
| Khi còn việc dang dở | Tài khoản vẫn liên kết và xem được chứng từ theo UC44. |
| Tài khoản giữ lại | Tên chủ trọ, cơ sở, phòng, ngày bắt đầu và ngày kết thúc. |
| Chủ trọ giữ lại | Hồ sơ thuê, hợp đồng, hóa đơn, biên nhận, cọc và nhật ký. |
| Báo trước | Đề nghị quyết toán và thông báo hoàn cọc nhắc người thuê tải chứng từ trước khi đóng lượt thuê. |
| Truy thu sau khi tách | Chủ trọ tải PDF gửi trực tiếp và ghi nhận tiền tại hóa đơn. |
| Yêu cầu UC67 sau khi tách | Chủ trọ ghi nhận như yêu cầu từ bên ngoài và đối chiếu danh tính trực tiếp. Người thuê cũ xin lại chứng từ qua yêu cầu nhận bản sao. |

[Mã tách tài khoản](../../src/backend/tenant-release.mjs) · [Kiểm thử](../../tests/tenant-release.test.mjs)

### Đối chiếu PA3 ngày 28/12/2026

| UC | Phần đã bổ sung |
| --- | --- |
| UC03 | Chỉ lần đăng nhập sai mới tính vào giới hạn 8 lần trong 15 phút. |
| UC18, UC25, UC35, UC56 | Chủ trọ được báo khi có liên kết tài khoản, đề nghị về hợp đồng, yêu cầu hỗ trợ và yêu cầu rà soát hóa đơn mới. |
| UC06 | Tài khoản chưa liên kết đặt được ảnh đại diện. |
| UC13 | Đổi trạng thái phòng có lý do trong nhật ký. Phòng có hợp đồng chờ hiệu lực không ngừng sử dụng được. |
| UC17, UC22, UC60 | Xe đi theo người thuê khi chuyển phòng. Trả phòng kết thúc xe, lịch tiện ích và phiếu sửa chữa còn chờ xác nhận. |
| UC20 | Chủ trọ hủy được hợp đồng chờ hiệu lực, nhập lý do, số cọc hoàn và số giữ lại. Tổng hai số phải bằng tiền cọc đang giữ. Ngày lập hóa đơn đặt theo cơ sở như UC09. |
| UC21, UC22 | Chủ trọ thấy đề nghị gia hạn hoặc trả phòng ngay ở hợp đồng, biểu mẫu điền sẵn theo đề nghị. |
| UC28 | Người thuê được báo khi cần chụp lại ảnh công tơ. |
| UC38 | Lọc công nợ theo kỳ, chọn nhiều phòng và nhắc trong một lần. |
| UC53–UC55 | Email áp dụng cho mọi thông báo mới theo tùy chọn của người nhận. Lọc thêm loại Hỗ trợ và Cảnh báo điện nước. |
| UC57 | Lọc yêu cầu theo loại và phòng. Từ chối và mở lại yêu cầu kèm lý do. |
| UC61 | Tiện ích có giờ mở cửa. |
| UC67 | Chủ trọ xuất bản sao dữ liệu cho người yêu cầu đã được đối chiếu. |

[Kiểm thử nghiệp vụ](../../tests/notices-and-cleanup.test.mjs) · [Kiểm thử giao diện](../../tests/unit/request-decisions-ui.spec.mjs) · [Kiểm thử Worker](../../tests/cloudflare-workload.test.mjs)

### Kiểm chứng

Ngày 09/12/2026, sổ PA5 của nhóm có 451 ca riêng cho 72 UC phát hành. Đã bổ sung luồng ngừng gửi xe theo kỳ (UC60), giá và số lượng dịch vụ người thuê nhìn thấy (UC31), ghi chú và điều chỉnh khoản chưa phát hành (UC30/32), cùng cách chọn cấu hình điện nước theo kỳ (UC26/29/32). [Kết quả 09/12](../test/PA5-KET-QUA-20261209.md) được lưu riêng. Từ 25/12, nhóm dùng [phiếu thử theo từng người](../../pa/PA5/Thu-tay/README.md).

Bộ kiểm thử trên máy sau khi tích hợp UC67 đạt 272/272 ca. Bảy ca UC67 kiểm tra quy tắc từng trường, giới hạn quyền truy cập, thay đổi sau khi xem trước, hoàn tác và thao tác xác nhận trên giao diện.

Đợt đối chiếu PA trước khi bổ sung UC67 đã chạy bộ kiểm thử Node trên dữ liệu cô lập, đạt 265/265. Bản build TypeScript/Vite thành công với cảnh báo một số gói JavaScript vượt 500 kB sau khi rút gọn. Kiểm tra giao diện đạt 134 lượt hiển thị trang theo vai trò/cơ sở, 23 nhóm điều hướng, 48 ca tương tác AI, 7 nhóm nhập chỉ số và 5 nhóm tổng hợp phòng/xuất Excel.

Bảng ghi độ phủ chức năng của mã cục bộ. Các liên kết kiểm thử chỉ ra luồng đã tự động hóa. Nghiệm thu từng luồng thay thế của 73 UC và kiểm thử nhà cung cấp thật trên bản phát hành cần biên bản riêng.
