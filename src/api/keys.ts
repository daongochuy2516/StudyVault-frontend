// Query key của TanStack Query chỉ được tạo ở đây, để invalidate không bị sót.
// Phase 1 thêm: space, items, access…
export const queryKeys = {
  all: ['sv'] as const,
} as const;
