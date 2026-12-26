# Trozy · Kết quả sửa lỗi và kiểm thử độc lập ngày 13/12/2026

**Kết luận.** Các lỗi trong [báo cáo trước](QA-DOCLAP-20261213.md) đã được xử lý trên bản làm việc cục bộ. Lượt kiểm tra cuối không tái hiện được ba lỗi ghi tiền hai lần. Có thể tiếp tục thử nghiệm có kiểm soát với hai vai trò. Kết quả này chưa chứng nhận môi trường vận hành thực tế.

- [Kết quả nghiệp vụ, trợ lý, độ bao phủ và từng lần đo tải](qa-khacphuc-20261213/ket-qua.json)
- [Dữ liệu 1.032 lượt kiểm tra bố cục](qa-khacphuc-20261213/bo-cuc.json)
- [Bằng chứng trước khi sửa](qa-doclap-20261213/ket-qua.json)

## 1. Đối chiếu sổ và hóa đơn

Cách thử chính dùng hai phiên chủ trọ và người thuê riêng. Máy chủ nhận và ghi thành công, trình duyệt mất phản hồi và người dùng bấm lại. Kiểm tra cả số tiền, số dòng được tạo và dữ liệu khi đọc lại.

| Tình huống | Trước | Sau, cùng kết quả trên Chrome và WebKit |
|---|---|---|
| Hoàn tiền mặt 25.000 đ | Số đã trả giảm 50.000 đ | Giảm 25.000 đ ở cả hai phiên, một bút toán |
| Ghi chi thủ công 80.000 đ | Hai dòng tổng 160.000 đ | Một dòng 80.000 đ |
| Dùng 30.000 đ từ số dư 200.000 đ | Còn 140.000 đ | Còn 170.000 đ, không ghi thêm tiền mặt |
| Ghi thu 50.000 đ, ca đối chứng | Đúng | Vẫn chỉ tăng 50.000 đ |

Mỗi lần mở biểu mẫu mới tạo một mã thao tác. Bấm lại trên cùng biểu mẫu sẽ dùng cùng mã. Máy chủ lưu mã, dấu xác thực nội dung và tham chiếu bản ghi trong cùng giao dịch SQLite hoặc lô ghi D1. Khi gửi lại, máy chủ kiểm tra quyền, trả tham chiếu đã lưu và đọc trạng thái hiện tại. Đổi nội dung dưới cùng mã sau khi đã ghi sẽ bị từ chối với HTTP 409.

**Kiểm tra bổ sung.** Hai phiên chủ trọ cùng gửi một mã cho hoàn tiền, phân bổ và hoàn nốt số dư, chỉ có một lần ghi mỗi thao tác. Hai mã khác nhau cùng hoàn 50.000 đ hợp lệ đều được ghi. Mô phỏng D1 cục bộ xác nhận hai yêu cầu ghi chi xung đột chỉ tạo một bản ghi. Khi kèm chứng từ, thử gửi 83.000 đ, mất phản hồi, đổi thành 84.000 đ thì bị chặn. Trả về số cũ và gửi lại vẫn chỉ có một chứng từ và một dòng 83.000 đ.

**Giới hạn quan trọng.** Đóng biểu mẫu, tải lại trang rồi mở biểu mẫu khác tạo mã mới. Máy chủ vẫn chấp nhận công cụ cũ không truyền mã để tương thích. Khi chưa biết lần đầu đã lưu chưa, cần đối chiếu sổ trước khi nhập mới. Các bản ghi bị trùng từ trước không tự được điều chỉnh. Lượt này không truy cập sổ thật.

## 2. Hai vai trò và các trạng thái dễ sai

| Phần việc | Đã kiểm chứng |
|---|---|
| Tiện ích | Chặn người thuê đặt hôm qua. Mất phản hồi và bấm lại chỉ chiếm một chỗ. Người thứ hai đặt được. Cùng người và cùng khung giờ bị chặn dù đổi mã. Hủy một lịch thì người thứ ba đặt được. Ba người tranh hai chỗ cho kết quả 201, 201, 409. Chấp nhận giờ liền kề, từ chối 24:00–25:00 |
| Hỗ trợ | Một phản hồi chỉ tạo một tin và một thông báo. Người thuê đang soạn khi chủ đóng phiếu nhận 409, số tin giữ nguyên. Mở lại và chủ trả lời được. Thử gửi lại yêu cầu mới vẫn chỉ tạo một phiếu |
| Sự cố | Khi phiếu trước đã lưu, đổi mô tả hoặc ưu tiên rồi gửi lại cùng mã sẽ báo xung đột và hướng dẫn đối chiếu. Phiếu cũ được giữ, thay đổi mới chưa áp dụng. Không còn thông báo gửi thành công sai |
| Hóa đơn | Escape lần đầu chỉ đóng rà soát, lần sau đóng chi tiết. Cuộn được trở lại. Tiêu điểm bàn phím về đúng nút ở cả hai lớp. Mở hóa đơn khác không tự bật rà soát |
| Báo cáo | Khoảng ngày đảo ngược hoặc thiếu ngày bị chặn ở CSV, Excel và in. Khi đảo ngày, ẩn số liệu và bảng sai. Khoảng một ngày hợp lệ bật lại đủ nút. Tải CSV, đọc tệp Excel thật và đối chiếu khớp 8 cột dòng dữ liệu mẫu tháng 10/2026. Đã kiểm tra điều kiện gọi lệnh in, chưa in ra giấy hoặc xác minh tệp PDF do hộp thoại hệ điều hành tạo |
| Sổ thu chi | Tám trường có nhãn liên kết, danh sách phòng lọc theo cơ sở. Nút lưu được khóa khi gửi. Chưa dùng trình đọc màn hình thật |

Quy tắc áp dụng cho những điểm trước đây chưa rõ gồm chặn lịch quá khứ với người thuê theo giờ Việt Nam, giữ khả năng nhập lịch sử cho chủ, yêu cầu mở lại phiếu đã giải quyết trước khi phản hồi và tách khoản chi chung khỏi câu hỏi tài chính của riêng một phòng.

## 3. Trợ lý và giao diện

B01 cục bộ đạt 14/14 kỳ vọng từng chỉ đạt 5/14. Truy vấn “Công nợ P.101 tháng 10/2026” qua HTTP trên cả hai trình duyệt trả đúng 2.037.500 đ, nguồn HD-10-101. Trường hợp chưa xác định được phòng, mã hóa đơn, kỳ hay nhiều phòng sẽ yêu cầu làm rõ hoặc báo không tìm thấy. Đã giữ ca hỏi chuyển phòng theo hội thoại và từ chối phòng ngoài phạm vi người thuê.

Thử thêm sau lần sửa đầu bắt được bốn trường hợp “P101”, “kỳ: 09/2026”, “09/2026” và hỏi công nợ hai tháng. Đã sửa và kiểm tra lại trong [bộ ca lọc phạm vi](../../tests/unit/copilot-scope.spec.mjs). Bộ câu hỏi chọn lọc không đại diện toàn bộ ngôn ngữ người dùng hoặc mô hình trực tuyến.

Đo 43 màn hình mỗi cấu hình, gồm 24 màn chủ và 19 màn thuê. Có 12 cấu hình trên mỗi trình duyệt. Gồm 320, 375, 768, 900, 901, 1.024, 1.101, 1.280, 1.366 và 1.440 px ở cỡ chữ mặc định, thêm 390 px khi cỡ chữ gốc CSS bằng 150% và 200%. Tổng cộng **0/1.032** lượt tràn ngang theo tiêu chí của kịch bản, trong đó 430 lượt tương ứng với 22 lượt bất thường trước đây. Ngưỡng đo là hơn 1 px cho trang và hơn 2 px cho vùng bảng. Đây là phép đo trên dữ liệu mẫu, không thay cho zoom trình duyệt hay thiết bị thật.

- [Phòng trọ ở 901 px](qa-khacphuc-20261213/room-actions.png) hiển thị theo hai cột trong từng phòng. Kiểm tra điểm giữa ba nút của phòng 101 xác nhận chúng không bị lớp khác che.
- [Hóa đơn khi tăng chữ 150%](qa-khacphuc-20261213/chrome-chu-390-invoices.png) giữ được số tiền và hành động. [Tổng quan người thuê](qa-khacphuc-20261213/chrome-dashboard150.png) về đúng 390 px. Thử tách từng thành phần xác định nhãn trạng thái là nguyên nhân tràn ngang 18 px trước đây.
- [Báo cáo khi ngày không hợp lệ](qa-khacphuc-20261213/webkit-report.png) hiển thị cảnh báo thay cho dãy số 0. Ở mức 200%, tên mô hình trợ lý từng tràn 26 px trên Chrome đã được cho xuống dòng.

## 4. Hiệu suất dữ liệu ban đầu

So cùng kịch bản HTTP cục bộ với 400 phòng cố định, tăng số phòng có lịch sử. Bộ gửi 10 phiên chạy trên luồng riêng, gồm 1 chủ và 9 người thuê. Giữ các bước kiểm tra tài khoản, số phòng và phạm vi chỉ số. Trước đây mỗi phòng lại tải toàn bộ danh sách. Bản sửa nhóm chỉ số và thông báo một lần trong từng yêu cầu, tra đúng hợp đồng và lịch sử chuyển phòng khi xét người nhận cảnh báo.

| Phòng có lịch sử | Trung vị 10 phiên trước | Trung vị 10 phiên sau | Chậm nhất sau |
|---:|---:|---:|---:|
| 4 | 30,5 ms | 30,5 ms | 44 ms |
| 50 | 121,5 ms | 37 ms | 48 ms |
| 100 | 358 ms | 48 ms | 66 ms |
| 200 | 1.760,5 ms | 60 ms | 93 ms |
| 400 | 7.334 ms | 101 ms | 166 ms |

Với 1.597 bản ghi, số lần đọc danh sách trên mỗi yêu cầu giảm từ 402 xuống 2, tương ứng 641.994 xuống 3.194 lượt bản ghi qua hàm đọc. Một người thuê tải riêng giảm từ 1.261 xuống 28 ms trung vị ba lần. Mỗi mức tải đồng thời chỉ có một đợt ngắn.

**Tình huống tăng tải.** Đưa mức điện kỳ cuối lên cao để sinh cảnh báo, chạy ba đợt 50 phiên. 150/150 yêu cầu đạt kiểm tra. Trung vị 1.099 ms, P95 2.008 ms và chậm nhất 2.224 ms. 787 mã cảnh báo trước và sau giống nhau. Không ngoại suy cho tải liên tục, máy chủ sản xuất hoặc D1 thật.

## 5. Xác minh và tái hiện

- Vitest 48 tệp, 622/622 ca. Câu lệnh 80,67%, nhánh 75,01%, hàm 72,26%, dòng 91,07%. Giữ nguyên ngưỡng 80% cho câu lệnh.
- Node 310/310 ca, 134/134 lượt dựng trang. Các bộ có phần trùng nhau nên không cộng thành tổng ca độc lập.
- TypeScript và Vite thành công. Tệp JavaScript chính 313,59 kB, gzip 98,28 kB. Vẫn có cảnh báo kích thước các gói PDF, phông chữ và Excel.
- Chrome 158.0.8127.108 và WebKit 26.5 trên Windows, mỗi bên 46 điều kiện nghiệp vụ đã đạt. Lượt đầu WebKit từng hết giờ khi bấm phản hồi. Đã tránh giành lại tiêu điểm khi người dùng đã nhập và xác minh trên hai bản dựng sau. Lỗi truy cập không ổn định lúc tải lại ở đợt trước không tái hiện trong lượt cuối.
- Giữ dữ liệu mẫu trong bộ nhớ, tài khoản hai vai trò tách biệt, không gửi thư hay triển khai. Không thử chuyển khoản thật, chất lượng OCR, Safari trên thiết bị Apple hay camera thật. Có [hướng dẫn thiết bị](CAMERA-SAFARI-20261213.md).

Dùng các biến môi trường và lệnh tại mục 6 [báo cáo trước](QA-DOCLAP-20261213.md) trên bản dựng mới. Chạy thêm các lệnh dưới đây, thay chrome bằng webkit cho trình duyệt thứ hai.

```powershell
node scripts/run-project.mjs docs/test/qa-doclap-20261213/independent.mjs chrome
node scripts/run-project.mjs docs/test/qa-doclap-20261213/layout.mjs chrome --extra
node scripts/run-project.mjs docs/test/qa-doclap-20261213/history.mjs --independent --stress
node scripts/run-project.mjs --test tests/*.test.mjs
node scripts/run-project.mjs node_modules/vitest/vitest.mjs run --config tests/unit/vitest.config.mjs
node scripts/run-project.mjs scripts/check-pages.mjs
node scripts/run-project.mjs node_modules/typescript/bin/tsc --noEmit
```

Kịch bản [thử độc lập](qa-doclap-20261213/independent.mjs) đối chiếu tệp, thử chứng từ và bàn phím. [Ca đặt lịch](qa-doclap-20261213/lifecycle.mjs) dùng người thứ ba thử chỗ được giải phóng vì người thứ hai đã đặt thành công sau sửa. [Ca rà soát](qa-doclap-20261213/flows.mjs) kiểm tra riêng từng lần Escape. Các thay đổi giữ kiểm tra kết quả nghiệp vụ và bổ sung điều kiện mới.

