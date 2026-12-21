// Chuỗi của wizard "Nhập bằng AI" (src/features/admin/import). Nội dung mẫu prompt nằm ở src/ai.
export const importWizard = {
  'import.title': 'Nhập bằng AI',
  'import.subtitle':
    'Chọn mẫu → copy prompt → gửi cho Claude kèm tài liệu → dán kết quả → kiểm tra → xem trước → lưu.',
  'import.open': 'Nhập bằng AI',
  'import.help': 'Hướng dẫn',
  'import.clear': 'Xoá nháp',
  'import.clearTitle': 'Xoá bản nháp?',
  'import.clearBody':
    'Mẫu, tuỳ chọn, các lô đã dán và mọi chỉnh sửa trong wizard này sẽ mất. Quiz đã lưu không bị ảnh hưởng.',
  'import.clearConfirm': 'Xoá nháp',
  'import.cleared': 'Đã xoá bản nháp.',
  'import.saveFailed':
    'Không lưu được bản nháp trên máy này (trình duyệt chặn hoặc dữ liệu quá lớn). Tải lại trang sẽ mất phần đang làm.',
  'import.steps': 'Các bước nhập',
  'import.step.doneSr': '(đã xong)',
  'import.stepTitle': 'Bước {n}. {label}',
  'import.back': 'Quay lại',
  'import.next': 'Tiếp: {label}',

  'import.step.template': 'Chọn mẫu',
  'import.step.options': 'Tuỳ chọn',
  'import.step.prompt': 'Copy prompt',
  'import.step.paste': 'Dán kết quả',
  'import.step.check': 'Kiểm tra',
  'import.step.preview': 'Xem trước',
  'import.step.save': 'Lưu',

  'import.guard.template': 'Chọn một mẫu ở bước 1 trước.',
  'import.guard.paste': 'Dán ít nhất một lô kết quả ở bước 4.',
  'import.guard.noQuestions': 'Chưa có câu hỏi hợp lệ nào.',
  'import.guard.errors': 'Còn lỗi phải sửa ở bước Kiểm tra.',
  'import.guard.duplicateNumbers': 'Còn câu trùng số trong cùng phần: sửa ở bước Kiểm tra.',

  'import.template.hint':
    'Chọn mẫu hợp với tài liệu bạn có. Mỗi mẫu là một prompt soạn sẵn cho Claude.',
  'import.template.list': 'Các mẫu prompt',
  'import.template.example': 'Xem ví dụ kết quả',
  'import.template.projectHint': 'Đã có kết quả từ Claude Project?',
  'import.template.skip': 'Dán kết quả ngay',

  'import.options.hint': 'Tuỳ chọn của mẫu “{template}”. Đổi xong, prompt ở bước sau tự cập nhật.',
  'import.options.reset': 'Về mặc định',
  'import.options.range': 'Nhập số nguyên từ {min} đến {max}.',

  'import.prompt.label': 'Prompt (chỉ đọc)',
  'import.prompt.copy': 'Copy prompt',
  'import.prompt.copied': 'Đã copy ✓',
  'import.prompt.copyFailed': 'Không copy được. Chọn chữ trong khung rồi copy bằng tay.',
  'import.prompt.openClaude': 'Mở Claude',
  'import.prompt.chars': '{count} ký tự',
  'import.prompt.guideTitle': 'Gửi cho Claude',
  'import.prompt.guide1': 'Bấm “Mở Claude” để mở claude.ai ở tab mới (hoặc mở app Claude).',
  'import.prompt.guide2': 'Đính kèm tài liệu: {attach}',
  'import.prompt.guide3': 'Dán prompt vừa copy vào ô chat rồi gửi.',
  'import.prompt.guide4': 'Copy toàn bộ câu trả lời của Claude, quay lại đây và dán ở bước 4.',
  'import.prompt.batchTip':
    'Tài liệu dài hơn {size} câu thì Claude trả nhiều lô: dán từng lô vào bước 4, gõ “tiếp” trong Claude để lấy lô sau.',

  'import.project.title': 'Dùng Claude Project',
  'import.project.body':
    'Tải file hướng dẫn rồi dán vào phần Instructions của một Project trên claude.ai. Từ đó chỉ cần đính kèm tài liệu và gõ “trích quiz”, “soạn 30 câu” hay “giải đề”, không phải copy prompt mỗi lần.',
  'import.project.download': 'Tải hướng dẫn cho Claude Project',
  'import.project.downloadFailed': 'Trình duyệt chặn tải file.',

  'import.paste.label': 'Kết quả của Claude',
  'import.paste.hint':
    'Dán nguyên câu trả lời (có thể gồm nhiều khối ```json). Mỗi lần bấm “Thêm lô” là một lô; dán kết quả của prompt sửa lỗi thì câu trùng phần + số câu được thay.',
  'import.paste.placeholder': '```json\n{ "format": "studyvault.quiz", … }\n```',
  'import.paste.live': 'Đọc được {count} câu · {errors} lỗi',
  'import.paste.tooLarge': 'Quá lớn: tối đa {max} một lần dán. Chia nhỏ rồi dán từng phần.',
  'import.paste.tooMany': 'Đã đủ {max} lô. Xoá bớt lô cũ trước khi dán thêm.',
  'import.paste.add': 'Thêm lô',
  'import.paste.addedToast': 'Đã thêm lô.',
  'import.paste.batches': 'Các lô đã dán ({count})',
  'import.paste.empty': 'Chưa có lô nào. Dán câu trả lời của Claude vào ô bên trên.',
  'import.paste.batch': 'Lô {n}',
  'import.paste.blocks': '{count} khối JSON',
  'import.paste.added': '{count} câu mới',
  'import.paste.replaced': 'thay {count} câu',
  'import.paste.keyConflict':
    'Phần “{title}” dùng lại mã “{key}” của phần “{existing}” nên được tách thành phần riêng (mã “{newKey}”), không thay câu cũ.',
  'import.paste.errors': '{count} lỗi',
  'import.paste.remove': 'Xoá lô {n}',
  'import.paste.removeTitle': 'Xoá lô {n}?',
  'import.paste.removeBody':
    'Câu hỏi của lô này và các chỉnh sửa trên câu lỗi của lô sẽ bị bỏ khỏi bản nhập.',
  'import.paste.removeConfirm': 'Xoá lô',
  'import.paste.showRaw': 'Xem nội dung đã dán (khoảng {size})',
  'import.paste.replaceHint':
    'Câu có cùng mã phần (“key”) và số câu (“n”) với câu của lô trước sẽ thay câu đó; câu khác được thêm vào cuối phần.',

  'import.check.summary': '{ok} câu ổn · {warnings} câu có cảnh báo · {errors} chỗ lỗi',
  'import.check.errorsBlock':
    'Câu lỗi chưa được lưu. Sửa tại chỗ, hoặc tạo prompt sửa lỗi gửi cho Claude rồi dán kết quả ở bước 4.',
  'import.check.duplicatesBlock':
    '{count} câu trùng số với câu khác trong cùng phần: không lưu được hai câu cùng số. Bấm “Sửa tự động” (bỏ số của câu sau để tự đánh số tiếp) hoặc sửa số câu.',
  'import.check.autoFix': 'Sửa tự động ({count})',
  'import.check.autoFixed': 'Đã sửa tự động {count} câu.',
  'import.check.fixPrompt': 'Tạo prompt sửa lỗi',
  'import.check.problemsOnly': 'Chỉ câu có vấn đề',
  'import.check.listLabel': 'Câu hỏi và trạng thái',
  'import.check.noProblems': 'Không còn câu nào có vấn đề.',
  'import.check.empty': 'Chưa có câu hỏi nào.',
  'import.check.status.ok': 'Ổn',
  'import.check.status.warning': 'Có cảnh báo',
  'import.check.status.error': 'Lỗi',
  'import.check.questionRow': 'Phần {section} · Câu {n}',
  'import.check.questionNoNumber': 'Phần {section} · Câu chưa có số',
  'import.check.sectionRow': 'Phần {section} (cả phần)',
  'import.check.blockRow': 'Lô {n} (cả khối JSON)',
  'import.check.limitRow': 'Cả bản nhập',
  'import.check.moreIssues': 'và {count} vấn đề khác',
  'import.check.note': 'Ghi chú của AI',
  'import.check.notEditable': 'Không sửa tại chỗ được: tạo prompt sửa lỗi, hoặc xoá lô và dán lại.',
  'import.check.edit': 'Sửa',
  'import.check.editRow': 'Sửa {row}',
  'import.check.edited': 'Đã sửa',
  'import.check.editTitle': 'Sửa câu {n} · phần {section}',
  'import.check.editTitleNoNumber': 'Sửa câu · phần {section}',
  'import.check.saved': 'Đã cập nhật câu (chưa lưu vào quiz).',
  'import.check.deleted': 'Đã bỏ câu khỏi bản nhập.',

  'import.fix.title': 'Prompt sửa lỗi',
  'import.fix.hint':
    'Gửi prompt này cho Claude trong cùng cuộc trò chuyện, rồi dán câu trả lời ở bước 4: câu đã sửa sẽ thay câu lỗi.',
  'import.fix.withWarnings': 'Kèm cảnh báo',
  'import.fix.withWarningsHint':
    'Nhờ Claude xem lại cả câu trùng, số câu nhảy, đáp án AI chưa chắc… (cảnh báo sửa tự động được thì không gửi).',
  'import.fix.part': 'Prompt {n}/{total}: {count} lỗi; còn {remaining} lỗi cho prompt sau',
  'import.fix.prev': 'Trước',
  'import.fix.next': 'Tiếp',
  'import.fix.copy': 'Copy prompt sửa lỗi',
  'import.fix.goPaste': 'Đi tới bước dán',
  'import.fix.close': 'Đóng',
  'import.fix.nothing': 'Không có lỗi nào cần gửi.',

  'import.compare.clashes': '{count} câu trùng số đang có',
  'import.compare.title': 'So với quiz đích',
  'import.compare.pickTarget': 'Chọn quiz đích',
  'import.compare.noTarget': 'Chọn quiz đích để kiểm tra câu trùng với câu đã có.',
  'import.compare.newQuiz': 'Lưu vào một quiz mới: không có câu nào để so.',
  'import.compare.summary':
    'Quiz đích đang có {existing} câu; {duplicates} câu dán vào trùng đề với câu đã có.',
  'import.compare.incoming': '{count} câu dán vào',
  'import.compare.incomingExisting': '{count} câu dán vào · đang có {existing} câu',
  'import.compare.loadFailed': 'Không đọc được quiz đích.',

  'import.target.kind': 'Lưu vào',
  'import.target.existing': 'Quiz có sẵn',
  'import.target.existingHint': 'Thêm vào hoặc thay câu của một quiz đã có.',
  'import.target.new': 'Quiz mới',
  'import.target.newHint': 'Tạo một mục quiz (nháp) trong không gian đã chọn.',
  'import.target.space': 'Không gian',
  'import.target.pickSpace': 'Chọn không gian',
  'import.target.quiz': 'Quiz',
  'import.target.pickQuiz': 'Chọn quiz',
  'import.target.noQuiz': 'Không gian này chưa có quiz nào: chọn “Quiz mới”.',
  'import.target.loading': 'Đang tải…',
  'import.target.needSpace': 'Chọn không gian.',
  'import.target.needQuiz': 'Chọn quiz.',

  'import.preview.hint':
    'Làm thử như người học, chế độ luyện tập. Dữ liệu chưa được lưu; kết quả làm thử không được ghi lại.',
  'import.preview.untitled': 'Quiz chưa đặt tên',
  'import.preview.backToSave': 'Sang bước Lưu',

  'import.save.summary': 'Sẽ lưu {questions} câu trong {sections} phần.',
  'import.save.target': 'Quiz đích',
  'import.save.submit': 'Lưu {count} câu',
  'import.save.done': 'Đã lưu: {inserted} câu mới, {updated} câu cập nhật, {deleted} câu xoá.',
  'import.save.mode.newSection': 'Tạo phần mới',
  'import.save.mode.newSectionHint':
    'Mỗi phần được lưu thành một phần mới của quiz; phần trùng mã với phần đang có được đổi mã (vd. p1 → p1-2). Không đụng câu đang có.',
  'import.save.renamed': 'Mã phần sẽ đổi: {list}.',
  'import.save.noRename':
    'Không phần nào trùng mã với quiz: các phần được tạo mới như trong dữ liệu.',
  'import.save.appendClash':
    '{count} câu trùng số với câu đang có trong quiz (phần {sections}): “Thêm vào” sẽ bị từ chối. Chọn “Tạo phần mới” hoặc một chế độ thay.',
  'import.save.numberConflict':
    'Câu {n} của phần “{section}” đã có trong quiz hoặc bị trùng số. Chọn “Tạo phần mới”, một chế độ thay, hoặc sửa số câu ở bước Kiểm tra.',
  'import.save.confirmSection':
    'Thay {sections} phần đang có: {deleted} câu sẽ bị xoá vĩnh viễn (câu không có số tương ứng trong dữ liệu mới), {updated} câu cùng số được sửa tại chỗ, {inserted} câu được thêm.',
  'import.save.confirmAll':
    'Quiz sẽ giống hệt dữ liệu mới: {deleted} câu sẽ bị xoá vĩnh viễn (kể cả {dropped} phần không có trong dữ liệu mới), {updated} câu cùng số được sửa tại chỗ, {inserted} câu được thêm.',
} as const;
