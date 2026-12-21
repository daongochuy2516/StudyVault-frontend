// Chuỗi của tô sáng / ghi chú / nét vẽ (Phase 6, W9: P6-14; bảng annotations của 014): ô nổi khi
// chọn chữ, bảng "Ghi chú" của trình đọc bài học và PDF, công cụ bút / cục tẩy trên PDF, mục
// "Dấu trang" và "Ghi chú của tôi" ở /me, mục trợ giúp /help#ghi-chu.
export const annotations = {
  // Màu
  'annot.color.yellow': 'Vàng',
  'annot.color.green': 'Xanh lá',
  'annot.color.blue': 'Xanh dương',
  'annot.color.pink': 'Hồng',
  'annot.color.purple': 'Tím',
  'annot.color.pick': 'Tô màu {color}',
  'annot.color.change': 'Đổi sang màu {color}',

  // Ô nổi khi chọn chữ / bấm vào đoạn đã tô
  'annot.popover.new': 'Tô sáng đoạn đã chọn',
  'annot.popover.edit': 'Đoạn đã tô sáng',
  'annot.note.add': 'Thêm ghi chú',
  'annot.note.edit': 'Sửa ghi chú',
  'annot.note.label': 'Ghi chú',
  'annot.note.placeholder': 'Viết ghi chú của bạn…',
  'annot.note.save': 'Lưu ghi chú',
  'annot.note.cancel': 'Huỷ',
  'annot.note.remove': 'Bỏ ghi chú',
  'annot.note.length': '{n} / {max} ký tự',
  'annot.note.hint': 'Ctrl + Enter để lưu',
  'annot.delete': 'Xoá tô sáng',
  'annot.close': 'Đóng',
  'annot.added': 'Đã tô sáng',
  'annot.noteSaved': 'Đã lưu ghi chú',
  'annot.deleted': 'Đã xoá tô sáng',
  'annot.tooLong': 'Đoạn chọn quá dài: mỗi lần tô tối đa 1000 ký tự.',
  'annot.locked': 'Đang đọc phiên đăng nhập, thử lại sau giây lát.',

  // Bảng "Ghi chú"
  'annot.panel.title': 'Ghi chú',
  'annot.panel.open': 'Ghi chú và tô sáng ({n})',
  'annot.panel.loading': 'Đang tải ghi chú…',
  'annot.panel.empty':
    'Chưa có tô sáng hay ghi chú nào. Chọn một đoạn chữ trong bài để tô màu hoặc ghi chú.',
  'annot.panel.emptyPdf':
    'Chưa có tô sáng hay ghi chú nào. Chọn chữ trên trang để tô màu, hoặc bật bút để vẽ.',
  'annot.panel.jump': 'Đến đoạn này',
  'annot.panel.jumpPage': 'Đến trang {page}',
  'annot.panel.top': 'Đầu bài',
  'annot.panel.page': 'Trang {page}',
  'annot.panel.pageMissing': 'Trang {page} (tệp không còn trang này)',
  'annot.panel.ink': '{n} nét vẽ',
  'annot.panel.orphans': 'Không còn tìm thấy trong bài ({n})',
  'annot.panel.orphansHint':
    'Bài đã được sửa nên các đoạn dưới đây không còn khớp chỗ nào. Ghi chú vẫn được giữ; xoá nếu không cần nữa.',
  'annot.panel.deleteOne': 'Xoá “{quote}”',
  'annot.panel.guestNote':
    'Ghi chú chỉ lưu trên trình duyệt này (xoá dữ liệu trình duyệt là mất). Đăng nhập để lưu vào tài khoản.',
  'annot.panel.privateNote':
    'Ghi chú lưu trong tài khoản của bạn, chỉ bạn xem được (quản trị viên cũng không).',
  'annot.panel.deleteAll': 'Xoá mọi ghi chú của mục này',
  'annot.panel.deleteAllConfirm':
    'Xoá hết {n} tô sáng, ghi chú và nét vẽ của mục này? Không hoàn tác được.',
  'annot.panel.deleteAllYes': 'Xoá hết',
  'annot.panel.deletedAll': 'Đã xoá mọi ghi chú của mục này',
  'annot.move.body': 'Có {n} ghi chú bạn lưu trên máy này từ lúc chưa đăng nhập.',
  'annot.move.go': 'Chuyển vào tài khoản',
  'annot.move.later': 'Để sau',
  'annot.move.done': 'Đã chuyển {n} ghi chú vào tài khoản',
  'annot.move.pendingLabel': '{label}, có {n} ghi chú trên máy chờ chuyển vào tài khoản',

  // PDF: bút, cục tẩy
  'annot.pdf.tools': 'Ghi chú và vẽ',
  'annot.pdf.toolsBar': 'Công cụ ghi chú',
  'annot.pdf.pen': 'Bút vẽ',
  'annot.pdf.eraser': 'Cục tẩy',
  'annot.pdf.penColor': 'Màu bút: {color}',
  'annot.pdf.drawHint': 'Kéo trên trang để vẽ. Tắt bút để cuộn trang bằng ngón tay.',
  'annot.pdf.eraseHint': 'Bấm hoặc kéo qua một nét vẽ để xoá nét đó.',
  'annot.pdf.selectHint': 'Chọn chữ trên trang để tô màu hoặc ghi chú.',
  'annot.pdf.strokeTooBig': 'Nét vẽ quá dài. Hãy vẽ thành nhiều nét ngắn hơn.',
  'annot.pdf.erased': 'Đã xoá nét vẽ',
  'annot.pdf.close': 'Đóng công cụ ghi chú',

  // Trang /me
  'annot.me.bookmarks': 'Dấu trang',
  'annot.me.bookmarksEmpty':
    'Chưa có dấu trang nào. Bấm biểu tượng dấu trang khi đọc bài học hoặc PDF để lưu chỗ cần quay lại.',
  'annot.me.notes': 'Ghi chú của tôi',
  'annot.me.notesEmpty':
    'Chưa có ghi chú nào. Khi đọc bài học hoặc PDF, chọn một đoạn chữ để tô sáng hoặc ghi chú.',
  'annot.me.loadFailed': 'Không tải được danh sách.',
  'annot.me.lesson': 'Bài học',
  'annot.me.pdf': 'PDF',
  'annot.me.inSpace': 'trong {space}',
  'annot.me.more': 'Xem thêm {n}',
  'annot.me.less': 'Thu gọn',
  'annot.me.privacy': 'Dấu trang và ghi chú chỉ bạn xem được, quản trị viên cũng không.',
  'annot.me.deleteAll': 'Xoá mọi ghi chú và dấu trang',
  'annot.me.deleteAllTitle': 'Xoá mọi ghi chú và dấu trang?',
  'annot.me.deleteAllBody':
    'Mọi dấu trang, tô sáng, ghi chú và nét vẽ của bạn ở mọi mục sẽ bị xoá vĩnh viễn, kể cả ở những mục bạn không còn quyền xem.',
  'annot.me.deletedAll': 'Đã xoá {n} dòng',

  // Trợ giúp
  'annot.help.title': 'Tô sáng, ghi chú và vẽ trên PDF',
  'annot.help.intro':
    'Khi đọc bài học hoặc PDF, bạn có thể tô màu đoạn quan trọng, ghi chú bên cạnh và (trên PDF) vẽ tay.',
  'annot.help.select':
    'Chọn một đoạn chữ (kéo chuột, hoặc giữ ngón tay trên điện thoại): ô nổi hiện ra với 5 màu và nút "Thêm ghi chú". Bấm vào đoạn đã tô để đổi màu, sửa ghi chú hoặc xoá.',
  'annot.help.panel':
    'Nút "Ghi chú" trên thanh công cụ mở danh sách mọi đoạn đã tô theo thứ tự trong bài; bấm "Đến đoạn này" để nhảy tới.',
  'annot.help.orphans':
    'Nếu bài được sửa và đoạn đã tô không còn khớp, ghi chú không bị mất: nó nằm ở cuối danh sách, mục "Không còn tìm thấy trong bài", kèm đoạn trích cũ.',
  'annot.help.pdf':
    'Trên PDF: bấm nút "Ghi chú và vẽ" để bật bút (kéo trên trang để vẽ; tắt bút để cuộn trang bằng ngón tay) hoặc cục tẩy (bấm vào nét để xoá).',
  'annot.help.me': 'Trang "Tiến độ của tôi" gom mọi dấu trang và ghi chú của bạn theo từng mục.',
  'annot.help.privacy':
    'Ghi chú của tài khoản chỉ bạn xem được, quản trị viên cũng không. Khách lưu trên trình duyệt đang dùng; đăng nhập rồi mở lại mục đó để chuyển vào tài khoản.',
} as const;
