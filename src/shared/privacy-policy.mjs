export const contactFields=['phone','email'];
export const privacyFields={
  phone:'Số điện thoại trong hồ sơ thuê',email:'Email liên hệ trong hồ sơ thuê',
  loginEmail:'Email đăng nhập',contracts:'Hợp đồng',invoices:'Hóa đơn',payments:'Biên nhận',
  transactions:'Sổ thu chi',deposits:'Hồ sơ cọc',handovers:'Biên bản bàn giao',
  evidence:'Ảnh minh chứng',audits:'Nhật ký',other:'Dữ liệu khác chưa có quy tắc xóa',
};
// What a landlord can copy out for a verified requester (UC67).
export const copyFields={
  tenants:'Thông tin hồ sơ thuê',contracts:'Hợp đồng',invoices:'Hóa đơn',payments:'Thanh toán và biên nhận',
  deposits:'Tiền cọc',depositSettlements:'Quyết toán cọc',readings:'Chỉ số điện nước',
  handovers:'Biên bản bàn giao',issues:'Phiếu sửa chữa',tickets:'Trao đổi với chủ trọ',vehicles:'Phương tiện',
};
const copyStatuses={complete:'Đã xuất bản sao',partial:'Đã xuất một phần',retained:'Không có dữ liệu để xuất'};
export const requestFields=row=>row.kind==='copy'?copyFields:privacyFields;
export const requestStatus=row=>row.kind==='copy'&&copyStatuses[row.status]||privacyStatuses[row.status];
export const privacyStatuses={
  pending:'Chờ kiểm tra',reviewed:'Đã xem trước',complete:'Đã xóa các trường yêu cầu',
  partial:'Đã xử lý một phần',retained:'Giữ lại toàn bộ',rejected:'Từ chối xác minh',cancelled:'Đã hủy',
};
