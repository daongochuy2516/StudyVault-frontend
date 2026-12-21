// Module ảo do plugin svMigrations trong vite.config.ts sinh ra (P6-23, D-47).
declare module 'virtual:sv-migrations' {
  /** Tên file migration đi kèm bản build (không đuôi .sql), đã sắp xếp; null khi build không có repo backend. */
  export const migrations: string[] | null;
  export const build: { commit: string | null; builtAt: string };
}
