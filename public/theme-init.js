// Chạy đồng bộ trong <head>, trước khi React tải. Giữ khớp với src/theme/theme.ts.
(function () {
  var pref = null;
  try {
    pref = localStorage.getItem('sv.theme');
  } catch {
    /* localStorage bị chặn: dùng theo hệ thống */
  }
  var dark =
    pref === 'dark' ||
    (pref !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
})();
