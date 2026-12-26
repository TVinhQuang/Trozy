# Đối chiếu 73 UC · Trozy · 26/12/2026

[Kết luận và cách tái hiện](../KIEM-THU-DOC-LAP-20261226.md) · [Từng mã và trạng thái](uc.json) · [Các lượt chạy hệ thống](system.json)

Đọc từ PA3 và danh mục kiểm thử ngày 13/12. AF đếm tiêu đề luồng thay thế trong đặc tả. S đếm kịch bản hệ thống chạy đạt. Đây là hai đại lượng riêng, không suy ra mỗi AF đã được thử. Năm lượt UC64 chỉ kiểm tra tính năng tùy chọn đang tắt.

Bốn cột tiếp theo tách số mã TC trong 451 ca gốc, số đạt, số vướng điều kiện và số chưa chạy lại đúng mã. Một UC có thể có kết quả S đạt cùng phát hiện lỗi F trong bộ thử bổ sung. Mã A là phép thử trong probes.json.

| UC | Chức năng theo PA3 | AF | S | TC gốc | Đạt | Vướng | Chưa chạy | Ghi chú |
|---|---|---:|---:|---:|---:|---:|---:|---|
| UC01 | Register Account | 2 | 5 | 6 | 3 | 1 | 2 | Chưa có thư thật |
| UC02 | Verify Email | 5 | 5 | 8 | 5 | 0 | 3 |  |
| UC03 | Log In | 2 | 5 | 5 | 4 | 0 | 1 |  |
| UC04 | Log Out | 2 | 5 | 5 | 4 | 0 | 1 |  |
| UC05 | Change and Reset Password | 5 | 5 | 8 | 8 | 0 | 0 |  |
| UC06 | Manage Personal Information | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC07 | Configure Notification Preferences | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC08 | Manage Properties and Buildings | 3 | 5 | 6 | 6 | 0 | 0 |  |
| UC09 | Configure House Rules, Billing Day and Shared Services | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC10 | View Room Overview by Property | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC11 | View Property Information and House Rules | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC12 | Manage Rooms | 3 | 5 | 7 | 7 | 0 | 0 |  |
| UC13 | Update Room Status | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC14 | Search Rooms and View Rental History | 1 | 5 | 6 | 6 | 0 | 0 |  |
| UC15 | Manage Tenant Profiles | 6 | 5 | 9 | 9 | 0 | 0 |  |
| UC16 | Extract Document Information with OCR | 6 | 5 | 10 | 7 | 0 | 3 |  |
| UC17 | Manage Occupancy | 5 | 5 | 8 | 8 | 0 | 0 |  |
| UC18 | Invite and Link Tenant Account | 2 | 6 | 7 | 5 | 0 | 2 |  |
| UC19 | View Residency Profile and Request Information Update | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC20 | Create Rental Contract | 5 | 5 | 8 | 8 | 0 | 0 |  |
| UC21 | Extend Contract and Create Addendum | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC22 | Terminate Contract | 4 | 5 | 7 | 7 | 0 | 0 | F04, F05 |
| UC23 | Track Expiring Contracts | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC24 | View, Download and Confirm Contract | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC25 | Submit Contract Extension or Termination Request | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC26 | Configure Meters and Utility Rates | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC27 | Record and Finalize Meter Readings | 4 | 5 | 8 | 6 | 0 | 2 | F02, F03 |
| UC28 | Recognize Meter Readings with OCR | 2 | 6 | 7 | 2 | 1 | 4 | Thiếu 100 ảnh chuẩn |
| UC29 | View Utility Readings and Charges | 1 | 5 | 6 | 5 | 0 | 1 | F02 |
| UC30 | Manage Services and Surcharges | 3 | 5 | 6 | 6 | 0 | 0 |  |
| UC31 | View Services and Applicable Charges | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC32 | Generate Periodic Invoices | 5 | 5 | 8 | 8 | 0 | 0 | F01, F02, F05 |
| UC33 | Adjust and Issue Invoices | 4 | 5 | 7 | 0 | 0 | 7 | F01, F02 |
| UC34 | View and Download Invoices | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC35 | Submit Invoice Review Request | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC36 | Configure Receiving Account and Generate VietQR Code | 3 | 5 | 6 | 5 | 1 | 0 | Chưa đối soát ngân hàng thật |
| UC37 | Confirm Payment | 5 | 5 | 8 | 0 | 0 | 8 | A08, A13 |
| UC38 | Track Debts and Send Payment Reminders | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC39 | Pay via QR and View Payment History | 5 | 5 | 8 | 0 | 0 | 8 | A08, A13 |
| UC40 | Record and Track Security Deposit | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC41 | Settle and Refund Security Deposit | 5 | 5 | 9 | 9 | 0 | 0 | F04, F05 |
| UC42 | Record Income and Expenses | 4 | 5 | 8 | 8 | 0 | 0 |  |
| UC43 | View and Export Income-Expense Reports | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC44 | View Tenant Portal Dashboard | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC45 | Create Repair Request | 4 | 5 | 7 | 7 | 0 | 0 |  |
| UC46 | AI Classification and Repair Ticket Assistance | 3 | 5 | 6 | 6 | 0 | 0 |  |
| UC47 | Receive and Process Maintenance Requests | 4 | 5 | 7 | 7 | 0 | 0 |  |
| UC48 | Track, Confirm and Rate Issue Resolution | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC49 | Manage Assets and Equipment | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC50 | Create Move-in Handover Record | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC51 | Receive Move-out Request and Inspect Condition | 4 | 5 | 7 | 7 | 0 | 0 |  |
| UC52 | Finalize Settlement and Close Tenancy | 5 | 5 | 10 | 8 | 0 | 2 | F01, F04, F05 |
| UC53 | Send Notifications | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC54 | Automatic Reminders | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC55 | View Notifications | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC56 | Submit Requests and Feedback | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC57 | Respond to and Resolve Requests | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC58 | Manage Documents, Records and House Rules | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC59 | Search and Download Documents | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC60 | Manage Vehicles | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC61 | Manage and Book Shared Amenities | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC62 | View Dashboard and Summary Reports | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC63 | View Personal Costs and Payment History | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC64 | View Forecast of Debts, Revenue and Vacancies | 1 | 5 | 0 | 0 | 0 | 0 | Tùy chọn, chỉ xác nhận đang tắt |
| UC65 | Configure System | 2 | 5 | 5 | 5 | 0 | 0 |  |
| UC66 | Import Data from Excel | 2 | 5 | 6 | 6 | 0 | 0 |  |
| UC67 | Export and Back Up Data | 7 | 5 | 13 | 11 | 0 | 2 | Đã khôi phục SQLite |
| UC68 | View Business Change Log | 5 | 5 | 8 | 8 | 0 | 0 |  |
| UC69 | View Utility Consumption Statistics | 1 | 5 | 5 | 5 | 0 | 0 |  |
| UC70 | Detect and Alert Utility Anomalies | 3 | 5 | 5 | 4 | 0 | 1 |  |
| UC71 | Ask the AI Assistant | 3 | 5 | 6 | 6 | 0 | 0 |  |
| UC72 | Query Operational Data in Natural Language | 3 | 7 | 6 | 6 | 0 | 0 |  |
| UC73 | Compose Notifications with AI | 1 | 5 | 5 | 5 | 0 | 0 |  |
| **Tổng** | 73 UC | 196 | 369 | 451 | 401 | 3 | 47 | |

## Các mã cần bổ sung bằng chứng

- UC01-TC01 · Chưa chạy đúng mã · Create a local account and verify the registered address
- UC01-TC05 · Chưa chạy đúng mã · Verify duplicate registration is rejected
- UC01-TC06 · Vướng điều kiện · Cloud landlord registers through the email-first flow
- UC02-TC01 · Chưa chạy đúng mã · Verify registration using the appropriate challenge
- UC02-TC05 · Chưa chạy đúng mã · Verify a verification challenge cannot be reused
- UC02-TC07 · Chưa chạy đúng mã · AF4 · Already verified registration
- UC03-TC03 · Chưa chạy đúng mã · AF2 · Unverified account cannot sign in
- UC04-TC01 · Chưa chạy đúng mã · Complete the primary flow with valid data
- UC16-TC01 · Chưa chạy đúng mã · Extract selected fields from a consented paper contract
- UC16-TC08 · Chưa chạy đúng mã · AF5 · Refuse identity-card or unrelated content locally
- UC16-TC10 · Chưa chạy đúng mã · Consent controls external extraction
- UC18-TC03 · Chưa chạy đúng mã · AF2 · Owner reviews mismatched profile email
- UC18-TC06 · Chưa chạy đúng mã · Reject an invitation and require a new code
- UC27-TC03 · Chưa chạy đúng mã · AF2 · Review a local OCR proposal
- UC27-TC08 · Chưa chạy đúng mã · Tenant supplies two originals and owner verifies each utility
- UC28-TC01 · Chưa chạy đúng mã · Complete the primary flow with valid data
- UC28-TC02 · Chưa chạy đúng mã · Exercise alternative flow 1 – Image quality check fails, OCR cannot read, or confidence is low
- UC28-TC03 · Chưa chạy đúng mã · Exercise alternative flow 2 – Recognized reading is lower than the previous period
- UC28-TC05 · Chưa chạy đúng mã · Verify fallback behavior when the external or local AI service is unavailable
- UC28-TC07 · Vướng điều kiện · Score local OCR before manual correction
- UC29-TC06 · Chưa chạy đúng mã · Tenant cannot finalize a meter submission
- UC33-TC01 · Chưa chạy đúng mã · Issue a reviewed invoice
- UC33-TC02 · Chưa chạy đúng mã · AF1 · Adjust an issued invoice
- UC33-TC03 · Chưa chạy đúng mã · AF2 · Export the adjusted invoice PDF
- UC33-TC04 · Chưa chạy đúng mã · Other landlord cannot see this invoice
- UC33-TC05 · Chưa chạy đúng mã · Retry issuance of the same draft
- UC33-TC06 · Chưa chạy đúng mã · AF3 · Withdraw an unissued draft
- UC33-TC07 · Chưa chạy đúng mã · AF4 · Reject a negative adjusted total
- UC36-TC01 · Vướng điều kiện · Complete the primary flow with valid data
- UC37-TC01 · Chưa chạy đúng mã · Confirm a full matching receipt
- UC37-TC02 · Chưa chạy đúng mã · AF1 · Confirm a partial receipt
- UC37-TC03 · Chưa chạy đúng mã · AF2 · Account separately for overpayment
- UC37-TC04 · Chưa chạy đúng mã · Other landlord cannot confirm a receipt
- UC37-TC05 · Chưa chạy đúng mã · Retry a confirmed receipt
- UC37-TC06 · Chưa chạy đúng mã · AF3 · Tenant reports funds before verification
- UC37-TC07 · Chưa chạy đúng mã · AF4 · Reject an unmatched transfer reference
- UC37-TC08 · Chưa chạy đúng mã · AF5 · Changed balance requires review
- UC39-TC01 · Chưa chạy đúng mã · Open VietQR and follow a reported payment to receipt
- UC39-TC02 · Chưa chạy đúng mã · AF1 · QR unavailable on an issued invoice
- UC39-TC03 · Chưa chạy đúng mã · AF2 · Pay in cash
- UC39-TC04 · Chưa chạy đúng mã · Tenant histories stay within tenancy
- UC39-TC05 · Chưa chạy đúng mã · Retry reporting and confirmation
- UC39-TC06 · Chưa chạy đúng mã · AF3 · Refresh changed invoice balance
- UC39-TC07 · Chưa chạy đúng mã · AF4 · Inspect a pending transfer
- UC39-TC08 · Chưa chạy đúng mã · AF5 · Settled invoice has no payment due
- UC52-TC09 · Chưa chạy đúng mã · Preserve maintenance status at final closure
- UC52-TC10 · Chưa chạy đúng mã · Refuse closure before issuing the final invoice
- UC67-TC11 · Chưa chạy đúng mã · Linked tenant requests deletion of own contact fields
- UC67-TC12 · Chưa chạy đúng mã · Invalidate a stale deletion preview
- UC70-TC01 · Chưa chạy đúng mã · Detect a reproducible electricity anomaly
