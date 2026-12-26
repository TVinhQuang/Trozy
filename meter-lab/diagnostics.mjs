// Public diagnostics are allow-listed. Never return raw exceptions, requests or API keys.
const messages = {
  empty: [400, 'Tệp không chứa dữ liệu ảnh.', 'Chọn lại ảnh gốc từ máy.'],
  too_large: [413, 'Ảnh vượt giới hạn 12 MiB.', 'Giảm dung lượng ảnh hoặc cắt bớt phần nền quanh công tơ.'],
  too_many_pixels: [413, 'Ảnh lớn hơn 64 triệu điểm ảnh.', 'Giảm độ phân giải ảnh rồi thử lại.'],
  unsupported: [415, 'Định dạng ảnh chưa được hỗ trợ.', 'Dùng JPG, PNG hoặc WebP tĩnh. Nếu là HEIC, hãy xuất sang JPG trước.'],
  damaged: [422, 'Không giải mã được ảnh. Tệp có thể bị hỏng hoặc thiếu dữ liệu.', 'Thử mở tệp trên máy và xuất lại ảnh gốc sang JPG hoặc PNG.'],
  invalid_options: [400, 'Loại công tơ hoặc mô hình không hợp lệ.', 'Tải lại trang và chọn một tùy chọn có sẵn.'],
  invalid_request: [415, 'Máy chủ chưa nhận được tệp ảnh đúng định dạng.', 'Mở lại trang thử và chọn tệp từ máy.'],
  forbidden: [403, 'Chỉ nhận yêu cầu từ trang thử trên máy này.', 'Mở đúng địa chỉ 127.0.0.1 được in khi khởi động.'],
  busy: [429, 'Máy đang xử lý một ảnh khác.', 'Chờ lượt đọc trước kết thúc rồi thử lại.'],
  configuration: [503, 'Thiếu khóa hoặc cấu hình Gemini chưa hợp lệ.', 'Kiểm tra GEMINI_API_KEY và GEMINI_MODELS trong .env rồi khởi động lại ứng dụng thử.'],
  auth: [401, 'Google từ chối khóa API hoặc quyền truy cập mô hình.', 'Kiểm tra khóa GEMINI_API_KEY, quyền dùng Gemini API và các giới hạn khóa trong dự án Google.'],
  rate_limited: [429, 'Gemini đã từ chối lượt đọc vì chạm hạn mức.', 'Kiểm tra hạn mức theo phút và theo ngày của mô hình. Chờ hạn mức được cấp lại rồi đọc lại ảnh.'],
  model_missing: [503, 'Mô hình đã chọn không có sẵn cho khóa hoặc phiên bản API này.', 'Chọn mô hình khác trong danh sách hoặc kiểm tra GEMINI_MODELS trong .env.'],
  unavailable: [503, 'Dịch vụ Gemini tạm thời không xử lý được yêu cầu.', 'Chờ một lát rồi thử lại, hoặc chọn mô hình khác.'],
  network: [503, 'Máy chủ tại máy không kết nối được với Google.', 'Kiểm tra Internet, DNS và kết nối HTTPS tới Gemini API rồi thử lại.'],
  timeout: [504, 'Gemini chưa phản hồi trong thời gian cho phép.', 'Thử với ảnh nhỏ hơn hoặc chọn mô hình khác.'],
  incomplete: [502, 'Gemini dừng trước khi trả đủ kết quả.', 'Thử lại với ảnh rõ và một mặt công tơ, hoặc chọn mô hình khác.'],
  invalid_json: [502, 'Phản hồi của Gemini không đọc được dưới dạng JSON.', 'Đọc lại ảnh hoặc thử mô hình khác.'],
  invalid_output: [502, 'Gemini trả dữ liệu thiếu hoặc không hợp lệ. Không thể xác nhận dãy số.', 'Kiểm tra ảnh gốc, nhất là vị trí dấu thập phân và các bánh số. Thử lại với mô hình khác nếu cần.'],
  bad_request: [400, 'Gemini từ chối cấu trúc yêu cầu đọc ảnh.', 'Kiểm tra mô hình có hỗ trợ ảnh và đầu ra JSON, hoặc chọn mô hình khác.'],
  response_size: [502, 'Phản hồi từ Gemini quá lớn.', 'Chọn mô hình khác và thử lại.'],
  request_size: [413, 'Ảnh sau xử lý còn quá lớn để gửi.', 'Cắt bớt nền và giữ trọn khung số cùng đơn vị.'],
  aborted: [499, 'Đã dừng lượt đọc.', 'Chọn đọc lại nếu bạn vẫn muốn thử ảnh này.'],
  internal: [500, 'Ứng dụng thử gặp lỗi xử lý.', 'Khởi động lại máy chủ thử và chọn lại ảnh.'],
};

export const issues = {
  blur: 'Lau ống kính, chạm lấy nét vào dãy số và giữ yên máy khi chụp.',
  glare: 'Tắt đèn flash và dịch góc chụp cho đến khi vệt sáng rời khỏi dãy số.',
  cropped: 'Chụp trọn dãy số, vạch ngăn phần lẻ và ký hiệu kWh hoặc m³.',
  covered: 'Chụp lại khi nhìn rõ từng ô, không để vật cản che mặt kính.',
  transition: 'Chụp thẳng, rõ cả dãy bánh số. Nếu bánh còn nằm giữa hai số, hãy đối chiếu trực tiếp.',
  decimal_unclear: 'Chụp rõ dấu thập phân, màu của các ô cuối và đơn vị trên mặt đồng hồ.',
  ambiguous_digits: 'Chụp gần hơn để từng chữ số thật rõ và kiểm tra trên ảnh gốc.',
  multiple_meters: 'Chỉ giữ một mặt đồng hồ trong mỗi ảnh.',
  not_meter: 'Chọn ảnh mặt đồng hồ điện hoặc nước có dãy số tiêu thụ.',
  unit_unclear: 'Chụp rõ đơn vị kWh hoặc m³ cùng với dãy số chính.',
  unsupported_display: 'Chọn ảnh màn hình hoặc hàng bánh số. Chưa hỗ trợ đọc chỉ số chỉ bằng kim.',
  other: 'Chọn ảnh khác chụp thẳng và đủ sáng hoặc đối chiếu thủ công.',
};

export function problem(code, extra = {}) {
  if (!Object.hasOwn(messages, code)) code = 'internal';
  const [httpStatus, reason, hint] = messages[code];
  return {status:'error', code, httpStatus, reading:null, reason, hint, ...extra};
}

export function providerProblem(error, signal) {
  if (signal?.aborted) return problem('aborted');
  const outcome = error?.attemptLog?.at(-1)?.outcome ?? '';
  const code = outcome === 'network' ? 'network' : error?.code;
  const http = /^(?:auth_)?([45]\d\d)$/.exec(outcome);
  const details = http ? {providerHttp:Number(http[1])} : {};
  if (code === 'incomplete' && error.message.includes('MAX_TOKENS')) {
    details.reason = 'Gemini đã dùng hết giới hạn đầu ra trước khi trả đủ kết quả.';
  }
  return problem(code, details);
}
