# Kết quả kiểm thử tự động Trozy ngày 07/12/2026

Lượt chạy ngày 08/12 đã kiểm lại các lỗi dưới đây. Xem [kết quả mới và danh sách cần thử tay](PA5-REMAINING-TEST-PLAN.md).

Chạy trên mã nguồn hiện có tại D:\Trozy bằng Node 24.19.0 và Python 3.12.10. Hai ca unit thất bại và ba trong năm script live dừng ở assertion. Hai bộ unit đều dưới ngưỡng độ phủ câu lệnh 80%.

| Bộ | Kết quả |
|---|---|
| Hệ thống, API và tích hợp Node | 287/287 đạt, 0 bỏ qua. Lượt đo coverage cũng đạt 287/287. |
| Unit PA5 JavaScript/TypeScript | 195/197 đạt, 2 lỗi, 0 bỏ qua |
| Unit PA5 Python OCR | 45/45 đạt, 0 bỏ qua |
| Python thử nghiệm OCR ngoài PA5 | 27/27 đạt, gồm hàng chữ số 9, bánh số 8, YOLO 10 |
| Giao diện, render, màu và xuất Excel | 10/10 script đạt |
| AI/OCR live | 2/5 script đạt, 3/5 dừng sớm |
| Production build và Cloudflare Worker dry-run | Cả hai đạt |

Hai bộ Node và Vitest dùng chung 12 ca về bất thường và chất lượng ảnh. Sau khi loại trùng, bộ Node, unit PA5 và ba tệp Python thử nghiệm có **544 ca riêng biệt, 542 đạt và 2 lỗi**. Số này chưa tính các script giao diện và live.

## Các trường hợp chưa đạt

| Phép kiểm | Kỳ vọng và kết quả quan sát |
|---|---|
| [Thử lại đăng nhập](../../tests/unit/auth-screen.spec.mjs#L41) | Sau HTTP 503, lần gọi lại trả 401 cho khách. Màn hình vẫn hiện “Chưa kết nối được máy chủ” thay vì hiện biểu mẫu “Mừng bạn trở lại.” |
| [Lý do từ chối ảnh điện nước](../../tests/unit/meter-ai.spec.mjs#L49) | Chủ trọ yêu cầu chụp lại. Phiếu của người thuê đã chuyển sang rejected, thiếu lý do “Mặt số bị nhòe, vui lòng chụp lại.” và danh sách thông báo rỗng. |
| [Gemini live B01](../../scripts/check-ai-live.mjs#L46) | Hai lượt trong sandbox dừng do kết nối. Lượt có mạng đạt sáu ca rồi dừng ở bản nháp thông báo cắt nước. Mô hình không giữ đủ chi tiết lịch, ứng dụng dùng bản nháp local trong khi test yêu cầu gemini. |
| [Kiểm tra cuối của Gemini live](../../scripts/check-ai-live.mjs) | Chạy riêng đoạn HTTP còn lại trên dữ liệu mẫu mới. Gọi Gemini, lưu lịch sử, tách lịch sử hai tài khoản đều đạt. Assertion cuối phát hiện dấu kiểm tra dữ liệu nghiệp vụ trước/sau khác nhau trong SQLite RAM. Chưa xác định bảng hoặc nguyên nhân. |
| [OCR đọc vùng ảnh](../../scripts/check-meter-reader-live.mjs#L43) | Hai lượt riêng cùng trả HTTP 429 “Bộ đọc đang xử lý ảnh khác” ở bước yêu cầu đọc, kỳ vọng HTTP 200. |
| [OCR tự động sau khi gửi ảnh](../../scripts/check-meter-automatic-live.mjs#L53) | Test yêu cầu needs_setup. Ứng dụng đã chuyển sang processing. Bộ zero-setup xác nhận đọc nền thành công trên ảnh mẫu khi chưa có cấu hình. |

Các bước nằm sau assertion làm dừng hai script OCR chưa được xác minh bởi chính hai lượt chạy đó.

## Độ phủ mã nguồn

| Phạm vi | Câu lệnh | Dòng | Nhánh | Hàm |
|---|---:|---:|---:|
| Unit PA5 JS/TS, tất cả mã thực thi trong src theo Vitest | 21.51% (2729/12682) | 27.03% | 17.82% | 17.28% |
| Unit PA5 Python, src/ai | 61,84% (778/1258) | 778/1258 dòng thực thi | 52,55% | 69,84% (44/63) |
| Hệ thống Node, 54 mô-đun .mjs trong src xuất hiện trong báo cáo V8 | — | 92.81% | 84.03% | 86.86% |

Ngưỡng PA5 là 80% câu lệnh riêng cho JS/TS và Python. Phép đo hệ thống dùng --experimental-test-coverage với --test-coverage-include=src/**. Mẫu số của nó chỉ gồm các mô-đun Node ghi nhận, không gồm giao diện React TSX. Các script UI, live và Python thử nghiệm không xuất báo cáo coverage gộp.

## Những bộ đạt

| Script | Phạm vi đã đạt |
|---|---|
| check:pages | 134 lượt render theo trang, vai trò, cơ sở |
| check:rooms-ui | 8 nhóm phòng và tổng quan |
| check:ui-colors | 87 cặp màu |
| check:readings-entry | 7 nhóm nhập chỉ số |
| check:property-management-ui | 10 nhóm quản lý cơ sở |
| check:support-tickets-ui | 5 nhóm phiếu hỗ trợ |
| check:room-summary | 5 nhóm tổng hợp phòng và xuất Excel |
| check:shell-ui | 26 nhóm tương tác khung ứng dụng |
| check:scroll-navigation | 4 nhóm cuộn và điều hướng |
| check:ai-ui | 49 ca tương tác AI |
| ai:meter-split-check | Tách bộ đọc theo điện/nước, đọc tự động và đọc vùng, kiểm tra quyền và xác minh kết quả trên dữ liệu mẫu |
| ai:meter-zero-setup-check | 8 mẫu. Hai ảnh rõ đọc đúng 00766.4 và 00001.056. Sáu mẫu còn lại chuyển sang needs_review. |

Vite cảnh báo quét phụ thuộc khi đóng máy chủ của một kiểm tra giao diện. Assertions của script đó đều đạt. Lượt kiểm tra giao diện cuối chạy tuần tự. Build có cảnh báo kích thước chunk. Cloudflare chạy ở chế độ dry-run.

## Danh sách từng ca

[Báo cáo PA5 hiện hành](../../pa/PA5/Unit/Ket-qua.md) · [Cách tạo báo cáo chi tiết JS/TS và Python OCR](../../pa/PA5/Unit/README.md)

<details>
<summary>287 ca hệ thống/API đạt</summary>

- AI endpoints require authentication and advertise only implemented local capabilities
- copilot validates selectors, narrows sources and keeps/clears history per authenticated user
- repair classification returns urgent human-confirmed advice without creating or modifying an issue
- removed meter recognition endpoints remain unavailable for every authenticated role
- meter photo uploads and legacy previews preserve actual format and file access
- UC70 finalization delivers scoped alerts before either user opens the dashboard
- utility alerts respect scope, persist per-user review, deduplicate notifications and disappear after correction
- a changed same-ID utility spike invalidates the old review and notification read state
- a tenant with short permitted history cannot erase an owner utility warning during bootstrap
- historical utility warnings can be reviewed only with a valid permitted room and period
- separate electricity and water evidence is persisted, tenant-visible and owner-checked
- announcement drafts preserve selected-room targeting and omit other rooms financial totals
- copilot calculates scoped invoice debt, deposits and actual cash without model arithmetic
- copilot refuses explicit unauthorized selectors and never follows embedded document instructions
- Vietnamese classifier distinguishes appliance leaks, negated hazards, burnt bulbs and live danger
- copilot narrows follow-up room/month context and preserves explicit announcement schedules
- native Ollama client uses local structured chat and validates installed model status
- model cannot invent citation IDs or alter numeric fact block; model context redacts personal data
- Ollama timeout, malformed result and remote URLs fail closed to honest local behavior
- maintenance LLM suggestions require confirmation, enforce hazard floor and reject wrong-room asset
- UC69/70 meter replacements contribute every device to consumption and anomaly history
- B02 normalizes monthly lengths and uses median rather than an outlier-sensitive mean
- B02 respects configurable percentage thresholds and absolute materiality
- B02 insufficient-history summary counts rooms rather than each utility
- B02 zero baselines produce finite absolute alerts without fabricated percentages
- B02 detects material drops and invalid index/continuity but never rewrites source readings
- B02 ignores unconfirmed/future data and maintains property, room and requested-period scopes
- B02 robust spread suppresses noisy baselines instead of treating every fluctuation as anomalous
- B02 missing calendar periods do not pretend a multi-month accumulated meter span is one month
- large scoped export completes in the background and its file belongs to the requesting landlord
- verified tenant without a room can change password and invalidate the old session
- support replies and status changes notify only the other party
- UC67 Node exposes the linked requester’s result and retains contact data during an active tenancy
- UC20 confirms future contracts without occupying a room early or promising it twice
- UC21 prices invoices by the addendum effective date and requires agreement for split months
- UC42 corrects the original receipt, invoice and ledger together and rejects stale confirmations
- UC04 signs out all sessions of the current account only
- UC25 duplicate tenancy requests return the pending ticket and withdrawing it allows a new request
- strict owner and tenant data boundaries
- invoice validation, duplicate prevention and concurrent partial payment
- contract overlap, renewal acknowledgement and move-out settlement
- two-party maintenance workflow, support ticket reopen and notification read state
- only tenants create support tickets while landlords receive and respond within their own scope
- invite linking, local mail tokens, reset invalidation and origin protection
- UC18 Node registers with a different email and links only after scoped approval
- authorized file association, atomic imports and amenity capacity
- due reminders deduplicate, retain read state and follow remaining balances
- itemized service quantities and vehicle fees persist in unpublished invoice drafts
- profile image ownership, gallery ACL and persisted notification preferences
- SMTP delivery uses verified TLS config and local outbox stores success or failure safely
- identity numbers encrypted at rest, persistent and recoverable from full backup
- M06 non-meter billing accepts per-person and fixed rates without finalized readings
- M06 meter replacement before reading entry preserves every meter segment in consumption
- M09 tenant transfer reports remain pending until landlord confirmation
- M10 deposit settlement requires cleared invoices, tenant agreement and payment of excess damage
- one-time fees survive preview, draft, issue and adjustment exactly once
- old meter closing reading cannot precede the last finalized reading
- verified transfer overpayment creates one receipt and a usable credit
- PA3 UC02/06/07 keeps the old email until the exact replacement is verified
- PA3 UC20/24 contract PDF and acknowledgements follow the displayed version
- PA3 UC45–48 saves a single repair report, tracks the proposal and tenant reopening
- UC41 supplemental invoice can coexist with the monthly invoice of the same room
- UC22 repeated termination opens the same inspection draft
- UC47 repair damage links the same charge to a single invoice and retains evidence notes
- UC58 active contract documents cannot be deleted and UC68 logs scoped downloads
- UC34 downloads an issued invoice and keeps other tenancies and drafts private
- UC52 carries an unissued incident charge once to the agreed final invoice
- UC67 exports exactly the selected property and reviewed data types
- UC15 creates separate member profiles, masks IDs and preserves membership identifiers on edit
- UC16 paper OCR is scoped and fills only supported proposals, without saving the image or profile
- UC17 checks a transfer again at confirmation and preserves account, old documents and contract versions
- UC17 checks capacity, records member dates and activates the reviewed split contract
- UC32 generates eligible drafts once and identifies rooms still missing readings
- UC52 final billing in the same period retains the original payment and only bills remaining charges
- UC66 import preview validates duplicates without saving, and UC68 records old and new values
- UC51 preserves handover feedback, updates the agreed date and requires the same inspection to be confirmed again
- meter photos expire one calendar month after upload, clamped to the last day in Vietnam
- Worker publishes a tenant acknowledgement to that landlord’s contract revision
- Worker finishes a queued export in its scheduler and privately serves its JSON
- UC18 Worker serializes decisions, invalidates stale requests and consumes accepted codes
- linked tenant sees their residence before a contract and detects changes to their own support thread
- UC67 Worker scopes linked requests, preserves account email and commits a reviewed partial deletion once
- UC70 Worker finalization saves private alerts and queues email once according to recipient preferences
- UC37/39 concurrent retries return the persisted payment and one ledger entry per receipt
- cloud receipt correction, authorized PDF and all-device logout use the same confirmed figures
- cloud tenant submits a 4 MiB image, owner reviews, unrelated owner cannot read; expiry preserves history
- expired evidence blocks approval, allows a retake and retains the receipt
- stale D1 write rolls back its entire batch
- mail verification uses a private delivery binding; OTP and reset grant are single use
- landlord signup waits for mail, verifies the inbox once and opens an isolated workspace
- a signup request never replaces an existing account or discloses a verification link
- delivery failure retries later and resend works for an unfinished landlord signup
- notification dispatch uses the authorized recipient list and persists delivery
- UC54 cloud reminders go to the linked tenant and owner once per phase and respect channel preferences
- public binary upload enforces size and capacity before any KV write
- UC16 rejects identity and unknown documents before Gemini and sends only screened contract text
- Worker uses Gemini for scoped drafts and saved repair tickets and keeps review manual
- private runtime, cache, business and temp trees are ignored before watching and denied over HTTP
- health and authenticated application responses retain status, JSON, request body and cookies
- a stopped upstream produces bounded JSON 503 instead of an empty Vite 500
- the frontend API surfaces the proxy recovery message and HTTP status through a real request
- real Vite proxy uses the configured API port, preserves JSON/auth and explains an unavailable upstream to the frontend
- development target follows HOST/PORT and refuses malformed ports or target injection
- cleanup never targets a child that has already exited by signal
- API readiness requires Trozy JSON and treats connection refusal as unavailable
- healthy API is reused without spawning or stopping another backend; custom target reaches Vite
- frontend starts only after its owned API is healthy, and an occupied foreign port starts nothing
- normal watch reload downtime remains within the health grace without restarting or stopping Vite
- a dead owned API watcher is restarted a bounded number of times then its frontend stops
- a reused API failure stops only the frontend and never replaces or kills the reused API
- development proxy emits bounded private JSON503 once and never leaks exception details
- empty Vite proxy 500 and HTML gateway failures explain the connection problem
- JSON application errors keep their specific message and HTTP status
- missing routes and malformed error objects have safe status-specific fallbacks
- network failures use the same connection message without exposing diagnostics
- malformed successful responses fail explicitly while valid JSON and request options are preserved
- abort errors during fetch or body parsing are returned unchanged
- frontend API safely distinguishes gateway failures, server messages, invalid data and cancellation
- toGeminiSchema strips unsupported JSON Schema constraints while preserving structure
- Gemini client rotates automatically across free models on 429/503/404 and wraps around after cooldown
- Gemini client supports multi-key auth failover and round_robin rotation mode
- Gemini is unavailable without a key and activates with B01/B04 safety guards
- B03 Tier-2 Gemini Vision fallback runs only when local OCR is uncertain or disabled and preserves all review guards
- camera guideBox ROI hint validates cleanly, stays hidden from tenant receipt, and forwards to local OCR worker
- Gemini endpoint defaults to AI Studio (including AQ. keys), supports explicit vertex mode, and rotates on 400 API_KEY_INVALID
- Gemini requests use the Workers-compatible redirect mode and reject redirects
- automatic HTTP status/profile/retry are owner-only and jobs never leak into tenant receipt, bootstrap or export
- owner photo upload schedules background reading without holding the upload or changing readings and invoices
- profile updates require optimistic version and stale automatic proposals cannot be approved
- tenant
- owner
- photo submissions and their durable jobs roll back together when queue persistence fails
- shutdown stops accepting connections before waiting for the background worker to finish
- new jobs infer layout without setup; old submissions are not scanned and historical profiles are ignored
- restart resumes a persisted legacy setup-blocked job without scanning old photos or requiring a profile
- automatic ready results remain private proposals and preserve all financial data until image review
- job retries are bounded and manual retry can recover after runtime repair
- shared-reader contention defers more than three times without exhausting inference attempts
- accepted tenant images between three and five MB support automatic reading, preview and manual fallback
- processing is serialized; shutdown cancels and restart recovers only durable jobs
- expired process leases recover after restart, while a live lease cannot be stolen
- a profile change and source/version races discard late results and invalidate prior proposals
- reject worker mismatch
- reject worker mismatch
- reject worker mismatch
- reject worker mismatch
- reject worker mismatch
- reject worker mismatch
- reject worker mismatch
- malformed automatic configurations and fabricated ready evidence fail closed
- billing
- tenancy
- baseline
- owner polling hides ready proposals after billing, tenancy or baseline changes
- source
- version
- source and submission changes during inference cannot persist a late automatic proposal
- explicit layout profiles survive the engine split while stale jobs/proposals require an engine-correct retry
- electric
- water
- automatic proposals from missing or replaced reader and locator models are hidden and cannot be reviewed
- photo capture requires the active tenancy and room-bound evidence without accepting crop instructions
- capture rejects duplicate contents and fake image signatures while keeping original photo bytes
- split is deterministic, grouped and close to 60/20/20
- meter group hash hides owner and room identifiers
- sanitizing removes EXIF and applies orientation to pixels
- addImage dedupes by content and keeps a meter group in one split
- manifest validation rejects a tampered split or label
- scoring separates correct, abstain and the dangerous wrong-ready case
- export keeps only approved items, flags hard cases and writes no identifiers
- val is evaluated freely, test only with --final, wrong-ready is counted
- label tool is token/host guarded, blind for val/test, and records provenance
- flywheel tracks strict full-string matches, zero-setup mode, latency and gemini-vision hard cases
- technical camera quality rejects blank, dark and tiny crops without claiming a reading
- technical camera quality distinguishes visible edges from blur and tolerates printed white backgrounds
- quality calculations are deterministic and reject malformed pixel inputs
- photo-only submissions wait for manual review and only two explicit approvals confirm a reading
- UC70 photo review creates recipient alerts only after both meter readings are approved
- submission authorization rejects client readings, foreign evidence, duplicate photos and fake image signatures
- manual review preserves baseline, active tenancy and version checks
- previously queued photos become reviewable while historical records and source bytes remain intact
- HTTP routes expose manual submissions while removed recognition APIs cannot run
- tenant submission accepts only photos and provides a receipt without owner review values
- photo receipt notifies only the managing owner and duplicate submissions cannot duplicate notices
- historical meter configuration is preserved and cannot authorize an automatic reading
- reader status awaits asynchronous local capabilities before reporting availability
- owner-guided proposals remain private evidence until explicit image and fractional confirmation
- reader authorizes ownership, exact submission evidence and bounded explicit configuration before inference
- version
- file
- expiry
- tenancy
- a proposal cannot survive source, version, expiry or active-tenancy changes
- async inference cannot persist a result after the submission changes
- low-confidence and retake observations cannot be applied; malformed ready evidence fails closed
- preview and model input share one EXIF-normalized raster and original bytes remain intact
- truncated and oversized images are rejected before a worker runs; manual verification remains available
- owner evidence enters the same immutable proposal/review flow without exposing it to a tenant
- missing runtime or a cancelled inference does not persist a proposal or disable manual review
- new HTTP reader endpoints are landlord-only and expose no proposals through tenant bootstrap/export
- electric OCR requires two complete agreeing region/crop observations and never fabricates wheel evidence
- water stays on wheel evidence, and status/locate dispatch uses server-scoped utility and confirmed counts
- legacy electric wheel proposals and stale OCR scope are invalid after the engine split
- electric
- water
- manual proposals require the current model digest when created and reviewed
- meter bridge rejects paths/unsupported bytes/config before spawning and disables gracefully
- automatic worker uses confirmed layout and fresh geometry, preserves zeros at all four rotations
- automatic water reading derives wheel count and fractional boundary from the image without a profile
- production worker ignores inherited GPU training paths and loads project CPU torch
- meter bridge bounds concurrency, kills timed-out workers and removes only its own temp
- meter bridge rejects oversized/malformed worker output and honors cancellation
- water keeps wheels-v2 on a real locked crop and refuses blank pixels
- electric dispatches to official PaddleOCR and preserves complete OCR observations
- UC26–29 photo review uses the installed meter and retains the removed meter consumption
- submission records require the image review service and cannot bypass owner access
- invoice
- tenancy
- manual approval cannot change an invoiced period or a former tenancy
- electric
- water
- tenant photos finish background OCR without a profile or landlord visit and expose period usage only to the owner
- submission returns while no-profile inference is processing and needs no owner trigger
- usage uses a confirmed move-in baseline when no previous verified reading exists
- no baseline
- unverified current
- an absent baseline or unverified current reading never turns an implicit zero into claimed consumption
- 0
- 13011
- a real verified zero baseline remains valid while a decreased proposal never displays negative usage
- 0
- 1
- 2
- 3
- 4
- missing, incomplete or inconsistent inferred-layout evidence cannot create a ready proposal
- printed decimal proof must come from the two selected OCR observations rather than detached strings
- two real OCR observations of the same printed decimal can establish layout without owner setup
- water evidence rejected
- water evidence rejected
- water evidence rejected
- missing or conflicting water reread evidence never creates an image-derived ready proposal
- rejecting an inferred reading never remembers its layout
- failure after remembering layout rolls back reading, profile, review and proposal consumption together
- a changed baseline invalidates both the prepared reading and its calculated usage
- a prepared automatic result remains available when the landlord returns the following day
- UC67 partially fulfills a personal request, leaves ledger and login untouched, and requires a fresh explicit confirmation
- UC67 limits online requests to self, verifies a delegate offline, and isolates member results
- UC67 retains in-use, unsettled and unresolved fields, and records cancellation and rejection
- UC67 rechecks new open cases, rolls back contact removal with its result, and allows safe retry
- project runtime paths survive a Unicode project directory and reject storage outside it
- project launcher isolates and cleans temporary files after child exit 0
- project launcher isolates and cleans temporary files after child exit 7
- Python launcher executes the portable runtime and cleans temporary files after exit 0
- Python launcher executes the portable runtime and cleans temporary files after exit 7
- Python launcher rejects script paths outside the project and interpreter options
- property creation and editing preserve fields, owner boundaries and default settings
- deleting a genuinely empty property removes only its configuration and retains an audit trail
- property deletion refuses every linked business collection without cascading or changing history
- property deletion preserves uploaded evidence even when no business records remain
- archive requires active contracts to end and restore preserves linked history
- the phone home-screen entry starts at the root and serves Android and Apple icons
- lower monthly usage retains cumulative readings and bills the actual 1200 kWh
- monthly entry never bypasses cumulative baseline and negative-usage guards
- same-owner tenants cannot read each other’s private document attachments
- former tenants retain own invoices but cannot read newly shared documents or new room attachments
- replaying a completed checkout cannot release a room rented to someone else
- a future draft cannot create two current active tenancies in one room
- tenant mass assignment cannot change owner, occupant or parking charges
- cross-site mutation origins and unauthenticated reads are rejected
- failed bulk import rolls back rows already processed
- reworked repairs cannot silently diverge from the posted cashbook expense
- multi-room notifications stay inside the chosen property and target rooms
- maintenance asset links must identify equipment in the reported room
- document templates retain version metadata and obey document visibility
- overpayments, credit allocations and both refund paths preserve cash and invoice identities
- issued invoice adjustments preserve receipts and turn excess allocations into spendable credit
- Excel import/export dependency round-trips Unicode, whole-VND values and validation
- production static handler serves SPA entry, CSS and reachable module chunks with proper MIME/cache
- static and API responses keep security headers, private APIs require sessions and static writes are rejected
- static paths cannot expose backend source, sibling files or traversal targets
- malformed URL encoding is a client error rather than an internal server error
- UC67 owner reviews a named member and sees each outcome before the explicit delete button
- UC63 filters issued personal costs by billing month and opens the matching document
- tenant dashboard uses the active tenancy when an earlier draft is present
- tenant dashboard shows the four most recent invoices when all are paid
- a cancelled rating cannot become the default rating for a different issue

</details>

<details>
<summary>tests/anomalies.test.mjs</summary>

- Đạt · UC69/70 meter replacements contribute every device to consumption and anomaly history
- Đạt · B02 normalizes monthly lengths and uses median rather than an outlier-sensitive mean
- Đạt · B02 respects configurable percentage thresholds and absolute materiality
- Đạt · B02 insufficient-history summary counts rooms rather than each utility
- Đạt · B02 zero baselines produce finite absolute alerts without fabricated percentages
- Đạt · B02 detects material drops and invalid index/continuity but never rewrites source readings
- Đạt · B02 ignores unconfirmed/future data and maintains property, room and requested-period scopes
- Đạt · B02 robust spread suppresses noisy baselines instead of treating every fluctuation as anomalous
- Đạt · B02 missing calendar periods do not pretend a multi-month accumulated meter span is one month

</details>

<details>
<summary>tests/meter-image-quality.test.mjs</summary>

- Đạt · technical camera quality rejects blank, dark and tiny crops without claiming a reading
- Đạt · technical camera quality distinguishes visible edges from blur and tolerates printed white backgrounds
- Đạt · quality calculations are deterministic and reject malformed pixel inputs

</details>

<details>
<summary>tests/unit/auth-screen.spec.mjs</summary>

- Đạt · UC03 · người chưa có phiên vào được biểu mẫu đăng nhập
- Đạt · UC05 · khi gửi thư khả dụng, người dùng mở đúng bước yêu cầu mã OTP
- LỖI · Tải ứng dụng · lỗi máy chủ hiển thị nút thử lại, lần thử thành công trở về đăng nhập

</details>

<details>
<summary>tests/unit/billing.spec.mjs</summary>

- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · tổng nháp 4.000.000 có năm dòng tiền và chưa ghi hóa đơn
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC27/32 · điện giữ nguyên
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC27/32 · điện một kWh
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC27/32 · điện 80 kWh
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC27/32 · từ chối chỉ số đi lùi
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · chưa chốt ảnh và số thì chưa lập được nháp tính theo đồng hồ
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · từ chối kỳ 2026-00
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · từ chối kỳ 2026-13
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · từ chối kỳ 11/2026
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · tính theo người đang ở và phí cố định, không đòi chốt công tơ
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · thay công tơ không làm mất sản lượng trước khi thay
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · hợp đồng sai kỳ và vai người thuê không thể tạo hóa đơn
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC30/32 · dịch vụ đúng phòng
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC30/32 · dịch vụ phòng khác
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC30/32 · dịch vụ hợp đồng khác
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC30/32 · dịch vụ ngừng từ tháng lập
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC30/32 · dịch vụ có hiệu lực từ tháng lập
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC30/32 · dịch vụ chưa có hiệu lực
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · dùng giá dịch vụ của kỳ cũ khi đã có lịch sử đổi giá
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · chỉ thu tiền xe đã xác nhận
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · không chấp nhận dòng dịch vụ trùng trong một hóa đơn
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC21 · giá kỳ 2026-10
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC21 · giá kỳ 2026-11
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC21 · giá kỳ 2026-12
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32-TC07 · phụ lục giữa kỳ đòi thỏa thuận và tôn trọng 1.800.000 đã nhập
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · tổng bằng 0 hợp lệ, tổng âm bị từ chối
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC32 · chạy lại theo cơ sở nhận đúng ID nháp cũ
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC34 · hóa đơn quyết toán rỗng không sinh thêm tiền phòng
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC33/34 · phát hành, điều chỉnh và thể hiện cả phiên bản lẫn số tiền trên chứng từ
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC33 · không thể dời roomId khi điều chỉnh
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC33 · không thể dời period khi điều chỉnh
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC33 · chặn phát hành trùng, hủy khi chưa thu và giữ lý do
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC34 · hiển thị lại hóa đơn cũ tính đúng tiền dịch vụ và giảm trừ
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC69 · không suy diễn chỉ số còn thiếu (null) là số 0
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC69 · không suy diễn chỉ số còn thiếu () là số 0
- Đạt · Hóa đơn, giá thuê và điện nước | UC26–UC35 > UC69 · không suy diễn chỉ số còn thiếu (không rõ) là số 0

</details>

<details>
<summary>tests/unit/finance.spec.mjs</summary>

- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · ghi thu 125000 khớp cả số dư, sổ thu và khoản trả dư
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · ghi thu 4000000 khớp cả số dư, sổ thu và khoản trả dư
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · ghi thu 4000001 khớp cả số dư, sổ thu và khoản trả dư
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · gửi lại cùng mã ghi thu chỉ tạo một giao dịch, một biên nhận
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · số tiền bằng 0 bị từ chối trước khi ghi sổ
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · âm bị từ chối trước khi ghi sổ
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · lẻ đồng bị từ chối trước khi ghi sổ
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · số dư cũ bị từ chối trước khi ghi sổ
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · phiên bản cũ bị từ chối trước khi ghi sổ
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · ngày không có thật bị từ chối trước khi ghi sổ
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · phương thức lạ bị từ chối trước khi ghi sổ
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · không ghi thu hóa đơn draft
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · không ghi thu hóa đơn cancelled
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · phân bổ tiền dư cho hóa đơn thứ hai không làm tăng thực thu lần hai
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · biên nhận thực thu thuộc đúng hóa đơn và đúng số tiền
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > KT-10 · báo chuyển 125.000 đ, chủ xử lý confirm
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > KT-10 · báo chuyển 125.000 đ, chủ xử lý reject
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · khoản báo chuyển pending chưa có biên nhận
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > UC37 · khoản báo chuyển rejected chưa có biên nhận
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > Cọc · nhận đúng trần hợp đồng rồi hoàn một phần
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > Cọc · chặn receipt 3500001
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > Cọc · chặn refund 1
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > Cọc · chặn receipt 0
- Đạt · Thu tiền, công nợ, biên nhận và cọc | UC34–UC44 > Cọc · khấu trừ cần có lý do và giữ số đã nhận khi thao tác bị từ chối

</details>

<details>
<summary>tests/unit/frontend.spec.mjs</summary>

- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > readings · landlord · Chỉ số điện nước
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > readings · tenant · Điện nước phòng của tôi
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > payments · landlord · Thanh toán & số dư
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > reports · landlord · Báo cáo tổng hợp
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > profile · tenant · Tài khoản của tôi
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > deposits · landlord · Tiền cọc & hoàn cọc
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > transactions · landlord · Sổ thu chi
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > issues · tenant · Bảo trì & sự cố
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > notifications · landlord · Thông báo
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > tickets · tenant · Yêu cầu hỗ trợ
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > documents · tenant · Tài liệu & nội quy
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > insights · landlord · Tiêu thụ điện nước
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > assistant · landlord · Trợ lý Trozy
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > Hóa đơn draft · tổng 100 · đã trả 0
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > Hóa đơn cancelled · tổng 100 · đã trả 0
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > Hóa đơn issued · tổng 0 · đã trả 0
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > Hóa đơn issued · tổng 100 · đã trả 100
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > Hóa đơn issued · tổng 100 · đã trả 50
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > Hóa đơn issued · tổng 100 · đã trả 0
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > Phòng 101 · tổng hợp chỉ lấy công nợ đã phát hành và chỉ số đã xác nhận
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > API · chuyển đúng đường dẫn, trả nguyên kết quả thành công
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > API · bảo toàn mã 401 và nội dung lỗi do server trả
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > API · bảo toàn mã 404 và nội dung lỗi do server trả
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > API · bảo toàn mã 409 và nội dung lỗi do server trả
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > API · bảo toàn mã 500 và nội dung lỗi do server trả
- Đạt · Màn hình nghiệp vụ với dữ liệu và API thay thế > API · mất mạng hiển thị trạng thái riêng

</details>

<details>
<summary>tests/unit/lease-lifecycle.spec.mjs</summary>

- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC50 · cần cả hai bên xác nhận để lấy chỉ số mở đầu
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC50/51 · phản hồi sai hiện trạng đưa biên bản về nháp và lưu lý do
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC17 · xem trước, đặt lịch rồi hủy chuyển phòng, giữ lượt thuê ban đầu
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC23/54 · nhắc hạn hợp đồng ở đúng biên ba ngày, không nhắc sớm
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC38/54 · quá hạn chuyển trạng thái nhắc, hóa đơn trả đủ gỡ nhắc
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC16 · đọc bản giấy chỉ đề xuất số tiền, ngày và đúng người đang chọn
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC16 · bác ngày hoặc dữ liệu mâu thuẫn (Ngày bắt đầu: 31/02/2026)
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC16 · bác ngày hoặc dữ liệu mâu thuẫn (Giá thuê: 1.000.000)
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC67 · xử lý yêu cầu khi đã tất toán = true
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC67 · xử lý yêu cầu khi đã tất toán = false
- Đạt · Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn > UC36 · cấu hình tài khoản nhận cần đầy đủ BIN và tên chủ tài khoản

</details>

<details>
<summary>tests/unit/meter-ai.spec.mjs</summary>

- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC27–29 · hai ảnh do người thuê gửi, chủ tự xác minh từng loại rồi mới chốt
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > KT-07 · từ chối ảnh có lý do, cho gửi lại, giữ chỉ số đã chốt
- LỖI · Ảnh điện nước, cảnh báo và trợ lý > UC27 · trả lý do chụp lại cho người gửi qua phiếu hoặc thông báo cá nhân
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC27 · bác chưa xem ảnh trước khi cập nhật
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC27 · bác giá trị âm trước khi cập nhật
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC27 · bác số vượt 9 chữ số trước khi cập nhật
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC27 · bác phiên bản cũ trước khi cập nhật
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · người thuê chỉ gửi ảnh, không thể tự nhập kết quả chốt
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · xem trước đề xuất 1522 chỉ so với số đã chốt
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · xem trước đề xuất 1532 chỉ so với số đã chốt
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · xem trước đề xuất 1500 chỉ so với số đã chốt
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · bố cục 6 chữ số, 1 số lẻ
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · bố cục 1 chữ số, 0 số lẻ
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · bố cục 0 chữ số, 0 số lẻ
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · bố cục 12 chữ số, 4 số lẻ
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · bố cục 12 chữ số, 0 số lẻ
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · bố cục 6 chữ số, 6 số lẻ
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC28 · bố cục 3 chữ số, 1 số lẻ
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > Ảnh hết hạn cùng giờ Việt Nam một tháng sau, kể cả năm nhuận 2024-01-30T20:00:00Z
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > Ảnh hết hạn cùng giờ Việt Nam một tháng sau, kể cả năm nhuận 2025-01-30T20:00:00Z
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC69/70 · dữ liệu một tháng được ghi là thiếu lịch sử để so sánh
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC46 · kết quả từ mô hình lỗi dùng phân loại dự phòng và đòi người duyệt
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC46 · bác mô tả ngoài giới hạn (0)
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC46 · bác mô tả ngoài giới hạn (1)
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC46 · bác mô tả ngoài giới hạn (2)
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC72 · công nợ loại hóa đơn nháp và trừ phần đã trả
- Đạt · Ảnh điện nước, cảnh báo và trợ lý > UC73 · soạn nháp không gửi thông báo và giữ giờ người dùng cung cấp

</details>

<details>
<summary>tests/unit/operations.spec.mjs</summary>

- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · một chỗ, đặt trùng giờ bị chặn, hủy rồi có thể đặt lại
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · hai khung giờ tiếp giáp không chiếm chỗ của nhau
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · bác khung giờ 10:00–10:00
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · bác khung giờ 12:00–11:00
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · bác khung giờ 24:01–24:35
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · sức chứa 0
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · sức chứa 1
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · sức chứa 100
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC61 · sức chứa 101
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC45 · gửi lại cùng phiếu chỉ tạo một sự cố và một thông báo
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC47 · không thể đóng ngay một phiếu mới
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > Phiếu hỗ trợ · người thuê gửi, chủ phản hồi, người thuê mở lại sau giải quyết
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > Thông báo · đánh dấu đọc hai lần chỉ có một người đọc
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > Tài sản · ghi nhận một thiết bị tại đúng phòng và đọc lại trạng thái sau cập nhật
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > Cài đặt · không nhận ngày thu thứ 29 của tháng
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC66 · xem trước nhập 2 dòng trùng, báo đúng số dòng Excel và không lưu phòng
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC67 · bản xuất thay đổi sau xem trước yêu cầu tạo bản xem trước mới
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > UC67 · yêu cầu xóa lặp giữ một mã; hủy không xóa dữ liệu liên hệ
- Đạt · Tiện ích, hỗ trợ và vận hành cơ sở > Lưu trú · không nhận phòng đích đang có người ở

</details>

<details>
<summary>tests/unit/storage.spec.mjs</summary>

- Đạt · Lưu dữ liệu và nhật ký > Đọc đối tượng độc lập, sửa bản sao không sửa dữ liệu lưu
- Đạt · Lưu dữ liệu và nhật ký > Xem trước và giao dịch thất bại hoàn nguyên thay đổi
- Đạt · Lưu dữ liệu và nhật ký > Lưu thay đổi có số phiên bản nguồn và thông báo 409 khi dữ liệu đã đổi
- Đạt · Lưu dữ liệu và nhật ký > UC68 · lọc cùng ngày quy ra ranh giới UTC theo giờ Việt Nam
- Đạt · Lưu dữ liệu và nhật ký > UC68 · bác khoảng ngày 2026-02-30 đến 2026-03-01
- Đạt · Lưu dữ liệu và nhật ký > UC68 · bác khoảng ngày 2026-12-05 đến 2026-12-01
- Đạt · Bộ điều khiển liên kết hồ sơ và giao diện gửi thư > UC18 · email hồ sơ new@example.test
- Đạt · Bộ điều khiển liên kết hồ sơ và giao diện gửi thư > UC18 · email hồ sơ different@example.test
- Đạt · Bộ điều khiển liên kết hồ sơ và giao diện gửi thư > UC18 · mã mời hết hạn không tạo yêu cầu liên kết
- Đạt · Bộ điều khiển liên kết hồ sơ và giao diện gửi thư > UC18 · tiếp nhận quyết định approve và lưu kết quả
- Đạt · Bộ điều khiển liên kết hồ sơ và giao diện gửi thư > UC18 · tiếp nhận quyết định reject và lưu kết quả
- Đạt · Bộ điều khiển liên kết hồ sơ và giao diện gửi thư > UC02 · thư xác thực giữ đúng người nhận khi nhà cung cấp chấp nhận
- Đạt · Bộ điều khiển liên kết hồ sơ và giao diện gửi thư > UC02 · gửi thất bại phải báo lỗi

</details>

<details>
<summary>tests/unit/tenancy.spec.mjs</summary>

- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC03 · mật khẩu đúng được nhận, mật khẩu khác và hash cũ hỏng bị từ chối
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC06/07 · hồ sơ trả về có tùy chọn mặc định và giữ lựa chọn người dùng
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC07 · tùy chọn theo kênh (app, {"automatic":true,"kind":"invoice"}, {"invoices":false})
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC07 · tùy chọn theo kênh (email, {"automatic":true,"kind":"invoice"}, {"invoices":false})
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC07 · tùy chọn theo kênh (email, {"kind":"maintenance"}, {"emailNotifications":false})
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC07 · tùy chọn theo kênh (email, {"kind":"maintenance"}, {"maintenance":false,"email_maintenance":true})
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC07 · tùy chọn theo kênh (app, {"kind":"support"}, {"general":false})
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC07 · tùy chọn theo kênh (app, {"source":"utility-ai"}, {"general":false,"alerts":true})
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > Dữ liệu người thuê · invoices {"status":"issued"}
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > Dữ liệu người thuê · invoices {"status":"draft"}
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > Dữ liệu người thuê · contracts {"status":"draft"}
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > Dữ liệu người thuê · documents {"visibility":"landlord"}
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > Dữ liệu người thuê · readings {"confirmed":false,"period":"2026-11"}
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > Dữ liệu người thuê · readings {"confirmed":true,"period":"2026-11"}
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > Dữ liệu người thuê · readings {"confirmed":true,"period":"2025-12"}
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC44 · người đã trả vẫn xem hóa đơn cũ nhưng không còn thấy tiện ích hiện hành
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC15 · thông tin đại diện và thành viên cũ vẫn đọc được và chỉ hiện số đã che
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC16 · lọc chữ trước khi đọc hợp đồng "HỢP ĐỒNG THUÊ\nPhòng: 101\nCCCD: 000000001234"
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC16 · lọc chữ trước khi đọc hợp đồng "THẺ CĂN CƯỚC\nPhòng 101"
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC16 · lọc chữ trước khi đọc hợp đồng "HỢP ĐỒNG THUÊ"
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC16 · lọc chữ trước khi đọc hợp đồng ""
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC24 · xác nhận đúng phiên bản một lần, dù nhấn lại
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC24 · không ghi xác nhận của phiên bản đã hết hiệu lực
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC08 · tạo cơ sở cũng khởi tạo bộ cấu hình riêng cho cơ sở mới
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC12 · cho phép cùng số phòng ở cơ sở khác và chặn trùng trong cùng cơ sở
- Đạt · Tài khoản, hồ sơ, lưu trú và hợp đồng > UC67 · người thuê xem kết quả yêu cầu riêng tư, dữ liệu duyệt nội bộ được lọc

</details>

<details>
<summary>45 ca unit Python đạt</summary>

- meter_layout.LayoutTests.test_bright_row_does_not_hide_extra_red_wheel
- meter_layout.LayoutTests.test_clear_contiguous_red_suffix_supplies_boundary
- meter_layout.LayoutTests.test_detected_count_accounts_for_entire_window_and_refuses_gaps
- meter_layout.LayoutTests.test_electric_margin_cannot_contain_previous_white_glyph
- meter_layout.LayoutTests.test_printed_decimal_requires_two_exact_texts
- meter_layout.LayoutTests.test_shortened_dark_row_is_not_complete_when_previous_wheel_remains
- meter_layout.LayoutTests.test_unknown_and_non_suffix_red_never_guess_zero_or_boundary
- meter_paddle.PaddleMeterTests.test_automatic_numeric_serial_without_kwh_context_is_not_a_meter_reading
- meter_paddle.PaddleMeterTests.test_disagreeing_printed_and_colored_decimal_evidence_is_refused
- meter_paddle.PaddleMeterTests.test_electric_never_dispatches_to_water_models
- meter_paddle.PaddleMeterTests.test_empty_invalid_score_or_mirrored_observations_are_not_promoted_to_evidence
- meter_paddle.PaddleMeterTests.test_guide_box_roi_fallback_requires_kwh_context_and_two_clean_passes
- meter_paddle.PaddleMeterTests.test_manual_selection_can_read_two_region_passes_without_full_photo_text
- meter_paddle.PaddleMeterTests.test_multiple_automatic_rows_and_partial_text_never_get_joined
- meter_paddle.PaddleMeterTests.test_parser_preserves_zeros_and_never_removes_unknown_letters_or_punctuation
- meter_paddle.PaddleMeterTests.test_rotated_auto_fallback_reads_when_upright_has_no_kwh_context
- meter_paddle.PaddleMeterTests.test_rotated_electric_observation_mapping_preserves_valid_ccw_polygons
- meter_paddle.PaddleMeterTests.test_two_complete_passes_must_agree_and_have_real_source_polygons
- meter_paddle.PaddleMeterTests.test_vietnamese_kwh_unit_variants_are_recognized_as_electric_context
- meter_paddle.PaddleMeterTests.test_visible_decimal_conflicting_with_confirmed_layout_is_refused
- meter_paddle.PaddleMeterTests.test_water_never_dispatches_to_paddle
- meter_paddle.PaddleMeterTests.test_without_profile_agreement_on_digits_alone_does_not_guess_scale
- meter_paddle.PaddleMeterTests.test_without_profile_two_explicit_decimal_observations_infer_layout
- meter_automatic.AutomaticWorkerTests.test_automatic_corners_keep_chosen_direction_and_confirmed_count
- meter_automatic.AutomaticWorkerTests.test_geometry_refusal_never_falls_back_to_broad_window
- meter_automatic.AutomaticWorkerTests.test_map_rotated_crop_maps_all_rotations_within_frame
- meter_automatic.AutomaticWorkerTests.test_missing_profile_runs_detection_without_guessing_ambiguous_layout
- meter_automatic.AutomaticWorkerTests.test_multiple_windows_or_missing_window_do_not_select_an_arbitrary_crop
- meter_automatic.AutomaticWorkerTests.test_parse_guide_box_rejects_invalid_and_pads_valid_box
- meter_automatic.AutomaticWorkerTests.test_profile_cannot_supply_old_geometry_or_expected_digits
- meter_automatic.AutomaticWorkerTests.test_reading_direction_needs_unique_evidence_and_margin
- meter_automatic.AutomaticWorkerTests.test_zoomed_candidates_yields_meter_crop_fallback_when_window_zoom_missing
- meter_reader_production.ProductionWorkerTests.test_blank_image_returns_no_reading_before_model_load
- meter_reader_production.ProductionWorkerTests.test_edge_quality_uses_reader_scale_without_upscaling_source
- meter_reader_production.ProductionWorkerTests.test_mirrored_and_crossed_reading_orders_are_refused
- meter_reader_production.ProductionWorkerTests.test_production_mechanical_decoder_preserves_carry_without_history
- meter_reader_production.ProductionWorkerTests.test_source_resolution_cannot_be_invented_by_cell_resize
- ocr_inputs.ContractImages.test_accepted_photo_returns_only_recognized_text_with_bounded_length
- ocr_inputs.ContractImages.test_no_detected_text_returns_empty_list
- ocr_inputs.ContractImages.test_non_image_is_rejected_before_ocr
- ocr_inputs.ContractImages.test_size_above_five_mebibytes_is_rejected_before_ocr
- ocr_inputs.MeterInputs.test_entire_row_may_touch_the_bottom_and_right_edges
- ocr_inputs.MeterInputs.test_incomplete_or_nonfinite_scores_do_not_produce_a_reading
- ocr_inputs.MeterInputs.test_normalization_keeps_dark_and_light_wheels_separate
- ocr_inputs.MeterInputs.test_row_must_fit_original_image_and_wheel_count

</details>

<details>
<summary>9 ca meter-trial-row đạt</summary>

- RowTests.test_complete_row_fits_cells_instead_of_broad_unit_window
- RowTests.test_gap_from_missing_box_plus_stray_cannot_be_interpolated
- RowTests.test_missing_box_is_never_padded
- RowTests.test_no_selected_window_and_source_boundary_are_refused
- RowTests.test_numeric_values_do_not_affect_any_selected_geometry
- RowTests.test_off_row_units_or_tiny_extra_detection_do_not_shift_grid
- RowTests.test_overlapping_alternative_classes_are_one_physical_box
- RowTests.test_seven_contiguous_boxes_cannot_select_six_by_reading
- RowTests.test_two_physical_rows_stay_ambiguous

</details>

<details>
<summary>8 ca meter-trial-wheel đạt</summary>

- WheelTests.test_bad_crop_coordinates_are_rejected
- WheelTests.test_configured_count_mismatch_is_rejected_not_padded
- WheelTests.test_context_uses_neighbouring_pixels_not_a_repeated_tight_crop
- WheelTests.test_leading_zero_and_rounding_are_separate_diagnostics
- WheelTests.test_mechanical_carry_is_resolved_across_neighbours
- WheelTests.test_one_bad_wheel_is_not_hidden_by_confident_neighbours
- WheelTests.test_preprocessing_preserves_red_wheel_dark_strokes
- WheelTests.test_rounding_at_all_nines_is_explicit

</details>

<details>
<summary>10 ca meter-trial-yolo đạt</summary>

- GeometryTests.test_half_turn_is_explicit_and_flips_real_pixels_with_row_bounds
- GeometryTests.test_invalid_geometry_and_invalid_grid_are_rejected
- GeometryTests.test_obb_order_is_geometric_and_half_turn_stays_ambiguous
- GeometryTests.test_reversed_reading_order_is_preserved_from_annotation
- GeometryTests.test_source_boundary_context_is_reported_without_faking_a_full_row
- GeometryTests.test_tilted_manual_row_restores_landmarks_and_keeps_context
- GeometryTests.test_weathered_vertical_annotation_preserves_reading_order
- SelectionTests.test_no_window_and_clipped_window_are_not_selected
- SelectionTests.test_single_window_uses_rgb_reference_runtime_without_saving
- SelectionTests.test_two_windows_stay_ambiguous_instead_of_choosing_largest

</details>

<details>
<summary>Ca của Gemini live</summary>

- Đạt · B01 actual model + exact debt
- Đạt · B01 tenant invoice explanation
- Đạt · B01 semantic document FAQ
- Đạt · B04 actual appliance classification
- Đạt · B04 hazard floor preserved
- Đạt · B01 tenant scope denied locally
- LỖI · B01 custom announcement preserves explicit schedule
- Đạt khi chạy riêng · B01 authenticated HTTP round-trip + persisted history
- LỖI khi chạy riêng · Kiểm tra cuối đối chiếu dữ liệu nghiệp vụ trong RAM.

</details>
