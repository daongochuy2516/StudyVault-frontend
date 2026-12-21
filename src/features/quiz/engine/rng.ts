// RNG có seed: cùng seed → cùng dãy số, để mở lại phiên vẫn giữ nguyên thứ tự trộn.

export type Rng = () => number;

/** Ép về uint32 (seed lưu trong phiên phải là số nguyên không âm < 2^32). */
export function toSeed(value: number): number {
  return Number.isFinite(value) ? Math.trunc(value) >>> 0 : 0;
}

/** mulberry32: nhỏ, nhanh, đủ đều cho việc trộn đề. Trả số trong [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = toSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed ngẫu nhiên mới: ưu tiên crypto, không có thì dùng Math.random. */
export function randomSeed(): number {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    c.getRandomValues(buf);
    return buf[0] ?? 0;
  }
  return Math.floor(Math.random() * 4294967296) >>> 0;
}

/** Fisher–Yates, trả mảng mới (không sửa mảng vào). */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}
