// Query key của TanStack Query chỉ được tạo ở đây, để invalidate không bị sót.
export const queryKeys = {
  all: ['sv'] as const,
  auth: {
    profile: (userId: string | null) => ['sv', 'auth', 'profile', userId] as const,
  },
  settings: ['sv', 'settings'] as const,
  spaces: {
    all: ['sv', 'spaces'] as const,
    home: ['sv', 'spaces', 'home'] as const,
    // space_access() so khớp lower(btrim(slug)): chuẩn hoá ở key để /s/Triet-Hoc và /s/triet-hoc
    // dùng chung một mục cache, unlock invalidate theo slug chuẩn cũng trúng.
    access: (slug: string) => ['sv', 'spaces', 'access', slug.trim().toLowerCase()] as const,
    admin: ['sv', 'spaces', 'admin'] as const,
    detail: (id: string) => ['sv', 'spaces', 'detail', id] as const,
    hasPassword: (id: string) => ['sv', 'spaces', 'has-password', id] as const,
    /** can_edit_space + can_manage_space của người đang xem (011). */
    rights: (id: string) => ['sv', 'spaces', 'rights', id] as const,
    /** list_space_members (011). */
    members: (id: string) => ['sv', 'spaces', 'members', id] as const,
    /** can_duplicate_space (025_fork_toggle, D-55). */
    canDuplicate: (id: string) => ['sv', 'spaces', 'can-duplicate', id] as const,
  },
  items: {
    all: ['sv', 'items'] as const,
    bySpace: (spaceId: string) => ['sv', 'items', 'space', spaceId] as const,
    detail: (id: string) => ['sv', 'items', 'detail', id] as const,
  },
  quizzes: {
    all: ['sv', 'quizzes'] as const,
    detail: (itemId: string) => ['sv', 'quizzes', 'detail', itemId] as const,
    /**
     * get_quiz_content theo chế độ (023, D-51). Nằm dưới detail(itemId): invalidate detail là tải lại
     * mọi chế độ của quiz đó.
     */
    content: (itemId: string, mode: string) =>
      ['sv', 'quizzes', 'detail', itemId, 'content', mode] as const,
  },
  // Bài thi chấm trên server (023, D-51). Theo danh tính: AuthProvider reset `all`.
  exams: {
    all: ['sv', 'exams'] as const,
    /** Tiền tố mọi review / pastPaper (xoá khi xoá tiến độ). */
    reviewAll: ['sv', 'exams', 'review'] as const,
    pastPaperAll: ['sv', 'exams', 'past-paper'] as const,
    /** get_exam_review của một phiên đã nộp. */
    review: (sessionId: string) => ['sv', 'exams', 'review', sessionId] as const,
    /** Đề của một lượt thi (start_exam / get_exam_paper), khoá theo attemptId của phiên trên máy. */
    paper: (attemptId: string) => ['sv', 'exams', 'paper', attemptId] as const,
    /** my_revealed_answers của một quiz (kho đáp án sau khi nộp). */
    reveals: (quizId: string) => ['sv', 'exams', 'reveals', quizId] as const,
    /** Tiền tố mọi my_exam_history (037). */
    historyAll: ['sv', 'exams', 'history'] as const,
    /** my_exam_history: bài đã nộp của tôi ở một quiz, null = mọi quiz. */
    history: (quizId: string | null) => ['sv', 'exams', 'history', quizId] as const,
    /** Đề của một bài đã nộp mở từ danh sách (get_exam_paper), khoá theo phiên trên server. */
    pastPaper: (sessionId: string) => ['sv', 'exams', 'past-paper', sessionId] as const,
  },
  // Bài học, file của mục pdf / html, ảnh của không gian (009_lessons_files).
  lessons: {
    all: ['sv', 'lessons'] as const,
    /** get_lesson */
    detail: (itemId: string) => ['sv', 'lessons', 'detail', itemId] as const,
    /** Thân bài các bài học của một không gian (cảnh báo nơi đang dùng asset khi đổi tên / xoá). */
    bySpace: (spaceId: string) => ['sv', 'lessons', 'space', spaceId] as const,
  },
  itemFiles: {
    all: ['sv', 'item-files'] as const,
    detail: (itemId: string) => ['sv', 'item-files', 'detail', itemId] as const,
    /** File trùng nội dung (cùng sha256) mà người gọi xem được. */
    bySha256: (sha256: string) => ['sv', 'item-files', 'sha256', sha256] as const,
  },
  assets: {
    all: ['sv', 'assets'] as const,
    bySpace: (spaceId: string) => ['sv', 'assets', 'space', spaceId] as const,
  },
  // Tiến độ học (010_progress). Key không chứa danh tính: AuthProvider reset `all` khi đổi người.
  progress: {
    all: ['sv', 'progress'] as const,
    /** my_quiz_summary */
    quiz: (itemId: string) => ['sv', 'progress', 'quiz', itemId] as const,
    /** my_progress */
    mine: ['sv', 'progress', 'mine'] as const,
    /** Tiền tố mọi my_space_progress (invalidate khi trạng thái bài học đổi). */
    spaceAll: ['sv', 'progress', 'space'] as const,
    /** my_space_progress */
    space: (spaceId: string) => ['sv', 'progress', 'space', spaceId] as const,
    /** my_lesson_progress */
    lesson: (itemId: string) => ['sv', 'progress', 'lesson', itemId] as const,
    quizStats: (itemId: string) => ['sv', 'progress', 'quiz-stats', itemId] as const,
    /** user_progress */
    user: (userId: string) => ['sv', 'progress', 'user', userId] as const,
    /** Ôn tập ngắt quãng (013_srs): tiền tố, my_due_summary, my_due_questions, my_review_status. */
    srsAll: ['sv', 'progress', 'srs'] as const,
    dueSummary: ['sv', 'progress', 'srs', 'summary'] as const,
    due: (itemId: string) => ['sv', 'progress', 'srs', 'due', itemId] as const,
    review: (itemId: string) => ['sv', 'progress', 'srs', 'review', itemId] as const,
  },
  invites: ['sv', 'invites'] as const,
  inviteCheckAll: ['sv', 'invite-check'] as const,
  inviteCheck: (code: string) => ['sv', 'invite-check', code] as const,
  adminUsers: ['sv', 'admin-users'] as const,
  /** admin-users 'capabilities' (SMTP có chưa, D-48). Nằm dưới tiền tố adminUsers: reset cùng. */
  adminCapabilities: ['sv', 'admin-users', 'capabilities'] as const,
  // Lịch sử nhập (012_import_history): list_import_runs theo mục.
  imports: {
    all: ['sv', 'imports'] as const,
    byItem: (itemId: string) => ['sv', 'imports', 'item', itemId] as const,
  },
  // Mẫu prompt admin sửa trong web (prompt_overrides, 012).
  prompts: {
    all: ['sv', 'prompts'] as const,
    overrides: ['sv', 'prompts', 'overrides'] as const,
  },
  // Dấu trang / ghi chú (014_annotations). Key không chứa danh tính: AuthProvider reset `all`.
  annotations: {
    all: ['sv', 'annotations'] as const,
    /** Dấu trang của một mục; mode = 'account' (server) | 'guest' (localStorage) | 'off'. */
    bookmarks: (itemId: string, mode: string) =>
      ['sv', 'annotations', 'bookmarks', itemId, mode] as const,
    /** my_bookmarks */
    mine: ['sv', 'annotations', 'mine'] as const,
    /** Tô sáng / ghi chú / nét vẽ của một mục (W9); mode như bookmarks. */
    item: (itemId: string, mode: string) => ['sv', 'annotations', 'item', itemId, mode] as const,
    /** Ghi chú của tôi ở mọi mục (trang /me, W9). */
    notes: ['sv', 'annotations', 'notes'] as const,
  },
  // Thùng rác (015_trash): list_trash. Theo danh tính: AuthProvider reset `all`.
  trash: {
    all: ['sv', 'trash'] as const,
    list: ['sv', 'trash', 'list'] as const,
  },
  // Tìm kiếm toàn site (019_search). Kết quả theo danh tính: AuthProvider reset `searchAll`.
  searchAll: ['sv', 'search'] as const,
  search: (q: string, filters: { type: string; space: string | null }) =>
    ['sv', 'search', q, filters] as const,
  // Nhật ký thao tác (017_audit): select audit_logs theo bộ lọc. Theo danh tính: AuthProvider reset `all`.
  audit: {
    all: ['sv', 'audit'] as const,
    list: (filters: object) => ['sv', 'audit', 'list', filters] as const,
    spaces: ['sv', 'audit', 'spaces'] as const,
  },
  // Bản lưu offline trong IndexedDB (P6-20, src/lib/offline). Theo danh tính: AuthProvider reset `all`.
  offline: {
    all: ['sv', 'offline'] as const,
    access: (slug: string) => ['sv', 'offline', 'access', slug.trim().toLowerCase()] as const,
    item: (slug: string, itemSlug: string) =>
      ['sv', 'offline', 'item', slug.trim().toLowerCase(), itemSlug] as const,
    library: ['sv', 'offline', 'library'] as const,
  },
  // Câu hỏi :::quiz trong bài học (020_embeds). Theo danh tính (quiz nháp): AuthProvider reset `all`.
  embeds: {
    all: ['sv', 'embeds'] as const,
    /** get_embedded_questions: refs = 'slug:p1/12,p1/13'. */
    questions: (lessonItemId: string, refs: string) =>
      ['sv', 'embeds', 'questions', lessonItemId, refs] as const,
  },
  // Trang tình trạng (021_ops_stats, chỉ admin): admin_status, health của Edge Function theo tên.
  ops: {
    all: ['sv', 'ops'] as const,
    status: ['sv', 'ops', 'status'] as const,
    health: (fn: string) => ['sv', 'ops', 'health', fn] as const,
    // 027_backup_requests: các lần sao lưu lên R2 (list_backups, chỉ admin).
    backups: ['sv', 'ops', 'backups'] as const,
    // Edge Function `restore` (D-67): quyền + các lần khôi phục; các bản sao lưu có trên R2.
    restore: ['sv', 'ops', 'restore'] as const,
    restoreBackups: ['sv', 'ops', 'restore', 'backups'] as const,
  },
  // Lượt xem (021_ops_stats): space_view_stats theo (không gian, số ngày), site_view_top.
  views: {
    all: ['sv', 'views'] as const,
    space: (id: string, days: number) => ['sv', 'views', 'space', id, days] as const,
    top: (days: number, limit: number) => ['sv', 'views', 'top', days, limit] as const,
  },
  // Hình nền của tài khoản (040_wallpapers, D-78). Theo danh tính: AuthProvider reset `all`.
  wallpapers: {
    all: ['sv', 'wallpapers'] as const,
    /** my_wallpapers: các ô, ảnh đang dùng, độ phủ, độ mờ. */
    state: (userId: string) => ['sv', 'wallpapers', 'state', userId] as const,
    /** File ảnh (Blob) theo id của ô: thêm ảnh mới là id mới nên nội dung không đổi. */
    image: (userId: string, id: string) => ['sv', 'wallpapers', 'image', userId, id] as const,
    /** mutationKey: mọi thao tác ghi / chỉ thêm và xoá ảnh / chỉ cài đặt. */
    writes: (userId: string) => ['sv', 'wallpapers', 'write', userId] as const,
    fileWrites: (userId: string) => ['sv', 'wallpapers', 'write', userId, 'file'] as const,
    prefWrites: (userId: string) => ['sv', 'wallpapers', 'write', userId, 'prefs'] as const,
  },
  files: {
    all: ['sv', 'files'] as const,
    /** URL đã ký cho nhiều đường dẫn; `examSession` = phiên thi kèm theo (ảnh đề, lời giải). */
    signed: (paths: readonly string[], examSession: string | null = null) =>
      ['sv', 'files', 'signed', [...paths].sort(), examSession] as const,
    signedFile: (path: string, download: string | null, examSession: string | null = null) =>
      ['sv', 'files', 'signed-file', path, download, examSession] as const,
    /** Nội dung chữ của file (trang HTML) theo đường dẫn: đường dẫn có uuid nên không đổi nội dung. */
    text: (path: string) => ['sv', 'files', 'text', path] as const,
  },
} as const;
