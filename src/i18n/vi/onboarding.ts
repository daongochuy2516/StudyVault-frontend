// Chuỗi của trang "Hướng dẫn AI của bạn" (Phase 7, D-54), trang /admin/agent, cùng các lối vào trang
// (ô lựa chọn ở bước 1 của wizard, thẻ ở trang Tổng quan, liên kết ở bước Copy prompt).
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const onboarding = {
  'onboarding.nav': 'AI của bạn',
  'onboarding.title': 'Hướng dẫn AI của bạn',
  'onboarding.intro':
    'Dùng trợ lý AI bạn đang có, miễn là đọc được file đính kèm: chọn việc cần làm, web soạn sẵn prompt, bạn gửi cho AI kèm tài liệu rồi đưa kết quả về StudyVault. Không cần khoá API.',

  'onboarding.step.goal': '1. Chọn việc cần làm',
  'onboarding.step.options': '2. Tuỳ chọn',
  'onboarding.step.prompt': '3. Copy prompt, gửi cho AI',
  'onboarding.step.next': '4. Đưa kết quả về StudyVault',

  'onboarding.group.quiz': 'Quiz (câu hỏi trắc nghiệm)',
  'onboarding.group.lesson': 'Bài học (bài đọc Markdown)',
  'onboarding.group.pdf': 'Đề thi PDF và file PDF',

  'onboarding.goal.quiz-extract': 'Trích câu hỏi có sẵn',
  'onboarding.goal.quiz-extract.body':
    'Tài liệu đã có câu hỏi trắc nghiệm (đề cương, đề cũ): AI chép thành quiz, giữ đáp án có sẵn.',
  'onboarding.goal.quiz-generate': 'Soạn câu hỏi mới',
  'onboarding.goal.quiz-generate.body':
    'Tài liệu là bài giảng, slide, giáo trình: AI ra câu hỏi trắc nghiệm theo số câu và độ khó bạn chọn.',
  'onboarding.goal.quiz-solve': 'Giải đề trắc nghiệm',
  'onboarding.goal.quiz-solve.body':
    'Có đề trắc nghiệm nhưng chưa có đáp án: AI giải từng câu, câu không chắc được đánh dấu.',
  'onboarding.goal.lesson-convert': 'Chuyển tài liệu thành bài học',
  'onboarding.goal.lesson-convert.body':
    'Bài giảng, giáo trình thành bài đọc có mục lục, công thức, bảng và câu tự kiểm tra.',
  'onboarding.goal.lesson-solve-exam': 'Giải đề tự luận thành bài học',
  'onboarding.goal.lesson-solve-exam.body':
    'Đề tự luận, đề kiểm tra: AI viết lời giải từng câu thành một bài học.',
  'onboarding.goal.paper-key': 'Bảng đáp án cho đề PDF',
  'onboarding.goal.paper-key.body':
    'Có sẵn đề thi dạng PDF: AI chỉ lập bảng đáp án theo số câu. Người học làm bài trên chính file PDF, web chấm ở máy chủ.',
  'onboarding.goal.pdf-reading': 'Tạo file PDF để đọc',
  'onboarding.goal.pdf-reading.body':
    'AI tạo một file PDF tài liệu đọc từ tài liệu của bạn; bạn tải file lên thành mục PDF.',
  'onboarding.goal.pdf-exam': 'Tạo đề thi PDF kèm đáp án',
  'onboarding.goal.pdf-exam.body':
    'AI soạn một đề trắc nghiệm thành file PDF và gửi kèm bảng đáp án; bạn nhập cả hai ở trình nhập đề PDF.',
  'onboarding.goal.pick': 'Chọn một việc ở trên để tạo prompt.',

  'onboarding.output.svqf': 'AI trả về JSON (SVQF)',
  'onboarding.output.svlf': 'AI trả về Markdown (SVLF)',
  'onboarding.output.svaf': 'AI trả về JSON bảng đáp án (SVAF)',
  'onboarding.output.pdf': 'AI trả về một file PDF',

  'onboarding.prompt.label': 'Prompt (chỉ đọc)',
  'onboarding.prompt.copy': 'Copy prompt',
  'onboarding.prompt.download': 'Tải prompt (.md)',
  'onboarding.prompt.downloadFailed': 'Trình duyệt chặn tải file.',
  'onboarding.prompt.chars': '{count} ký tự',
  'onboarding.prompt.overrideSkipped':
    'Bản mẫu admin đã sửa làm prompt quá dài, nên trang dùng bản mẫu gốc.',

  'onboarding.guide.title': 'Gửi cho AI của bạn',
  'onboarding.guide.1': 'Mở trợ lý AI bạn hay dùng, bắt đầu một cuộc trò chuyện mới.',
  'onboarding.guide.2': '{attach}',
  'onboarding.guide.3': 'Dán prompt vừa copy vào ô chat rồi gửi.',
  'onboarding.guide.4':
    'Kết quả dài được chia lô: nhắn “tiếp” để nhận lô sau, copy đủ từng câu trả lời.',

  'onboarding.tips.title': 'Mẹo theo từng AI',
  'onboarding.tips.any':
    'AI nào cũng dùng được nếu đọc được file đính kèm. Đề dài, nhiều công thức thì chọn mô hình mạnh nhất bạn có.',
  'onboarding.tips.claude':
    'Claude: đính kèm bằng nút +. Muốn Claude tạo file PDF, bật tính năng tạo file / chạy code trong phần cài đặt.',
  'onboarding.tips.chatgpt':
    'ChatGPT: đính kèm bằng nút +. ChatGPT tạo file PDF bằng công cụ chạy Python rồi gửi liên kết tải.',
  'onboarding.tips.gemini':
    'Gemini: đính kèm bằng nút +. Gemini không gửi được file PDF thì dùng việc thay thế mà trang gợi ý.',
  'onboarding.tips.long':
    'Câu trả lời bị cắt giữa chừng: nhắn “tiếp”. AI quên định dạng sau vài lô: dán lại prompt trong cuộc trò chuyện mới.',

  'onboarding.reuse.title': 'Dùng lâu dài',
  'onboarding.reuse.body':
    'Không muốn dán prompt mỗi lần? Đưa file hướng dẫn chung vào phần hướng dẫn của Project / Gem / GPT, hoặc cài Skill cho Claude. Sau đó chỉ cần đính kèm tài liệu và gõ một câu ngắn.',

  'onboarding.next.wizard':
    'Copy câu trả lời của AI (đủ mọi lô), rồi dán vào trình nhập để kiểm tra và lưu.',
  'onboarding.next.wizardCta': 'Dán kết quả vào trình nhập',
  'onboarding.next.paper':
    'Mở trình nhập đề PDF: chọn file PDF của đề, dán bảng đáp án AI trả về, kiểm tra rồi lưu.',
  'onboarding.next.paperExam':
    'Tải file PDF AI vừa tạo về máy. Ở trình nhập đề PDF, chọn file đó rồi dán bảng đáp án (khối JSON) AI gửi kèm.',
  'onboarding.next.paperCta': 'Mở trình nhập đề PDF',
  'onboarding.next.pdfItem':
    'Tải file PDF AI vừa tạo về máy, rồi thêm mục PDF trong một không gian: tab Mục → Thêm mục → PDF.',
  'onboarding.next.space': 'Không gian',
  'onboarding.next.pickSpace': 'Chọn không gian',
  'onboarding.next.pdfItemCta': 'Mở các mục của không gian',
  'onboarding.next.allSpaces': 'Mở danh sách không gian',

  'onboarding.fallback.title': 'AI trả lời “KHÔNG TẠO ĐƯỢC PDF”?',
  'onboarding.fallback.body':
    'AI của bạn không tạo được file. Dùng việc “{goal}” thay thế: cùng nội dung, nhập thẳng vào web.',
  'onboarding.fallback.cta': 'Chuyển sang “{goal}”',

  // Ô lựa chọn ở bước 1 của wizard "Nhập bằng AI"
  'onboarding.choices.title': 'Bạn đang có gì?',
  'onboarding.choices.paste': 'Đã có JSON / Markdown',
  'onboarding.choices.pasteBody': 'AI đã trả kết quả SVQF hoặc SVLF: dán thẳng để kiểm tra và lưu.',
  'onboarding.choices.pdf': 'Tải PDF lên để đọc',
  'onboarding.choices.pdfBody':
    'Chỉ cần đăng file PDF cho người học đọc: thêm mục PDF trong không gian (tab Mục → Thêm mục → PDF).',
  'onboarding.choices.paper': 'Đề thi PDF + đáp án',
  'onboarding.choices.paperBody':
    'Người học làm bài trên chính file PDF, web chấm theo bảng đáp án.',
  'onboarding.choices.agentHint': 'Dùng AI khác, hoặc muốn AI tạo file PDF?',
  'onboarding.choices.agentLink': 'Mở Hướng dẫn AI của bạn',

  // Wizard mở từ nút "Dán kết quả vào trình nhập" mà bản nháp cũ còn lô dán theo mẫu khác
  'onboarding.link.staleDraft':
    'Trình nhập còn bản nháp cũ ({n} lô đã dán) nên chưa đổi sang mẫu “{template}”. Lưu bản nháp đó, hoặc bấm “Xoá nháp” rồi chọn mẫu.',

  // Bước Copy prompt của wizard
  'onboarding.wizard.preamble':
    'Prompt có thêm lời dặn chung ở đầu, để AI nào cũng trả đúng định dạng.',

  // Thẻ ở trang Tổng quan
  'onboarding.home.title': 'Dùng AI của bạn',
  'onboarding.home.body':
    'Tạo prompt cho bất kỳ trợ lý AI nào: trích / soạn quiz, chuyển tài liệu thành bài học, lập bảng đáp án cho đề PDF, tạo file PDF.',
  'onboarding.home.cta': 'Mở Hướng dẫn AI',
} as const;
