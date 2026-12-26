# Chạy lại kiểm thử cục bộ PA0–PA5

Bộ này dùng riêng cho bản làm việc ngày 13/12/2026. Tất cả đường dẫn lệnh tính từ gốc Trozy trên Windows. Chỉ dùng dữ liệu mẫu và máy chủ 127.0.0.1. Không chạy trên máy chủ của nhóm. Tệp [prepare.py](prepare.py) kiểm tra dấu SHA-256 của gói PA4 và từng kịch bản đã chỉnh cho môi trường kiểm thử, chỉ ghi vào thư mục mới `tmp/pa-audit15`. Giữ bản gốc trong `pa`. Không chép lại kết quả cũ trong ZIP vào nơi chạy.

Cần Node 24 và thư viện đã có của dự án, Chrome đã cài trên Windows, Playwright dùng chung của máy này, WebKit trong `.cache/playwright`. Kịch bản L6 có đường dẫn tuyệt đối cho Playwright, Chrome và Python của máy thử. Nếu đổi máy, đối chiếu lại đường dẫn trước khi dùng. Tài liệu và dữ liệu thử không chứa thông tin đăng nhập thật.

```powershell
$runner = 'docs/test/pa0-pa5-20261213/runner'
$python = 'C:/Users/Admin/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
& $python -B "$runner/prepare.py" --check
& $python -B "$runner/prepare.py"
if ($LASTEXITCODE -ne 0) { throw 'Không tạo được thư mục thử mới' }
$local = 'tmp/pa-audit15'
node scripts/run-project.mjs node_modules/vite/bin/vite.js build --outDir "$local/mapped" --sourcemap hidden --minify false
node scripts/run-project.mjs node_modules/vitest/vitest.mjs run --config "$local/vitest.config.mjs"
node scripts/run-project.mjs node_modules/vitest/vitest.mjs run --config "$local/spec.config.mjs"
$drivers = Get-Content -Raw -Encoding UTF8 "$local/drivers.json" | ConvertFrom-Json
foreach ($test in ($drivers + @('extra','paper2','exit','baseline','race'))) {
  node scripts/run-project.mjs "$local/replay.mjs" $test
}
node scripts/run-project.mjs "$local/measure.mjs"
node scripts/run-project.mjs --test tests/*.test.mjs
node scripts/run-project.mjs scripts/check-pages.mjs
node scripts/run-project.mjs node_modules/typescript/bin/tsc --noEmit
```

Để kiểm tra WebKit, dùng một phiên PowerShell con, đặt các biến dưới đây trong phiên đó. Đường dẫn bản dựng cần là đường dẫn tương đối bên trong dự án. Kịch bản dùng `pageFor` đã chặn yêu cầu ngoài máy thử. Đóng phiên con sau khi chạy.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = (Resolve-Path '.cache/playwright').Path
$env:TROZY_QA_DIST = 'tmp/pa-audit15/dist'
$env:SMTP_HOST = ''
$env:GEMINI_API_KEY = ''
$env:TROZY_AI_AUTO_START = 'false'
$env:TROZY_METER_AUTOMATIC_ENABLED = 'false'
node scripts/run-project.mjs node_modules/vite/bin/vite.js build --outDir tmp/pa-audit15/dist
node scripts/run-project.mjs tmp/pa-audit15/wk.mjs
```

- Kịch bản `replay.mjs` bắt đầu với một SQLite trong bộ nhớ cho mỗi tiến trình. Chạy L6 theo ngày giả lập 29/11 với các nhóm dùng ngày cố định trong sổ, gồm cả đồng hồ trình duyệt khi cần. Những ca mới dùng ngày thực của lượt thử. Các mốc có tháng cụ thể sẽ cần dữ liệu tương đương khi thử vào ngày khác.
- Đọc từng tệp JSON, số mã và thông báo `RUNNER`. Bộ L6 bắt lỗi theo nhóm nên thoát 0 vẫn có thể thiếu ca hoặc có kết quả sai. Các kịch bản bổ sung ghi cả `pass:false`. Kịch bản `billing` giữ kiểm tra cũ về ngừng phí xe để so với `extra`. Kiểm tra đầu vào kiểm soát, kết quả tháng hiện tại và tháng kế tiếp. Bộ `spec.config.mjs` giữ ngưỡng 80% nên có thể trả mã khác 0 ngay cả khi mọi ca đều qua.
- Xem [đối chiếu từng mã](../cases.json). Đối chiếu thêm `proof.pdf` với `invoice-id.txt`, phiên bản 2, 3.955.000, 3.965.000 và lý do “PA4 agreed service adjustment”. UC52-TC09 kiểm tra hai trạng thái phòng từ kết quả UC52-TC01. UC39-TC01 chỉ có bằng chứng chuyển khoản mô phỏng. Các điều kiện vượt phạm vi kịch bản được ghi trong báo cáo.
- Đo hệ thống bằng Node Inspector và Chrome V8 qua Playwright, gộp theo URL bằng `@bcoe/v8-coverage`, ánh xạ lại mã nguồn bằng `ast-v8-to-istanbul` và bản đồ nguồn Vite, tổng hợp với `istanbul-lib-coverage`. Ghi nhận quá trình khởi tạo và tạo dữ liệu mẫu. Dùng cùng tập 101 tệp JS/TS của cấu hình Vitest, chỉ lấy mẫu số từ Vitest cho các tệp chưa được nạp. Cách biến đổi mã khác nhau có thể cho số câu lệnh khác nhau. Không gộp lượt WebKit, bộ Node độc lập, Python, thử tải hoặc bộ hồi quy cũ vào con số hệ thống.
- Độ phủ chỉ phản ánh bộ kịch bản này. Lần đo đầu chưa lấy được phần hàm của Chrome, đã sửa bộ thu và chạy lại toàn bộ các nhóm trình duyệt. Tệp [system.json](../system.json) chứa danh sách nguồn và số đếm từng phần. Không dùng số dòng có chạy để suy ra mọi nhánh nghiệp vụ chính xác.
- Các ca cũ được chạy lại riêng với Chrome theo [hướng dẫn đợt trước](../../QA-TON-DONG-20261213.md), gồm money, ledger, draft, booking, bounds, sync và questions. Bộ [kết quả biên](../edge.json) lưu các lần chạy này bên cạnh race và wk.
