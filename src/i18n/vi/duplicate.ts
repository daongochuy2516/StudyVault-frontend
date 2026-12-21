// Chuỗi của nhân bản mục / không gian (P6-05, D-44): hộp thoại ở tab Mục và trang Không gian,
// trợ giúp. Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const duplicate = {
  'duplicate.action': 'Nhân bản',
  'duplicate.item.label': 'Nhân bản “{title}”',
  'duplicate.space.label': 'Nhân bản không gian “{title}”',
  'duplicate.item.title': 'Nhân bản mục',
  'duplicate.space.title': 'Nhân bản không gian',
  'duplicate.item.description':
    'Chép mục cùng nội dung (câu hỏi, bài học, file, ảnh) thành một mục nháp mới. Không chép tiến độ học, ghi chú và lịch sử nhập.',
  'duplicate.space.description':
    'Chép mọi mục (trừ mục trong thùng rác), ảnh và ảnh bìa sang một không gian mới. Không gian mới ở mức riêng tư, nháp, không mật khẩu, không thành viên; bạn là chủ.',
  'duplicate.target': 'Chép vào không gian',
  'duplicate.targetHint':
    'Chỉ có không gian bạn sửa được. Chép sang không gian khác cũng chép ảnh dùng chung mà bài học gọi tới.',
  'duplicate.disabled':
    'Không gian này đang tắt “Cho phép nhân bản”: chỉ chủ không gian và admin nhân bản được. Nhờ chủ không gian bật công tắc trong tab Truy cập.',
  'duplicate.targetCurrent': '{title} (không gian này)',
  'duplicate.targetLoading': 'Đang tải danh sách không gian…',
  'duplicate.targetThis': 'Không gian này',
  'duplicate.targetLoadFailed':
    'Không tải được danh sách không gian ({message}). Vẫn nhân bản được trong không gian này.',
  'duplicate.titleField': 'Tiêu đề bản sao',
  'duplicate.slugField': 'Slug bản sao',
  'duplicate.slugHint': 'Chỉ chữ thường không dấu, số và gạch nối.',
  'duplicate.titleSuffix': ' (bản sao)',
  'duplicate.submit': 'Nhân bản',

  // Chép file
  'duplicate.copying': 'Đang chép file {done}/{total}…',
  'duplicate.copyingLabel': 'Tiến độ chép file',
  'duplicate.copyingHint': 'Đừng đóng trang cho tới khi chép xong.',
  'duplicate.failed.title': 'Còn {count} file chưa chép được',
  'duplicate.failed.body':
    'Bản sao đã tạo nhưng thiếu các file này: ảnh, PDF, trang HTML hoặc ảnh bìa tương ứng sẽ không hiện. Bấm Chép lại file để thử lại. Đóng hộp thoại thì danh sách này không được giữ: phải tải lại từng file ở bản sao.',
  'duplicate.failed.list': 'File chưa chép',
  'duplicate.retry': 'Chép lại file',
  'duplicate.closeAnyway': 'Đóng, bỏ qua file lỗi',

  // Công tắc ở tab Truy cập (025_fork_toggle, D-55)
  'duplicate.toggle.label': 'Cho phép nhân bản',
  'duplicate.toggle.hint':
    'Bật: người cùng sửa cũng nhân bản được mục và cả không gian này (bản sao không gian thuộc về người nhân bản). Tắt (mặc định): chỉ chủ không gian và admin.',

  // Kết quả
  'duplicate.done.item': 'Đã nhân bản “{title}”.',
  'duplicate.done.itemOther': 'Đã nhân bản “{title}” sang “{space}”.',
  'duplicate.done.space': 'Đã nhân bản không gian “{title}”.',

  // Lỗi
  'duplicate.error.assetConflict':
    'Không gian đích đã có ảnh trùng tên nhưng khác nội dung: {names}. Đổi tên ảnh ở một trong hai không gian rồi thử lại.',
  'duplicate.error.tooLarge':
    'Không gian quá lớn để nhân bản một lần (tối đa 500 mục và 2000 file). Chia nhỏ không gian hoặc nhân bản từng mục.',
  'duplicate.error.assetConflictShort':
    'Không gian đích đã có ảnh trùng tên nhưng khác nội dung. Đổi tên ảnh rồi thử lại.',

  // Trợ giúp
  'duplicate.help.title': 'Nhân bản không gian và mục',
  'duplicate.help.intro':
    'Dùng khi muốn làm đề mới từ đề cũ, tách một bài học sang không gian khác, hoặc mở lớp mới từ bộ tài liệu đã có.',
  'duplicate.help.item':
    'Mục: bấm nút nhân bản ở dòng của mục trong tab Mục, chọn không gian đích, sửa tiêu đề và slug. Bản sao là nháp, đứng cuối danh sách.',
  'duplicate.help.space':
    'Không gian: bấm nút nhân bản ở trang Không gian. Không gian mới ở mức riêng tư, nháp, không mật khẩu, không thành viên; mỗi mục giữ trạng thái cũ nhưng chưa ai thấy cho tới khi bạn xuất bản không gian.',
  'duplicate.help.what':
    'Được chép: câu hỏi (số câu, đáp án, giải thích; bỏ cờ cảnh báo lúc nhập), bài học, link, file PDF / HTML, ảnh và ảnh bìa. Không chép: tiến độ học, lượt làm bài, ghi chú, dấu trang, lịch sử nhập, thành viên, mật khẩu.',
  'duplicate.help.assets':
    'Chép bài học sang không gian khác cũng chép ảnh dùng chung mà bài gọi tới. Nếu không gian đích đã có ảnh cùng tên nhưng khác nội dung thì không chép, để bài không hiện nhầm ảnh: đổi tên ảnh rồi thử lại. Trong cùng không gian, ảnh riêng của bài được đặt tên mới và bài sao tự đổi theo.',
  'duplicate.help.files':
    'File được chép sau khi tạo bản sao. Nếu mạng lỗi giữa chừng, hộp thoại giữ danh sách file chưa chép và có nút Chép lại file. Đóng hộp thoại khi còn file lỗi thì phải tải lại các file đó ở bản sao.',
  'duplicate.help.embeds':
    'Câu hỏi nhúng trong bài học trỏ tới quiz theo slug trong cùng không gian. Chép bài học sang không gian khác không chép quiz đó: hãy nhân bản quiz sang trước (giữ nguyên slug), hoặc sửa slug trong khối nhúng của bài sao.',
  'duplicate.help.who':
    'Chủ không gian và admin luôn nhân bản được. Người cùng sửa chỉ nhân bản được (mục, trong cùng không gian hay sang không gian khác, và cả không gian) khi chủ không gian bật “Cho phép nhân bản” ở tab Truy cập; công tắc mặc định tắt và không được chép sang bản sao. Không gian đích phải là không gian bạn sửa được; nhân bản không gian cần thêm quyền tạo không gian, bản sao thuộc về người nhân bản.',
} as const;
