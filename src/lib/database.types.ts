// Sinh tự động bằng `npm run gen:types`. Không sửa tay.
// Bản tạm của Phase 0, viết theo 001_init.sql. Chạy gen:types sau khi 001 đã chạy ở prod để thay.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      app_migrations: {
        Row: { id: string; applied_at: string };
        Insert: { id: string; applied_at?: string };
        Update: { id?: string; applied_at?: string };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
