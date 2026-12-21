// Chuỗi của form mục PDF / HTML trong admin (P4-11, P4-15).
export const fileItem = {
  'fileItem.pdf.addTitle': 'Thêm tài liệu PDF',
  'fileItem.pdf.editTitle': 'Sửa mục PDF',
  'fileItem.html.addTitle': 'Thêm trang HTML',
  'fileItem.html.editTitle': 'Sửa mục trang HTML',
  'fileItem.add': 'Thêm mục',
  'fileItem.added': 'Đã thêm “{title}”.',
  'fileItem.slugHint':
    'Dùng trong đường dẫn của mục. Chỉ chữ thường không dấu, số và dấu gạch ngang.',
  'fileItem.file': 'File',
  'fileItem.pdf.fileHint': 'Một file .pdf, tối đa 50 MB.',
  'fileItem.html.fileHint':
    'Một file .html tự chứa (CSS, script, ảnh nhúng sẵn trong file), tối đa 10 MB.',
  'fileItem.choose': 'Chọn file',
  'fileItem.replace': 'Thay file',
  'fileItem.chosen': 'Đã chọn: {name} · {size}',
  'fileItem.current': 'File hiện tại: {name} · {size}',
  'fileItem.currentPages': 'File hiện tại: {name} · {size} · {pages} trang',
  'fileItem.none': 'Mục này chưa có file.',
  'fileItem.fileRequired': 'Chọn file để tải lên.',
  'fileItem.checking': 'Đang kiểm file…',
  'fileItem.pages': '{n} trang',
  'fileItem.pagesUnknown':
    'Không đếm được số trang (PDF có mật khẩu hoặc hỏng?). Vẫn tải lên được.',
  'fileItem.duplicate': 'File này trùng nội dung với mục đã có trong không gian: {titles}.',
  'fileItem.relativeRefs':
    'Trang có tham chiếu tới file ngoài sẽ không tải được khi xem (trang chạy trong khung cách ly, chỉ có nội dung của chính file): {refs}. Hãy nhúng chúng vào file.',
  'fileItem.relativeRefsMore': '{refs} và các file khác',
  'fileItem.charset':
    'Trang khai báo bảng mã “{charset}”. Trình xem đọc mọi trang theo UTF-8 nên chữ có dấu có thể bị lỗi; hãy lưu lại file dạng UTF-8.',
  'fileItem.allowDownload': 'Cho tải PDF về',
  'fileItem.allowDownloadHint':
    'Chỉ ẩn / hiện nút tải trong trình xem; người xem được vẫn có thể lưu file.',
  'fileItem.uploading': 'Đang tải lên… {pct}%',
  'fileItem.uploadFailed': 'Đã tạo mục nhưng chưa tải được file: {message} Bấm Lưu để thử lại.',
  'fileItem.cleanupFailed':
    'Đã thay file. File cũ chưa xoá được khỏi kho, không ảnh hưởng người học.',
  'fileItem.saved': 'Đã lưu “{title}”.',
} as const;
