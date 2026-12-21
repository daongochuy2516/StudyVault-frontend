// Chuỗi của trình nhập đề thi PDF + bảng đáp án SVAF (batch E, D-53), trang /admin/import/paper, và tab
// "Đề PDF" của trang soạn quiz.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const paperImport = {
  'paperImport.title': 'Nhập đề thi PDF',
  'paperImport.subtitle':
    'Giao nguyên file PDF làm đề, trợ lý AI lập bảng đáp án theo số câu. Người thi tô phiếu trả lời, máy chủ chấm; đáp án không gửi về máy người thi.',
  'paperImport.clearBody':
    'Bỏ đích, các lô đã dán và chỉnh sửa của đề này. File PDF đã chọn cũng được bỏ.',

  'paperImport.step.target': 'Chọn quiz',
  'paperImport.step.pdf': 'File đề PDF',
  'paperImport.step.prompt': 'Prompt',
  'paperImport.step.paste': 'Dán đáp án',
  'paperImport.step.check': 'Kiểm tra',
  'paperImport.step.preview': 'Xem trước',
  'paperImport.step.save': 'Lưu',

  'paperImport.guard.target':
    'Chọn quiz có sẵn, hoặc không gian + tiêu đề + đường dẫn cho quiz mới.',
  'paperImport.guard.pdf': 'Chọn file PDF của đề trước (tải lại trang thì phải chọn lại).',
  'paperImport.guard.labelDup': 'Có câu trùng nhãn trong cùng một phần. Sửa hoặc xoá câu trùng.',
  'paperImport.guard.answerPages':
    'File PDF còn trang đáp án. Bỏ các trang đó ở bước Kiểm tra, hoặc xác nhận giữ nguyên.',

  'paperImport.target.hint':
    'Đề PDF được lưu thành một quiz chỉ thi: câu hỏi là "Câu 1", "Câu 2"… theo số câu in trên đề. Quiz có sẵn sẽ bị thay toàn bộ câu.',
  'paperImport.target.existingQuiz':
    'Quiz này đang có {count} câu. Lưu đề PDF sẽ thay toàn bộ câu bằng bảng đáp án mới.',
  'paperImport.target.hasPaper':
    'Quiz này đã có đề PDF ({count} câu). Lưu sẽ thay file đề và toàn bộ bảng đáp án.',

  'paperImport.pdf.hint':
    'Chọn file PDF của đề thi (tối đa 50 MB). Bước sau, gửi chính file này cho trợ lý AI cùng prompt.',
  'paperImport.pdf.choose': 'Chọn file PDF',
  'paperImport.pdf.change': 'Chọn file khác',
  'paperImport.pdf.checking': 'Đang đọc file…',
  'paperImport.pdf.chosen': '{name} · {size} · {pages} trang',
  'paperImport.pdf.unreadable':
    'Không đọc được file PDF này (có mật khẩu hoặc bị hỏng). Người thi cũng sẽ không mở được.',
  'paperImport.pdf.memoryOnly':
    'File chỉ nằm trong tab này cho tới bước Lưu, không lưu vào bản nháp. Tải lại trang thì chọn lại file; các lô đã dán vẫn còn.',

  'paperImport.prompt.guide1': 'Bấm "Copy prompt", mở trợ lý AI (Claude hoặc trợ lý bạn dùng).',
  'paperImport.prompt.guide2': 'Dán prompt và đính kèm đúng file đề đã chọn ({name}).',
  'paperImport.prompt.guide3':
    'Đề dài: làm theo lô như prompt hướng dẫn, mỗi lần trả lời là một khối ```json.',
  'paperImport.prompt.guide4': 'Copy toàn bộ câu trả lời, sang bước "Dán đáp án".',

  'paperImport.paste.label': 'Bảng đáp án (SVAF) trợ lý AI trả về',
  'paperImport.paste.hint':
    'Dán nguyên câu trả lời, có thể gồm nhiều khối ```json. Dán lô sau trùng phần và số câu thì thay câu của lô trước.',
  'paperImport.paste.placeholder': '```json\n{ "format": "studyvault.answerkey", … }\n```',
  'paperImport.paste.live': 'Đọc được {count} câu, {errors} lỗi.',
  'paperImport.paste.quizHint':
    'Đây là bộ câu hỏi đầy đủ (SVQF), không phải bảng đáp án của đề PDF. Bộ câu hỏi nhập ở trình "Nhập bằng AI".',
  'paperImport.paste.quizLink': 'Mở trình Nhập bằng AI',
  'paperImport.paste.replaceHint':
    'Dán kết quả của prompt sửa lỗi như một lô mới: câu cùng phần và cùng số thay câu cũ.',

  'paperImport.check.pdfPages': 'File PDF có {pages} trang.',
  'paperImport.check.pdfPagesKey': 'File PDF có {pages} trang; bảng đáp án ghi {key} trang.',
  'paperImport.check.duplicatesBlock':
    '{count} câu trùng số trong cùng phần. Số câu là thứ duy nhất nối đáp án với đề nên không sửa tự động được: sửa số cho đúng đề, hoặc dùng prompt sửa lỗi.',
  'paperImport.check.labelDupBlock':
    '{count} câu trùng nhãn trong cùng phần: phiếu trả lời sẽ có hai dòng giống nhau. Sửa nhãn hoặc xoá câu trùng.',

  'paperImport.pages.title': 'Trang đáp án trong file PDF',
  'paperImport.pages.warn':
    'Bảng đáp án báo trang {pages} (theo file gốc) có đáp án hoặc lời giải. Người thi thấy nguyên file PDF, nên bỏ các trang này trước khi giao đề.',
  'paperImport.pages.done': 'Đã bỏ trang đáp án {pages} khỏi file sẽ tải lên.',
  'paperImport.pages.none':
    'Bảng đáp án không báo trang đáp án nào. Nếu file vẫn có trang đáp án hay lời giải, bỏ chúng ở đây.',
  'paperImport.pages.field': 'Trang cần bỏ (theo file gốc, 1–{max})',
  'paperImport.pages.fieldHint':
    'Ví dụ: 5 hoặc 5, 7-8. Cắt ngay trên máy này: file mới chỉ chép các trang giữ lại (mất mục lục, liên kết của file gốc).',
  'paperImport.pages.invalid':
    'Ghi số trang từ 1 đến {max}, cách nhau bằng dấu phẩy, ví dụ 5, 7-8.',
  'paperImport.pages.allPages': 'Không bỏ được hết mọi trang của đề.',
  'paperImport.pages.failed':
    'Không cắt được file này (có thể có mật khẩu). Cắt trang bằng công cụ khác rồi chọn lại file.',
  'paperImport.pages.unsafe':
    'File này dùng chung tài nguyên giữa các trang theo cách không tách an toàn được (có thể sót nội dung trang đáp án). Cắt trang bằng công cụ khác rồi chọn lại file.',
  'paperImport.pages.remove': 'Bỏ các trang này',
  'paperImport.pages.restore': 'Dùng lại file gốc',
  'paperImport.pages.result': 'File sẽ tải lên còn {pages} trang (đã bỏ trang {removed}).',
  'paperImport.pages.keep': 'Giữ nguyên các trang này',
  'paperImport.pages.keepHint':
    'Tôi đã xem: các trang đó không lộ đáp án (ví dụ chỉ là phiếu trả lời trống).',

  'paperImport.preview.summary':
    '{count} câu. File sẽ giao cho người thi có {pages} trang; số trang của từng câu đã tính theo file này. Bấm "tr. N" để nhảy tới trang.',
  'paperImport.preview.label': 'Câu {label}',
  'paperImport.preview.page': 'tr. {page}',
  'paperImport.preview.goPage': 'Câu {label}: tới trang {page}',
  'paperImport.preview.true': 'Đúng',
  'paperImport.preview.false': 'Sai',

  'paperImport.save.summary': '{count} câu · file {name} ({pages} trang).',
  'paperImport.save.replaceWarn':
    'Quiz này đang có {count} câu: lưu sẽ xoá hết và thay bằng bảng đáp án mới.',
  'paperImport.save.access': 'Ai được thi',
  'paperImport.save.examOnly':
    'Đề PDF là quiz chỉ thi: người học không xem được đáp án trước khi nộp; máy chủ chấm bài.',
  'paperImport.save.examOnlyChange':
    'Quiz này đang cho luyện tập. Lưu đề PDF sẽ chuyển thành chỉ thi để đáp án được giữ kín.',
  'paperImport.save.guests': 'Cho khách (chưa đăng nhập) thi',
  'paperImport.save.guestsHint':
    'Mặc định chỉ tài khoản được thi đề PDF. Đổi lại được ở tab Cài đặt của quiz.',
  'paperImport.save.stage.create': 'Đang tạo quiz…',
  'paperImport.save.stage.settings': 'Đang đặt chế độ chỉ thi…',
  'paperImport.save.stage.upload': 'Đang tải file đề lên…',
  'paperImport.save.stage.import': 'Đang lưu bảng đáp án…',
  'paperImport.save.submit': 'Lưu đề ({count} câu)',
  'paperImport.save.done': 'Đã lưu đề PDF, {count} câu.',
  'paperImport.save.quizLoading': 'Đang đọc quiz đích…',
  'paperImport.save.quizFailed':
    'Không đọc được quiz đích nên chưa biết lưu sẽ thay bao nhiêu câu. Tải lại trang rồi thử lại.',
  'paperImport.save.partialSettings':
    'Quiz đã chuyển sang chỉ thi, nhưng file đề và bảng đáp án chưa lưu. Bấm Lưu lần nữa để làm tiếp.',
  'paperImport.save.partialUploaded':
    'Quiz đã chuyển sang chỉ thi và file đề đã được thay, nhưng bảng đáp án chưa lưu (câu cũ vẫn còn). Bấm Lưu lần nữa để làm tiếp.',
  'paperImport.saved.noUndo':
    'Lần lưu đề PDF không hoàn tác ở đây được: hoàn tác chỉ khôi phục câu hỏi, còn file đề và chế độ chỉ thi vẫn giữ. Muốn sửa thì dán lại bảng đáp án ở tab Đề PDF của quiz.',
  'paperImport.saved.restart': 'Nhập đề khác',
  'paperImport.save.confirm':
    'Xoá {existing} câu đang có của quiz và thay bằng {count} câu của bảng đáp án mới. Thống kê của câu cũ mất theo.',

  'paperImport.tab.label': 'Đề PDF',
  'paperImport.tab.file': 'File đề',
  'paperImport.tab.fileInfo': '{name} · {size} · {pages} trang',
  'paperImport.tab.noName': '(không tên)',
  'paperImport.tab.pageMismatch':
    'Bảng đáp án trỏ tới trang {key} nhưng file đề chỉ có {pages} trang. Kiểm lại file hoặc dán bảng đáp án mới.',
  'paperImport.tab.allowDownload': 'Cho người thi tải file đề về',
  'paperImport.tab.allowDownloadHint':
    'Chỉ ẩn nút tải: người xem được quiz vẫn nhận nguyên file để hiển thị.',
  'paperImport.tab.view': 'Xem đề',
  'paperImport.tab.hide': 'Ẩn đề',
  'paperImport.tab.viewFailed': 'Không mở được file đề.',
  'paperImport.tab.replace': 'Thay file PDF',
  'paperImport.tab.replaced': 'Đã thay file đề.',
  'paperImport.tab.replaceTitle': 'Thay file đề?',
  'paperImport.tab.replaceBody':
    'File {name} ({pages} trang) sẽ được tải lên nguyên vẹn; ai xem được quiz cũng nhận cả file. Nếu file có trang đáp án hoặc lời giải, cắt chúng trong trình nhập đề PDF thay vì thay file ở đây.',
  'paperImport.tab.fewerPages':
    'File mới có {pages} trang, nhưng bảng đáp án đang trỏ tới trang {key}.',
  'paperImport.tab.remove': 'Gỡ đề PDF',
  'paperImport.tab.removeTitle': 'Gỡ đề PDF?',
  'paperImport.tab.removeBody':
    'Xoá file đề khỏi quiz. Các câu ("Câu 1", "Câu 2"…) và đáp án vẫn giữ; người học sẽ thấy quiz thường không có đề.',
  'paperImport.tab.removed': 'Đã gỡ đề PDF.',
  'paperImport.tab.key': 'Bảng đáp án mới',
  'paperImport.tab.keyHint':
    'Dán bảng đáp án SVAF để thay toàn bộ câu của đề này. Cần sửa từng câu hay prompt sửa lỗi thì dùng trình nhập đề PDF.',
  'paperImport.tab.key.parsed': 'Đọc được {count} câu · {errors} lỗi · {warnings} cảnh báo.',
  'paperImport.tab.key.empty': 'Dán bảng đáp án trước.',
  'paperImport.tab.key.errors': 'Còn lỗi: sửa trong câu trả lời của AI rồi dán lại.',
  'paperImport.tab.key.duplicates': 'Có câu trùng số hoặc trùng nhãn trong cùng phần.',
  'paperImport.tab.key.pageCount':
    'Bảng đáp án ghi {key} trang nhưng file đề đã lưu có {pages} trang (có thể làm từ file gốc chưa cắt trang đáp án, nên số trang lệch). Mở trình nhập đề PDF với file gốc để cắt trang và đánh lại số trang.',
  'paperImport.tab.key.answerPages':
    'Bảng đáp án báo file đề có trang đáp án: cắt các trang đó trong trình nhập đề PDF, hoặc xác nhận giữ nguyên.',
  'paperImport.tab.key.keepPages':
    'Giữ file đề hiện tại dù bảng đáp án báo trang {pages} là trang đáp án',
  'paperImport.tab.key.keepPagesHint':
    'Chỉ chọn khi file đã tải lên không còn các trang đó (đã cắt trước) hoặc chúng không lộ đáp án.',
  'paperImport.tab.key.submit': 'Thay bảng đáp án ({count} câu)',
  'paperImport.tab.openWizard': 'Mở trình nhập đề PDF',
} as const;
