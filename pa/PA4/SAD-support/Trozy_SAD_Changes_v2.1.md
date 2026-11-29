# Thay đổi SAD Trozy từ PA3 v1.4 đến PA4 v2.1

Nhóm 11 · 28/11/2026

Bản gốc là [SAD PA3 v1.4](../../PA3/Trozy_Software_Architecture_PA3_Revised_English.docx), bản nộp là [SAD PA4 v2.1](../Trozy_Software_Architecture_PA4_v2.1.docx). Hai chặng dưới đây dùng **số phiên bản của SAD**. Đặc tả use case nộp ở PA3 có số phiên bản riêng là v2.0.

Ở v1.4, nhóm đã mô tả phạm vi, các ràng buộc, mô hình use case và kiến trúc logic trong mục 1–4. Figure 1–43 đã có, bao gồm mô hình lớp và dữ liệu. Mục 5 *Deployment* và mục 6 *Implementation View* mới có tiêu đề. Nhóm xác nhận không nhận góp ý của TA cho PA3.

## Từ v1.4 đến v2.0 · Đồng bộ mục 1–4 với yêu cầu đã chốt

Lịch sử sửa đổi trong SAD ghi nhận sáu nội dung dưới đây ở mốc v2.0. Căn cứ đối chiếu gồm [Vision PA2 v2.0](../../PA2/Team11_Trozy_Vision_PA2_Version_2.0_Polished.docx), [Software Development Plan PA2 v2.0](../../PA2/rup_sdpln_sp%20%282.0%29.docx) và [đặc tả use case PA3 v2.0](../../PA3/Use%20case%20model%2C%20specifications%20%28PA3%29.docx).

| Mục trong SAD | Thay đổi so với PA3 v1.4 |
| --- | --- |
| §1.2 · Phạm vi sản phẩm | Cụ thể hóa đối tượng là cơ sở cho thuê khoảng 5–30 phòng, một chủ trọ có thể quản lý nhiều cơ sở. Xác định các chức năng ngoài phạm vi gồm đăng tin và tìm phòng, môi giới, tài khoản nhân viên, cổng thanh toán thực, chữ ký điện tử có giá trị pháp lý, trò chuyện thời gian thực và ứng dụng di động native riêng. |
| §2, §4.2 · Xác thực | Làm rõ quy tắc xác minh email và khôi phục mật khẩu. Mã gắn với tài khoản, mục đích và email đích, có hạn dùng và chỉ dùng một lần. Email thay thế chờ xác minh. OTP khôi phục chỉ cấp quyền đặt lại mật khẩu. |
| §2, §4.4 · Minh chứng công tơ | Làm rõ luồng chủ trọ cung cấp ảnh, đối chiếu ảnh gốc và xác nhận chỉ số phục vụ tính tiền. Quyền người thuê gửi ảnh cho chủ trọ duyệt được ghi tiếp ở mốc v2.1. |
| §1.2, §4.7 · Phiếu hỗ trợ | Xác định kênh trao đổi giữa người thuê và chủ trọ là phiếu hỗ trợ bất đồng bộ, có trả lời, đính kèm và mở lại phiếu. |
| §2 · Kế hoạch triển khai | Ghi rõ M21 (cấu hình và quản trị dữ liệu) thuộc Build 3 trong kế hoạch. B02 và B03 thuộc Build 2, B04 thuộc Build 3, B05 thuộc phạm vi nghiên cứu. |
| §2, §4.10 · Ngưỡng cảnh báo | Làm rõ quan hệ giữa cấu hình ngưỡng cảnh báo và việc đánh giá tiêu thụ bất thường ở UC70/B02. Cách chọn kỳ so sánh và ngưỡng mặc định của bản triển khai được mô tả ở v2.1. |

## Từ v2.0 đến v2.1 · Cập nhật theo hệ thống và hoàn thiện PA4

### Mục 1–4 · Luồng nghiệp vụ và kiến trúc logic

| Vị trí | Thay đổi được ghi trong SAD v2.1 |
| --- | --- |
| §1–3, Figures 4 và 9 · Phạm vi và tác nhân | Giữ mô hình PA3 gồm 2 tác nhân, 23 mô-đun và 73 use case. Figure 4 ghi quyền người thuê gửi ảnh gốc. Figure 9 ghi quyền người thuê đã liên kết tự gửi yêu cầu xóa và trạng thái nghiên cứu của UC64/B05. §2 phân biệt mốc Build theo kế hoạch với các chức năng đã có, gồm B04, xuất dữ liệu theo phạm vi, xóa thông tin liên hệ đủ điều kiện và nhật ký truy cập. |
| §4, Figure 10 · Kiến trúc ba lớp | Mô tả hai môi trường dùng chung quy tắc nghiệp vụ và phân quyền. Bảng giao tiếp phân biệt Worker dùng D1/KV và Node dùng SQLite, đồng thời chỉ rõ đường gọi Gemini, bộ đọc công tơ Python, email và VietQR. |
| §4.2 · Đăng ký và liên kết người thuê (UC01, UC02, UC18) | Bổ sung hai điểm nhập mã mời cho người thuê, khi đăng ký hoặc trong mục Tài khoản sau đăng nhập. Khi tài khoản đã xác minh email và mã còn hiệu lực, hệ thống liên kết ngay nếu email hồ sơ trống hoặc trùng khớp. Nếu khác, chủ trọ quản lý hồ sơ phải duyệt. Khi duyệt, hệ thống liên kết tài khoản, ghi email đã xác minh vào hồ sơ và dùng hết hiệu lực mã trong cùng giao dịch. Khi từ chối, mã cũ mất hiệu lực và người thuê cần **mã mời mới** để gửi lại. Người thuê xem kết quả trong mục Tài khoản. Luồng đăng ký công khai của chủ trọ xác minh email trước khi nhập hồ sơ, mật khẩu và xác nhận đồng ý. |
| §4.3, Figure 13 · OCR hợp đồng (UC16) | Trình duyệt đọc ảnh và sàng lọc ngay trên thiết bị, từ chối ảnh CCCD hoặc trang thiếu dấu hiệu hợp đồng thuê. Sau khi chủ trọ đồng ý, API kiểm tra lại phần chữ đã lọc rồi gửi phần chữ đó đến Gemini. Ảnh gốc ở lại thiết bị. Chủ trọ đối chiếu và chọn từng trường trước khi lưu. [Figure 13](Figure_13_Contract_OCR.png) |
| §4.4, Figures 34–35 · Công tơ (UC27–UC29, B03) | Người thuê đã liên kết được gửi ảnh gốc cho đúng phòng và kỳ thuê. Hệ thống ghi riêng người gửi và người duyệt. Chỉ chủ trọ được đối chiếu ảnh, sửa đề xuất OCR và chốt chỉ số để lập hóa đơn. Node có OCR thử nghiệm. Trên Worker, chủ trọ duyệt thủ công và dữ liệu ảnh hết hạn sau một tháng lịch. Độ chính xác 90% trên ít nhất 100 ảnh tốt là mục tiêu kiểm thử. |
| §4.6, §4.11 · Thu tiền và hóa đơn (UC37, UC39) | Gửi lặp một báo chuyển khoản hoặc xác nhận thu sẽ trả lại kết quả hiện có. Một lần xác nhận ghi một biên nhận và một bút toán thu. Khi số dư hoặc phiên bản hóa đơn thay đổi, chủ trọ phải đối chiếu lại. Hệ thống lưu bản chụp trước điều chỉnh để truy vết và xuất PDF của phiên bản hiện hành kèm lịch sử điều chỉnh. |
| §4.8 · Nhắc hạn (UC54) | Phân biệt lịch chạy theo môi trường. Node kiểm tra hằng ngày. Worker kiểm tra hằng giờ và ngăn gửi lặp trong cùng giai đoạn nhắc. |
| §4.9, §4.11, Figures 20 và 39 · Quản trị dữ liệu (UC67) | Khôi phục ảnh Figure 20 trong bản PA4. Người thuê đã liên kết có thể yêu cầu xóa dữ liệu của chính mình. Chủ trọ cũng có thể tiếp nhận yêu cầu bên ngoài, xác minh danh tính và thẩm quyền rồi duyệt từng trường. Chỉ email liên hệ và số điện thoại của hồ sơ thuê đủ điều kiện được xóa. Figure 39 phân biệt tệp JSON xuất theo phạm vi có tham chiếu tệp với bản sao lưu SQLite cục bộ. |
| §4.10 · Cảnh báo tiêu thụ (UC70/B02) | Khi chốt, hệ thống so mức tiêu thụ với trung vị theo ngày của 3–6 kỳ trước đủ điều kiện, điều chỉnh theo độ dài tháng. Ngưỡng mặc định là 50%, có kiểm tra thêm độ biến động và mức thay đổi tuyệt đối. Cảnh báo được lưu theo kỳ, có nhật ký và trạng thái đã đọc riêng cho từng người nhận có quyền. |

Các quyết định nghiệp vụ bổ sung sau khi nộp PA3 được ghi trong [bảng đối chiếu chức năng của nhóm](../../../docs/requirements/FEATURE-COVERAGE.md).

### Mục 5–6 · Nội dung bổ sung so với PA3

| Vị trí | Nội dung hoàn thành ở v2.1 |
| --- | --- |
| §5 Deployment, Figure 44 · Web công khai | Bổ sung sơ đồ trình duyệt máy tính và di động, Cloudflare Worker, D1 lưu bản ghi và thông tin tệp, KV lưu nội dung tệp, lịch chạy tự động, email và VietQR. Với UC16, sơ đồ đặt OCR ở trình duyệt và ghi rõ Gemini nhận phần chữ hợp đồng đã lọc để đề xuất trường. [Figure 44](Figure_44_Cloudflare_Deployment.png) |
| §5 Deployment, Figure 45 · Chạy cục bộ | Bổ sung sơ đồ Node.js 24+ phục vụ giao diện và API, SQLite cục bộ, bộ đọc công tơ Python tùy chọn và các dịch vụ ngoài. Người đọc có thể xác định bước nào của B03 chạy trên máy cục bộ. [Figure 45](Figure_45_Local_Deployment.png) |
| §6 Implementation View | Bổ sung cây thư mục và ánh xạ các thành phần ở §4 sang mã nguồn. Cây chỉ ra frontend, backend Node, Cloudflare Worker, logic dùng chung, AI/OCR, migration D1, tệp công khai, kiểm thử, CI, đầu ra build và dữ liệu cục bộ. |

Bìa, lịch sử sửa đổi, đầu trang và mục lục đã cập nhật cho PA4 v2.1. Bản nộp có 45 hình đánh số liên tục, trong đó Figures 44–45 là hai sơ đồ triển khai bổ sung sau PA3.
