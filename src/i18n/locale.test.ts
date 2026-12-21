import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Trạng thái ngôn ngữ ở cấp module: mỗi test nạp bản mới (resetModules) sau khi đặt localStorage.
type LocaleModule = typeof import('./locale');
type TModule = typeof import('./t');

async function fresh(): Promise<{ locale: LocaleModule; t: TModule['t'] }> {
  vi.resetModules();
  const locale = await import('./locale');
  const { t } = await import('./t');
  return { locale, t };
}

beforeEach(() => {
  localStorage.setItem('sv.lang', 'vi');
  document.documentElement.lang = 'vi';
});

afterEach(() => {
  vi.doUnmock('./en');
  localStorage.setItem('sv.lang', 'vi');
});

describe('hintFromLanguages', () => {
  it('có tiếng Việt ở đâu cũng chọn vi; tiếng Anh đứng đầu chọn en; còn lại vi', async () => {
    const { locale } = await fresh();
    expect(locale.hintFromLanguages(['en-US', 'en'])).toBe('en');
    expect(locale.hintFromLanguages(['EN'])).toBe('en');
    expect(locale.hintFromLanguages(['en-US', 'vi-VN'])).toBe('vi');
    expect(locale.hintFromLanguages(['vi'])).toBe('vi');
    expect(locale.hintFromLanguages(['fr-FR', 'en'])).toBe('vi');
    expect(locale.hintFromLanguages([])).toBe('vi');
    // "vietnam" giả: không phải thẻ vi.
    expect(locale.hintFromLanguages(['vio'])).toBe('vi');
  });
});

describe('detectLocale', () => {
  it('lựa chọn đã lưu thắng gợi ý trình duyệt (jsdom là en-US)', async () => {
    const { locale } = await fresh();
    localStorage.setItem('sv.lang', 'vi');
    expect(locale.detectLocale()).toBe('vi');
    localStorage.setItem('sv.lang', 'en');
    expect(locale.detectLocale()).toBe('en');
  });

  it('chưa lưu hoặc giá trị lạ → dùng gợi ý', async () => {
    const { locale } = await fresh();
    localStorage.removeItem('sv.lang');
    expect(locale.readStoredLocale()).toBeNull();
    expect(locale.detectLocale()).toBe('en');
    localStorage.setItem('sv.lang', 'fr');
    expect(locale.readStoredLocale()).toBeNull();
  });
});

describe('setLocale', () => {
  it('mặc định vi; đổi sang en: giữ tiếng Việt tới khi chunk tải xong, lưu lựa chọn, đặt <html lang>', async () => {
    const { locale, t } = await fresh();
    expect(locale.getLocale()).toBe('vi');
    expect(locale.isLocaleReady()).toBe(true);
    expect(t('nav.home')).toBe('Trang chủ');

    const listener = vi.fn<() => void>();
    const unsubscribe = locale.subscribeLocale(listener);
    const pending = locale.setLocale('en');
    // Chunk chưa về: chọn rồi nhưng vẫn hiển thị tiếng Việt (không hiện khoá thô).
    expect(locale.getPreferredLocale()).toBe('en');
    expect(locale.getLocale()).toBe('vi');
    expect(t('nav.home')).toBe('Trang chủ');
    expect(localStorage.getItem('sv.lang')).toBe('en');

    await pending;
    expect(locale.getLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(locale.getIntlLocale()).toBe('en-GB');
    expect(t('nav.home')).toBe('Home');
    expect(t('ui.confirm.typeToConfirm', { text: 'xoá' })).toBe('Type “xoá” to confirm');
    expect(listener).toHaveBeenCalled();

    await locale.setLocale('vi');
    expect(locale.getLocale()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
    expect(localStorage.getItem('sv.lang')).toBe('vi');
    expect(t('nav.home')).toBe('Trang chủ');
    unsubscribe();
  });

  it('khoá chưa dịch rơi về tiếng Việt', async () => {
    vi.doMock('./en', () => ({ en: { 'nav.home': 'Home' } }));
    const { locale, t } = await fresh();
    await locale.setLocale('en');
    expect(t('nav.home')).toBe('Home');
    expect(t('nav.login')).toBe('Đăng nhập');
  });

  it('bấm lại tiếng Việt khi chunk đang tải thì ở lại tiếng Việt', async () => {
    const { locale } = await fresh();
    const pending = locale.setLocale('en');
    await locale.setLocale('vi');
    await pending;
    expect(locale.getLocale()).toBe('vi');
    expect(localStorage.getItem('sv.lang')).toBe('vi');
  });

  it('tải chunk lỗi: quay về ngôn ngữ đang hiển thị, ném lỗi', async () => {
    vi.doMock('./en', () => {
      throw new Error('offline');
    });
    const { locale } = await fresh();
    await expect(locale.setLocale('en')).rejects.toThrow(/error/i);
    expect(locale.getLocale()).toBe('vi');
    expect(locale.getPreferredLocale()).toBe('vi');
    expect(localStorage.getItem('sv.lang')).toBe('vi');
  });
});

describe('mở trang với lựa chọn en', () => {
  it('tải chunk ngay khi module chạy; xong thì hiển thị tiếng Anh', async () => {
    localStorage.setItem('sv.lang', 'en');
    const { locale, t } = await fresh();
    expect(locale.getPreferredLocale()).toBe('en');
    expect(locale.isLocaleReady()).toBe(false);
    expect(t('nav.home')).toBe('Trang chủ');
    await locale.whenLocaleReady();
    expect(locale.isLocaleReady()).toBe(true);
    expect(locale.getLocale()).toBe('en');
    expect(t('nav.home')).toBe('Home');
  });

  it('chunk lỗi lúc mở trang: ở lại tiếng Việt nhưng giữ lựa chọn', async () => {
    localStorage.setItem('sv.lang', 'en');
    vi.doMock('./en', () => {
      throw new Error('offline');
    });
    const { locale } = await fresh();
    await locale.whenLocaleReady();
    expect(locale.isLocaleReady()).toBe(true);
    expect(locale.getLocale()).toBe('vi');
    expect(localStorage.getItem('sv.lang')).toBe('en');
  });
});

describe('sửa sau review W15i', () => {
  it('tải lỗi sau khi người dùng đã quay về tiếng Việt: không ném lỗi (không toast thừa)', async () => {
    let fail!: (error: Error) => void;
    vi.doMock('./en', () => new Promise((_resolve, reject) => (fail = reject)));
    const { locale } = await fresh();
    const pending = locale.setLocale('en');
    await locale.setLocale('vi');
    await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
    fail(new Error('offline'));
    await expect(pending).resolves.toBeUndefined();
    expect(locale.getLocale()).toBe('vi');
    expect(localStorage.getItem('sv.lang')).toBe('vi');
  });

  it('import() trả về undefined (preload helper của Vite nuốt lỗi): coi là lỗi, không bật en', async () => {
    vi.doMock('./en', () => ({ en: undefined }));
    const { locale } = await fresh();
    await expect(locale.setLocale('en')).rejects.toThrow(/unavailable/);
    expect(locale.getLocale()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
    expect(locale.getIntlLocale()).toBe('vi-VN');
    expect(locale.isEnLoading()).toBe(false);
  });

  it('isEnLoading đúng trong lúc tải và báo cho listener', async () => {
    const { locale } = await fresh();
    const listener = vi.fn<() => void>();
    locale.subscribeLocale(listener);
    const pending = locale.setLocale('en');
    expect(locale.isEnLoading()).toBe(true);
    await pending;
    expect(locale.isEnLoading()).toBe(false);
    expect(listener.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('quá hạn chờ lúc mở trang (abandonBootLocale): chunk tới muộn không tự đổi; chọn lại thì đổi', async () => {
    localStorage.setItem('sv.lang', 'en');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.doMock('./en', async () => {
      await gate;
      return { en: { 'nav.home': 'Home' } };
    });
    const { locale, t } = await fresh();
    expect(locale.isLocaleReady()).toBe(false);
    locale.abandonBootLocale();
    expect(locale.isLocaleReady()).toBe(true);
    release();
    await locale.whenLocaleReady();
    expect(locale.getLocale()).toBe('vi');
    expect(t('nav.home')).toBe('Trang chủ');
    // Lựa chọn đã lưu giữ nguyên cho lần mở sau.
    expect(localStorage.getItem('sv.lang')).toBe('en');
    await locale.setLocale('en');
    expect(locale.getLocale()).toBe('en');
    expect(t('nav.home')).toBe('Home');
  });

  it('hasUnsavedChanges hỏi các handler beforeunload sẵn có', async () => {
    const { locale } = await fresh();
    expect(locale.hasUnsavedChanges()).toBe(false);
    const guard = (e: Event) => e.preventDefault();
    window.addEventListener('beforeunload', guard);
    expect(locale.hasUnsavedChanges()).toBe(true);
    window.removeEventListener('beforeunload', guard);
    expect(locale.hasUnsavedChanges()).toBe(false);
  });
});

describe('t(): dạng số nhiều {x|một|nhiều}', () => {
  it('chọn dạng theo Intl.PluralRules, # là giá trị; giá trị đã định dạng vẫn đúng', async () => {
    vi.doMock('./en', () => ({
      en: { 'nav.home': '{count|# question|# questions} in {name}' },
    }));
    const { locale, t } = await fresh();
    await locale.setLocale('en');
    expect(t('nav.home', { count: 1, name: 'A' })).toBe('1 question in A');
    expect(t('nav.home', { count: 0, name: 'A' })).toBe('0 questions in A');
    expect(t('nav.home', { count: 2, name: 'A' })).toBe('2 questions in A');
    expect(t('nav.home', { count: '1,149', name: 'A' })).toBe('1,149 questions in A');
    expect(t('nav.home', { count: '1', name: 'A' })).toBe('1 question in A');
    // Thiếu tham số: giữ nguyên như {x}.
    expect(t('nav.home', { name: 'A' })).toBe('{count|# question|# questions} in A');
  });
});
