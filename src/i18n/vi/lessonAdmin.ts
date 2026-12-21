// Chuỗi phía admin của bài học (Phase 4): trình soạn bài học, tab Ảnh của không gian, phần SVLF của
// wizard "Nhập bằng AI".
export const lessonAdmin = {
  'lessonAdmin.back': 'Về danh sách mục',
  'lessonAdmin.notFound': 'Không tìm thấy bài học',
  'lessonAdmin.notFoundBody': 'Mục này đã bị xoá, không phải bài học hoặc thuộc không gian khác.',
  'lessonAdmin.untitled': '(Chưa có tiêu đề)',

  'lessonAdmin.create.title': 'Thêm bài học',
  'lessonAdmin.create.hint': 'Bài học được tạo ở dạng nháp, sau đó mở trình soạn để viết nội dung.',
  'lessonAdmin.create.submit': 'Tạo và soạn',
  'lessonAdmin.create.done': 'Đã tạo bài học.',

  'lessonAdmin.info': 'Thông tin bài',
  'lessonAdmin.content': 'Nội dung',
  'lessonAdmin.field.format': 'Định dạng',
  'lessonAdmin.field.version': 'Phiên bản',
  'lessonAdmin.field.title': 'Tiêu đề',
  'lessonAdmin.field.summary': 'Mô tả ngắn',
  'lessonAdmin.field.tags': 'Thẻ',
  'lessonAdmin.field.layout': 'Kiểu trình bày',
  'lessonAdmin.summaryHint': 'Hiện dưới tiêu đề và trên thẻ của mục. Tối đa 500 ký tự.',
  'lessonAdmin.tagsHint': 'Enter hoặc dấu phẩy để thêm thẻ. Tối đa 20 thẻ.',
  'lessonAdmin.layout.flow': 'Cuộn liền',
  'lessonAdmin.layout.flowHint': 'Cả bài trên một trang dài.',
  'lessonAdmin.layout.paged': 'Theo trang',
  'lessonAdmin.layout.pagedHint':
    'Chỗ ngắt trang <!-- pagebreak --> hiện thành vạch chia trang (hợp với bài để in).',

  'lessonAdmin.toolbar': 'Định dạng nội dung',
  'lessonAdmin.tool.bold': 'Đậm (Ctrl B)',
  'lessonAdmin.tool.italic': 'Nghiêng (Ctrl I)',
  'lessonAdmin.tool.heading': 'Tiêu đề mục (## / ###)',
  'lessonAdmin.tool.formula': 'Công thức',
  'lessonAdmin.tool.code': 'Code',
  'lessonAdmin.tool.callout': 'Khung ghi chú',
  'lessonAdmin.tool.image': 'Chèn ảnh',
  'lessonAdmin.ph.bold': 'chữ đậm',
  'lessonAdmin.ph.italic': 'chữ nghiêng',
  'lessonAdmin.ph.heading': 'Tên mục',
  'lessonAdmin.ph.formula': 'a^2 + b^2 = c^2',
  'lessonAdmin.ph.code': 'code',
  'lessonAdmin.ph.callout': 'Nội dung ghi chú',
  'lessonAdmin.body': 'Thân bài (Markdown)',
  'lessonAdmin.bodyPlaceholder': '## Mục đầu tiên\n\nViết nội dung bằng Markdown…',
  'lessonAdmin.bodyHint':
    'Markdown, công thức $…$, khối ```mermaid, callout > [!NOTE]. Dán hoặc kéo thả ảnh vào ô để chèn.',
  'lessonAdmin.dropHere': 'Thả ảnh vào đây để chèn',
  'lessonAdmin.uploading': 'Đang tải lên {count} ảnh…',
  'lessonAdmin.viewTabs': 'Soạn hoặc xem trước',
  'lessonAdmin.view.write': 'Soạn',
  'lessonAdmin.view.preview': 'Xem trước',
  'lessonAdmin.previewEmpty': 'Chưa có nội dung.',
  'lessonAdmin.stats': '{words} chữ · {minutes} phút đọc · {toc} mục trong mục lục',

  'lessonAdmin.warnings': '{count} điều nên xem lại',
  'lessonAdmin.warningsHint': 'Không chặn việc lưu. Bấm vào một dòng để tới chỗ đó trong ô soạn.',
  'lessonAdmin.issues.more': 'và {count} mục khác',
  'lessonAdmin.loc.line': 'Dòng {n}',
  'lessonAdmin.issue.E_FRONT_MATTER':
    'Thiếu front matter: tài liệu phải bắt đầu bằng dòng --- rồi các dòng format, version, title.',
  'lessonAdmin.issue.E_YAML':
    'Front matter sai cú pháp (mỗi khoá một dòng "khoá: giá trị", đóng bằng dòng ---).',
  'lessonAdmin.issue.E_FORMAT':
    'Không phải SVLF: cần "format: studyvault.lesson" và "version: 2" (bài cũ ghi "version: 1" vẫn được nhận).',
  'lessonAdmin.issue.E_REQUIRED': 'Thiếu {field}.',
  'lessonAdmin.issue.E_INVALID': '{field} không hợp lệ.',
  'lessonAdmin.issue.E_LIMIT': '{field} vượt giới hạn ({max}).',
  'lessonAdmin.issue.E_LIMIT_BODY':
    'Thân bài quá dài (tối đa {max} ký tự). Hãy tách thành nhiều bài.',
  'lessonAdmin.issue.W_UNKNOWN_KEY': 'Khoá "{key}" không được hỗ trợ, sẽ bị bỏ.',
  'lessonAdmin.issue.W_H1':
    'Heading cấp 1 (#) trong thân bài: tiêu đề bài đã có, mục chính nên dùng ##.',
  'lessonAdmin.issue.W_HEADING_SKIP': 'Nhảy cấp heading (từ cấp {previous} xuống cấp {depth}).',
  'lessonAdmin.issue.W_CODE_LANG': 'Khối code chưa ghi ngôn ngữ (vd. ```python): sẽ không tô màu.',
  'lessonAdmin.issue.W_HTML': 'Thẻ HTML <{tag}> không được hỗ trợ, sẽ bị lọc khi hiển thị.',
  'lessonAdmin.issue.W_MISSING_ASSET': 'Ảnh "{name}" chưa có trong không gian.',
  'lessonAdmin.issue.W_ASSET_NAME':
    'Tên ảnh "{name}" không hợp lệ (chỉ chữ thường không dấu, số, dấu chấm, gạch ngang, gạch dưới).',
  'lessonAdmin.issue.W_LARGE': 'Bài rất dài, nên tách thành nhiều bài để mở nhanh hơn.',
  'lessonAdmin.issue.W_TOC_LIMIT': 'Quá nhiều mục: mục lục chỉ giữ {max} mục đầu.',

  'lessonAdmin.error.titleRequired': 'Nhập tiêu đề.',
  'lessonAdmin.error.titleLong': 'Tiêu đề tối đa 200 ký tự.',
  'lessonAdmin.error.summaryLong': 'Mô tả ngắn tối đa 500 ký tự.',
  'lessonAdmin.error.tags': 'Tối đa 20 thẻ, mỗi thẻ 1–50 ký tự.',
  'lessonAdmin.error.bodyLong':
    'Thân bài quá dài (tối đa 500.000 ký tự). Hãy tách thành nhiều bài.',
  'lessonAdmin.error.fix': 'Sửa các ô báo lỗi trước khi lưu.',

  'lessonAdmin.save': 'Lưu',
  'lessonAdmin.saveShortcut': 'Lưu (Ctrl S)',
  'lessonAdmin.saved': 'Đã lưu bài học.',
  'lessonAdmin.status.saving': 'Đang lưu…',
  'lessonAdmin.status.unsaved': 'Có thay đổi chưa lưu (bản nháp được giữ trên máy này).',
  'lessonAdmin.status.unsavedNoDraft':
    'Có thay đổi chưa lưu. Trình duyệt không cho giữ bản nháp, hãy lưu sớm.',
  'lessonAdmin.status.saved': 'Không có thay đổi chưa lưu.',
  'lessonAdmin.status.savedAt': 'Đã lưu lúc {time}.',

  'lessonAdmin.draft.found': 'Có bản nháp chưa lưu trên máy này (ghi lúc {time}).',
  'lessonAdmin.draft.older':
    'Bài đã được lưu lại sau khi có bản nháp này. Khôi phục rồi lưu thì sẽ được hỏi trước khi ghi đè.',
  'lessonAdmin.draft.restore': 'Khôi phục',
  'lessonAdmin.draft.discard': 'Bỏ bản nháp',
  'lessonAdmin.remoteChanged':
    'Bài học vừa được lưu ở nơi khác (tab khác hoặc người khác). Khi lưu, bạn sẽ được chọn tải bản mới hay ghi đè.',
  'lessonAdmin.remoteChangedAction': 'Xem cách xử lý',

  'lessonAdmin.conflict.title': 'Bài học đã thay đổi trên máy chủ',
  'lessonAdmin.conflict.body':
    'Có người (hoặc tab khác) vừa lưu bài này sau lúc bạn mở. Chọn giữ bản nào.',
  'lessonAdmin.conflict.hint':
    '“Tải bản mới nhất” bỏ thay đổi của bạn và mở bản trên máy chủ. “Ghi đè” lưu bản của bạn thay cho bản trên máy chủ.',
  'lessonAdmin.conflict.reload': 'Tải bản mới nhất',
  'lessonAdmin.conflict.overwrite': 'Ghi đè bằng bản của tôi',

  'lessonAdmin.leave.title': 'Rời trang khi chưa lưu?',
  'lessonAdmin.leave.body':
    'Thay đổi chưa được lưu lên máy chủ. Bản nháp vẫn được giữ trên máy này, mở lại bài sẽ được hỏi khôi phục.',
  'lessonAdmin.leave.confirm': 'Rời trang',
  'lessonAdmin.leave.stay': 'Ở lại',

  'lessonAdmin.image.failed': 'Không chèn được ảnh “{name}”: {reason}',
  'lessonAdmin.image.pasted': 'ảnh dán',
  'lessonAdmin.image.uploaded': 'Đã tải lên ảnh “{name}”.',
  'lessonAdmin.image.reused': 'Ảnh này đã có trong không gian, dùng lại “{name}”.',

  'lessonAdmin.tab.assets': 'Ảnh',
  'lessonAdmin.assets.list': 'Ảnh và file của không gian',
  'lessonAdmin.assets.hint':
    '{count} file. Gọi trong bài học bằng ![](asset:tên). Đổi tên hay xoá không tự sửa các bài đang dùng.',
  'lessonAdmin.assets.hintEmpty': 'Ảnh dùng chung cho các bài học của không gian.',
  'lessonAdmin.assets.empty': 'Chưa có ảnh nào',
  'lessonAdmin.assets.emptyBody':
    'Tải ảnh lên ở đây, hoặc dán / kéo thả ảnh thẳng vào trình soạn bài học.',
  'lessonAdmin.assets.upload': 'Tải ảnh lên',
  'lessonAdmin.assets.shared': 'Dùng chung',
  'lessonAdmin.assets.ofItem': 'Thuộc một mục',
  'lessonAdmin.assets.copy': 'Copy cú pháp chèn “{name}”',
  'lessonAdmin.assets.copied': 'Đã copy {snippet}',
  'lessonAdmin.assets.copyFailed': 'Không copy được, hãy gõ tay ![](asset:tên).',
  'lessonAdmin.assets.duplicate': 'Ảnh này đã có trong không gian với tên “{name}”.',
  'lessonAdmin.assets.rename': 'Đổi tên “{name}”',
  'lessonAdmin.assets.renameTitle': 'Đổi tên ảnh',
  'lessonAdmin.assets.renameSubmit': 'Đổi tên',
  'lessonAdmin.assets.renamed': 'Đã đổi “{from}” thành “{to}”.',
  'lessonAdmin.assets.name': 'Tên mới',
  'lessonAdmin.assets.nameHint': 'Chữ thường không dấu, số, dấu chấm, gạch ngang, gạch dưới.',
  'lessonAdmin.assets.nameInvalid':
    'Tên chỉ gồm chữ thường không dấu, số, dấu chấm, gạch ngang, gạch dưới (tối đa 120 ký tự).',
  'lessonAdmin.assets.checkingUsage': 'Đang tìm bài học đang dùng ảnh này…',
  'lessonAdmin.assets.notUsed': 'Chưa bài học nào gọi tới ảnh này.',
  'lessonAdmin.assets.usageFailed':
    'Không kiểm tra được bài học nào đang dùng ảnh này. Đổi tên / xoá có thể làm bài gọi ảnh bị thiếu ảnh.',
  'lessonAdmin.assets.usedIn': 'Đang dùng trong {list}.',
  'lessonAdmin.assets.usedInMore': 'Đang dùng trong {list} và {count} bài khác.',
  'lessonAdmin.assets.renameWarn':
    'Các bài này sẽ hiện "thiếu ảnh" cho tới khi bạn sửa tham chiếu asset: trong bài.',
  'lessonAdmin.assets.delete': 'Xoá “{name}”',
  'lessonAdmin.assets.deleteTitle': 'Xoá ảnh?',
  'lessonAdmin.assets.deleteBody': 'Xoá hẳn “{name}”, không hoàn tác được.',
  'lessonAdmin.assets.deleteConfirm': 'Xoá ảnh',
  'lessonAdmin.assets.deleted': 'Đã xoá “{name}”.',
  'lessonAdmin.assets.deletedNotCleaned':
    'Đã xoá “{name}”. File trên kho lưu trữ chưa dọn được, sẽ không ảnh hưởng người học.',
  // Wizard "Nhập bằng AI" với mẫu bài học (SVLF, P4-21).
  'importLesson.template.quizGroup': 'Quiz (câu hỏi trắc nghiệm)',
  'importLesson.template.lessonGroup': 'Bài học (bài đọc Markdown)',
  'importLesson.prompt.batchTip':
    'Tài liệu dài thì Claude chia nhiều lô (mỗi lô khoảng {size} mục): dán từng lô vào bước 4 theo đúng thứ tự, gõ “tiếp” trong Claude để lấy lô sau.',
  'importLesson.guard.noLesson': 'Chưa đọc được bài học nào.',
  'importLesson.paste.hint':
    'Dán nguyên câu trả lời của Claude (khối ````markdown). Bài chia nhiều lô thì dán từng lô theo thứ tự: thân bài các lô được nối lại, front matter lấy của lô 1.',
  'importLesson.paste.placeholder':
    '````markdown\n---\nformat: studyvault.lesson\nversion: 2\ntitle: …\n---\n…\n````',
  'importLesson.paste.live': 'Đọc được bài “{title}” · {sections} mục · khoảng {minutes} phút đọc',
  'importLesson.paste.liveErrors': 'Chưa đọc được bài: {errors} lỗi (xem ở bước Kiểm tra)',
  'importLesson.paste.blocks': '{count} khối markdown',
  'importLesson.paste.noBlock': 'Không có khối markdown, lấy cả văn bản',
  'importLesson.paste.empty': 'Không có nội dung',
  'importLesson.paste.frontMatterDiffers':
    'Front matter của lô này khác lô 1: chỉ dùng front matter của lô 1, phần này bị bỏ qua.',
  'importLesson.paste.order':
    'Các lô được nối theo thứ tự trong danh sách. Dán nhầm lô thì xoá đi rồi dán lại.',
  'importLesson.paste.removeBody': 'Phần thân bài của lô này sẽ bị bỏ khỏi bài đang nhập.',
  'importLesson.loc': 'Lô {batch} · dòng {line}',
  'importLesson.check.errors': 'Còn {count} lỗi phải sửa trước khi lưu.',
  'importLesson.check.backToPaste': 'Về bước Dán',
  'importLesson.check.ok': 'Đọc được bài học, không có lỗi.',
  'importLesson.check.size': 'Nội dung',
  'importLesson.check.sizeValue':
    '{sections} mục trong mục lục · khoảng {minutes} phút đọc · {images} ảnh',
  'importLesson.check.frontMatterDiffers':
    'Front matter của lô {list} khác lô 1 (đã bỏ qua, dùng front matter của lô 1).',
  'importLesson.check.warningsHint':
    'Không chặn việc lưu. Có thể sửa sau trong trình soạn bài học, hoặc nhờ Claude sửa rồi dán lại.',
  'importLesson.assets.title': 'Ảnh trong bài',
  'importLesson.assets.space': 'Không gian chứa ảnh',
  'importLesson.assets.spaceHint':
    'Ảnh tải lên ở đây dùng chung cho cả không gian, nên chọn đúng không gian sẽ lưu bài.',
  'importLesson.assets.allPresent': 'Đủ cả {count} ảnh bài học gọi tới.',
  'importLesson.assets.missing':
    'Còn thiếu {count} ảnh. Tải từng ảnh lên đúng tên dưới đây (Claude liệt kê ảnh cần tải sau mỗi lô).',
  'importLesson.assets.upload': 'Tải ảnh lên',
  'importLesson.assets.badName': 'Tên không hợp lệ, sửa trong bài',
  'importLesson.assets.takenByOther': 'Tên này là ảnh riêng của bài khác, đổi tên trong bài',
  'importLesson.assets.optional':
    'Có thể lưu trước rồi tải ảnh sau ở tab Ảnh của không gian; chỗ thiếu ảnh hiện khung giữ chỗ.',
  'importLesson.preview.hint':
    'Bài hiện như người học sẽ thấy. Dữ liệu chưa được lưu; ảnh chưa tải lên hiện khung giữ chỗ.',
  'importLesson.target.existing': 'Bài học có sẵn',
  'importLesson.target.existingHint': 'Thay toàn bộ nội dung của một bài đã có.',
  'importLesson.target.new': 'Bài học mới',
  'importLesson.target.newHint': 'Tạo một mục bài học (nháp) trong không gian đã chọn.',
  'importLesson.target.lesson': 'Bài học',
  'importLesson.target.pick': 'Chọn bài học',
  'importLesson.target.none': 'Không gian này chưa có bài học nào: chọn “Bài học mới”.',
  'importLesson.target.need': 'Chọn bài học.',
  'importLesson.save.summary': 'Sẽ lưu bài “{title}” ({sections} mục trong mục lục).',
  'importLesson.save.target': 'Bài học đích',
  'importLesson.save.replaceWarn':
    'Bài này đã có nội dung: lưu sẽ thay toàn bộ thân bài, tiêu đề, mô tả, thẻ bằng bản vừa nhập.',
  'importLesson.save.submit': 'Lưu bài học',
  'importLesson.save.confirmTitle': 'Thay nội dung bài học?',
  'importLesson.save.confirmBody':
    'Toàn bộ nội dung hiện có của “{title}” sẽ bị thay bằng bản vừa nhập, không hoàn tác được.',
  'importLesson.save.confirm': 'Thay nội dung',
  'importLesson.save.done': 'Đã lưu bài “{title}”.',
} as const;
