# Bằng chứng kiểm thử độc lập Trozy · 26/12/2026

[Báo cáo và thứ tự sửa](../KIEM-THU-DOC-LAP-20261226.md) · [Bảng 73 UC, 451 mã gốc](doi-chieu.md) · [Ảnh nhân đôi công nợ](anh/A03-danh-sach.png)

| Tệp | Dùng để kiểm tra |
|---|---|
| [probes.json](probes.json) và [ảnh](anh/) | Mã A01–A15, giá trị quan sát, thứ tự yêu cầu, HTTP, UI-A01, UI-A03, UI-A04, UI-A09. Dữ liệu và tên trong ảnh đều là mẫu |
| [uc.json](uc.json) | Tên UC, số thứ tự luồng thay thế, mã kịch bản S và tình trạng từng TC trong danh mục phát hành |
| [unit.json](unit.json) | Tên từng ca Vitest, Node, lần bật lại bộ đọc và Python. Bảy dòng Skipped được kiểm lại ở nodeBridge |
| [system.json](system.json) | Kịch bản, nhóm chạy, thời gian, trình duyệt nếu có, kiểm HTTP. Thời gian chạy ca gồm cả thao tác tự động |
| [coverage.json](coverage.json) | Độ phủ Vitest, hệ thống theo tệp và số liệu Python |
| [performance.json](performance.json) | Thời gian đọc API, các lần tải trang, 41 lượt trang theo vai, thông số và kết quả kiểm tra bản sao. Ba mã nhóm điều hướng được tách ở otherHashes |
| [performance-recheck.json](performance-recheck.json) | Lần đo thứ hai bằng lệnh bên dưới, chỉ mở 41 trang và kiểm tra khôi phục lại trên dữ liệu mới |

## Chạy lại các ca mới

Chạy từ gốc Trozy bằng PowerShell với Node 24 và các thư viện đã cài của dự án. Các lệnh dùng [trình chạy của dự án](../../../scripts/run-project.mjs) để tạo thư mục tạm riêng trong `.runtime/tmp`. API dùng SQLite trong bộ nhớ. Hai chế độ giao diện và hiệu suất tự build vào thư mục tạm. Bài hiệu suất mở hai tệp SQLite chỉ chứa dữ liệu giả lập, có khóa dùng một lần. Các lần chạy mới in kết quả ra cửa sổ lệnh và giữ nguyên bộ kết quả ngày 26/12.

```powershell
node scripts/run-project.mjs docs/test/qa-20261226/run.mjs probes
```

Hai lệnh sau cần Playwright và Chrome. Nếu dùng Playwright có sẵn bên ngoài dự án, trỏ `TROZY_QA_PLAYWRIGHT` tới URL `file:///` của tệp `playwright/index.mjs`. Nếu cài Chrome tại đường dẫn riêng, đặt `TROZY_QA_CHROME` tới tệp thực thi. Không cần khởi động web riêng hay cung cấp tài khoản thành viên.

```powershell
node scripts/run-project.mjs docs/test/qa-20261226/run.mjs web
node scripts/run-project.mjs docs/test/qa-20261226/run.mjs perf
```

Mã thoát của [probes](probes.mjs) và [web](web.mjs) bằng 1 nếu có ca trái kỳ vọng, bằng 2 nếu bộ chạy ghi nhận Error trong ca. Đọc cả JSON và thông báo lỗi nếu tiến trình dừng sớm. Tại bản thử ngày 26/12, probes có 8 Fail và 7 Pass, web có 4 Fail do chủ đích kiểm lại bốn tình huống bất thường. Các ca A04, A05, A11 đặt kỳ vọng thận trọng về tháng quyết toán và truy thu, cần cập nhật sau khi nhóm thống nhất chính sách. A08 kiểm ghi thu trực tiếp, A13 mới xác nhận chính phiếu đã báo.

[Phép đo hiệu suất](perf.mjs) dùng cùng tài khoản mẫu cho nhiều yêu cầu của từng vai. Chạy riêng khi máy ít tải. So sánh cả quy mô, dung lượng JSON, P95, số lỗi và quyền xem dữ liệu. Trường ready đo tới tiêu đề và hai khung hình. Không dùng 5 lần mở trang để suy ra P95 ngoài thực tế. Kết quả chuẩn loại ba mã nhóm điều hướng khỏi 41 trang.

**Mốc thời gian.** Các kịch bản bổ sung dùng dữ liệu tháng 10–12/2026 của Trozy. Nếu dữ liệu mẫu hoặc ngày hiệu lực thay đổi, kiểm tra lại điều kiện đầu vào trước khi kết luận có hồi quy. Cách chạy này chỉ áp dụng cho các ca mới, không ghi đè hay sửa bộ hồi quy lịch sử.

