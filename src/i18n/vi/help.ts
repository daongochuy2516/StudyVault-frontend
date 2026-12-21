// Chuỗi của trang Hướng dẫn (/help, src/features/help).
export const help = {
  'menu.help': 'Hướng dẫn',
  'help.title': 'Hướng dẫn',
  'help.intro':
    'Cách dùng StudyVault. Mục “Nhập bằng AI” dành cho người quản trị muốn đưa tài liệu thành quiz.',
  'help.toc': 'Mục lục',

  'help.import.title': 'Nhập bằng AI',
  'help.shotAlt': 'Ảnh chụp màn hình wizard ở bước "{step}"',
  'help.import.intro':
    'Biến một tài liệu bất kỳ (PDF đề cương, ảnh chụp đề, file Word, slide) thành quiz mà không phải gõ tay: web soạn sẵn prompt, bạn gửi cho Claude kèm tài liệu, rồi dán câu trả lời ngược vào web để kiểm tra và lưu. Không cần khoá API, dùng gói Claude bạn đang có.',
  'help.import.adminOnly':
    'Chỉ admin và biên tập viên mở được wizard (Quản trị → Nhập bằng AI), và chỉ nhập vào không gian mình sửa được.',
  'help.import.open': 'Mở wizard Nhập bằng AI',
  'help.import.step1Title': 'Chọn mẫu',
  'help.import.step1Body':
    '“Trích câu hỏi có sẵn” khi tài liệu đã có câu hỏi; “Soạn câu hỏi mới” khi tài liệu là bài giảng; “Giải đề” khi chỉ có đề mà không có đáp án. Bấm “Xem ví dụ kết quả” để biết Claude sẽ trả về gì.',
  'help.import.step2Title': 'Tuỳ chọn',
  'help.import.step2Body':
    'Chọn ngôn ngữ, cách chia phần, số câu mỗi lô… Mặc định đã hợp với đa số tài liệu.',
  'help.import.step3Title': 'Copy prompt và gửi cho Claude',
  'help.import.step3Body':
    'Bấm “Copy prompt”, “Mở Claude”, đính kèm tài liệu, dán prompt rồi gửi. Tài liệu dài thì Claude trả nhiều lô và dừng sau mỗi lô: gõ “tiếp” để lấy lô sau.',
  'help.import.step4Title': 'Dán kết quả',
  'help.import.step4Body':
    'Copy cả câu trả lời của Claude và dán vào ô lớn, bấm “Thêm lô”. Mỗi lô dán riêng; lô nào hỏng thì xoá lô đó và dán lại.',
  'help.import.step5Title': 'Kiểm tra',
  'help.import.step5Body':
    'Mỗi câu có trạng thái ổn / cảnh báo / lỗi. Bấm “Sửa” để sửa ngay trong web, “Sửa tự động” để bỏ tiền tố “A.” và khoá thứ tự phương án, hoặc “Tạo prompt sửa lỗi” để nhờ Claude sửa: dán câu trả lời ở bước 4, câu đã sửa sẽ thay câu lỗi. Chọn quiz đích để biết câu nào trùng với câu đã có.',
  'help.import.step6Title': 'Xem trước',
  'help.import.step6Body': 'Làm thử như người học ở chế độ luyện tập. Dữ liệu vẫn chưa được lưu.',
  'help.import.step7Title': 'Lưu',
  'help.import.step7Body':
    'Chọn quiz có sẵn hoặc tạo quiz mới trong một không gian, chọn cách lưu (thêm vào / thay các phần có trong bản nhập / thay cả quiz). Thay dữ liệu phải gõ đường dẫn của quiz để xác nhận. Lưu xong web mở trang soạn quiz.',

  'help.project.title': 'Dùng Claude Project (khỏi copy prompt mỗi lần)',
  'help.project.intro':
    'Nếu nhập thường xuyên, tạo một Project trên claude.ai chứa sẵn đặc tả định dạng của StudyVault.',
  'help.project.step1':
    'Bấm “Tải hướng dẫn cho Claude Project” bên dưới để tải file studyvault-claude-instructions.md.',
  'help.project.step2':
    'Trên claude.ai, mở Projects → Create project, đặt tên (ví dụ “StudyVault”).',
  'help.project.step3':
    'Trong Project, mở phần Instructions (hướng dẫn cho Project) và dán toàn bộ nội dung file vừa tải.',
  'help.project.step4':
    'Từ giờ mở chat trong Project, đính kèm tài liệu và gõ ngắn: “trích quiz”, “soạn 30 câu về chương 2”, “giải đề”. Dán câu trả lời vào bước 4 của wizard (có thể bỏ qua bước 1–3).',
  'help.project.update': 'Khi web cập nhật định dạng, tải lại file và thay nội dung Instructions.',

  'help.errors.title': 'Lỗi thường gặp',
  'help.errors.intro':
    'Lỗi (mã bắt đầu bằng E_) phải sửa trước khi lưu. Cách nhanh nhất thường là “Tạo prompt sửa lỗi” và gửi cho Claude.',
  'help.error.E_JSON': 'Câu trả lời không phải JSON hợp lệ',
  'help.errorFix.E_JSON':
    'Thường do câu trả lời bị cắt giữa chừng (quá dài) hoặc copy thiếu. Copy lại toàn bộ câu trả lời; nếu Claude dừng giữa chừng, gõ “tiếp” và dán phần sau thành lô mới.',
  'help.error.E_FORMAT': 'Không đúng định dạng SVQF',
  'help.errorFix.E_FORMAT':
    'Thiếu “format”: “studyvault.quiz” hoặc “version”: 1. Có thể đã gửi nhầm prompt hoặc Claude trả lời bằng định dạng khác: gửi prompt sửa lỗi.',
  'help.error.E_REQUIRED': 'Thiếu trường bắt buộc',
  'help.errorFix.E_REQUIRED':
    'Câu thiếu đề (“stem”) hoặc đáp án (“answer”), phần thiếu tiêu đề hay không có câu nào. Sửa tại chỗ, hoặc gửi prompt sửa lỗi.',
  'help.error.E_INVALID': 'Giá trị không hợp lệ',
  'help.errorFix.E_INVALID':
    'Ví dụ loại câu lạ, “difficulty” ngoài 1–3, số câu không phải số nguyên. Sửa tại chỗ.',
  'help.error.E_OPTIONS_COUNT': 'Số phương án không hợp lệ',
  'help.errorFix.E_OPTIONS_COUNT':
    'Câu một / nhiều đáp án cần từ 2 đến 10 phương án. Thường do Claude gộp hai câu làm một hoặc bỏ sót phương án.',
  'help.error.E_ANSWER_RANGE': 'Đáp án nằm ngoài các phương án',
  'help.errorFix.E_ANSWER_RANGE':
    'Ví dụ đáp án “E” nhưng chỉ có 4 phương án. Kiểm lại với tài liệu rồi chọn đúng đáp án trong trình sửa.',
  'help.error.E_ANSWER_TYPE': 'Đáp án sai dạng',
  'help.errorFix.E_ANSWER_TYPE':
    'Câu một đáp án cần một chữ cái, câu nhiều đáp án cần danh sách chữ cái, câu Đúng/Sai cần true/false. Đổi loại câu hoặc đáp án trong trình sửa.',
  'help.error.E_EMPTY': 'Nội dung trống',
  'help.errorFix.E_EMPTY':
    'Đề hoặc một phương án đang để trống. Điền nội dung hoặc xoá phương án thừa.',
  'help.error.E_LIMIT': 'Vượt giới hạn',
  'help.errorFix.E_LIMIT':
    'Nội dung quá dài, hoặc cả bản nhập quá 2000 câu / 50 phần. Rút gọn, hoặc chia tài liệu và nhập nhiều lần.',

  'help.warnings.title': 'Cảnh báo (vẫn lưu được)',
  'help.warning.W_PREFIX': 'Phương án còn “A.”, “B)” ở đầu. Bấm “Sửa tự động” để bỏ.',
  'help.warning.W_LOCK_SUGGEST':
    'Có phương án kiểu “Tất cả đều đúng”, “Cả A và B”: nên khoá thứ tự phương án. “Sửa tự động” bật giúp.',
  'help.warning.W_NUMBER_GAP':
    'Số câu nhảy (có thể sót câu) hoặc trùng. Số trùng làm lưu thất bại: “Sửa tự động” bỏ số của câu trùng để web tự đánh số.',
  'help.warning.W_LOW_CONFIDENCE':
    'Claude không chắc đáp án (tài liệu không ghi, chữ mờ…). Xem lại; câu vẫn mang cờ “AI chưa chắc” trong trang soạn quiz cho tới khi bạn bỏ cờ.',
  'help.warning.W_DUP_STEM':
    'Đề trùng với một câu khác trong bản nhập hoặc trong quiz đích. Xoá câu thừa hoặc giữ nếu cố ý.',
  'help.warning.W_ANSWER_SKEW':
    'Đáp án đúng dồn vào một chữ cái. Với đề Claude tự soạn, nhờ Claude đổi thứ tự phương án bằng prompt sửa lỗi (bật “Kèm cảnh báo”).',

  // AI của bạn (Phase 7, D-54): trang /admin/agent
  'help.agent.title': 'Dùng AI của bạn',
  'help.agent.intro':
    'Trang Quản trị → AI của bạn soạn prompt cho bất kỳ trợ lý AI nào đọc được file đính kèm. Không cần khoá API; tài liệu chỉ gửi cho AI bạn chọn, web không đọc tài liệu.',
  'help.agent.step1':
    'Chọn việc cần làm: trích / soạn / giải quiz, chuyển tài liệu thành bài học, lập bảng đáp án cho đề PDF, hoặc tạo file PDF.',
  'help.agent.step2': 'Chỉnh tuỳ chọn, bấm “Copy prompt” (hoặc tải prompt về thành file .md).',
  'help.agent.step3':
    'Mở AI của bạn, đính kèm tài liệu, dán prompt rồi gửi. Kết quả dài được chia lô: nhắn “tiếp” để nhận lô sau.',
  'help.agent.step4':
    'Đưa kết quả về: JSON / Markdown dán vào Nhập bằng AI; bảng đáp án dán vào trình nhập đề PDF; file PDF tải lên thành mục PDF.',
  'help.agent.pdf':
    'AI không tạo được file thì trả lời đúng một dòng “KHÔNG TẠO ĐƯỢC PDF”; trang sẽ gợi ý việc thay thế nhập thẳng vào web (bài học hoặc quiz).',
  'help.agent.preamble':
    'Mỗi prompt (ở trang AI của bạn và ở bước Copy prompt của wizard) có lời dặn chung ở đầu: đọc hết tài liệu, không bịa, trả đúng định dạng. Prompt dựng ở trang AI của bạn luôn dưới 24.000 ký tự để dán vừa ô chat.',
  'help.agent.open': 'Mở trang AI của bạn',

  // Dữ liệu của bạn (P5-10c, D-20)
  'help.data.title': 'Dữ liệu của bạn',
  'help.data.guest':
    'Chưa đăng nhập: câu sai và tuỳ chọn chỉ lưu trên trình duyệt này, không gửi lên máy chủ. Riêng bài thi chấm trên máy chủ được gửi lên để chấm, kết quả bị xoá sau 12 giờ; khách làm tối đa 10 bài thi như vậy mỗi ngày trên một mạng.',
  'help.data.account':
    'Đã đăng nhập: lượt làm bài, câu sai, câu đánh dấu và vị trí đọc được lưu trên máy chủ để xem trên mọi thiết bị.',
  'help.data.admin': 'Admin xem được lịch sử làm bài của từng người để theo dõi tiến độ học.',
  'help.data.delete': 'Xoá ở trang Tiến độ của tôi. Xoá tài khoản sẽ xoá sạch tiến độ.',
  'help.data.openMe': 'Mở trang Tiến độ của tôi',
} as const;
