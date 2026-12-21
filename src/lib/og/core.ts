/*
  Thẻ OG cho link không gian (P6-21, D-41). Mã thuần, KHÔNG import gì: Netlify Edge Function
  `netlify/edge-functions/og.ts` (Deno) import file này bằng đường dẫn tương đối kèm đuôi .ts, còn
  Vitest kiểm nó với fetch giả (không mạng).

  Luồng: chỉ bot xem trước link (Facebook, Zalo, Slack…) mới bị xử lý; người dùng và bot tìm kiếm
  đi thẳng (Q-13: chỉ OG, không SEO). Hỏi Supabase như khách (publishable key, không phiên) nên
  RLS giới hạn ở dữ liệu mọi người xem được; meta "giàu" chỉ khi không gian public + đã xuất bản +
  space_access trả ok. Còn lại dùng meta chung của site. Lỗi bất kỳ: trả nguyên response.
*/

/** Bot xem trước link. Bot tìm kiếm (Googlebot, bingbot…) cố ý không có (Q-13). */
const CRAWLER_RE =
  /facebookexternalhit|facebot|zalo|twitterbot|slackbot|discordbot|telegrambot|linkedinbot|whatsapp|applebot|skypeuripreview/i;

export const LOOKUP_TIMEOUT_MS = 1500;
export const CACHE_TTL_MS = 5 * 60 * 1000;
export const CACHE_MAX_ENTRIES = 500;
export const DESCRIPTION_MAX = 200;
/** Phải khớp FILES_BASE_URL trong src/api/files.ts (test kiểm). */
export const DEFAULT_FILES_BASE = 'https://stvfiles.daongochuy.qzz.io';
export const DEFAULT_OG_IMAGE_PATH = '/icons/og-default.png';
export const DEFAULT_OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;
export const DEFAULT_SITE_NAME = 'StudyVault';

const SPACE_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Trình duyệt trong app Zalo (người thật mở link trong Zalo) cũng có chữ "Zalo" trong UA, kèm các
 * dấu hiệu riêng của app: "Zalo android/…", "Zalo iOS/…", "ZaloTheme/…", "ZaloLanguage/…". Những
 * người này đi thẳng như mọi người dùng khác (không chờ tra cứu, giữ ETag).
 */
const IN_APP_BROWSER_RE = /\bZalo(?:Theme|Language)\/|\bZalo (?:android|iOS)\//i;

export function isCrawler(userAgent: string | null | undefined): boolean {
  return !!userAgent && CRAWLER_RE.test(userAgent) && !IN_APP_BROWSER_RE.test(userAgent);
}

/** Request có cần xử lý không: chỉ GET của bot xem trước link. Rẻ, không đụng mạng hay biến môi trường. */
export function wantsOg(request: Request): boolean {
  return request.method === 'GET' && isCrawler(request.headers.get('user-agent'));
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Giải mã các thực thể hay gặp (để lấy lại nội dung thẻ có sẵn rồi escape một lần duy nhất). */
export function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (m, d: string) => safeFromCodePoint(Number(d), m))
    .replace(/&#x([0-9a-f]+);/gi, (m, h: string) => safeFromCodePoint(parseInt(h, 16), m))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function safeFromCodePoint(code: number, fallback: string): string {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff
    ? String.fromCodePoint(code)
    : fallback;
}

/** Cắt theo ranh giới từ, thêm "…" khi bị cắt. Không cắt đôi cặp surrogate (emoji). */
export function truncate(text: string, max: number): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const cut = chars.slice(0, max - 1).join('');
  const space = cut.lastIndexOf(' ');
  const base = space >= max * 0.6 ? cut.slice(0, space) : cut;
  return `${base.replace(/[\s.,;:!?–-]+$/u, '')}…`;
}

/**
 * Markdown (kể cả SVLF: khối :::, công thức $…$) → một dòng chữ thường, tối đa `max` ký tự.
 * Không cần chính xác tuyệt đối: chỉ là đoạn mô tả trong thẻ xem trước.
 */
export function markdownToPlain(
  markdown: string | null | undefined,
  max = DESCRIPTION_MAX,
): string {
  if (!markdown) return '';
  let s = markdown.replace(/\r\n?/g, '\n');
  s = s.replace(/^(```|~~~)[^\n]*\n[\s\S]*?(?:\n\1[^\n]*(?=\n|$)|$)/gm, ' '); // khối code
  s = s.replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(/\$\$[\s\S]*?\$\$/g, ' '); // công thức khối
  s = s.replace(/^\s*:::.*$/gm, ' '); // chỉ thị SVLF (:::note, :::)
  // URL được chứa một cấp ngoặc (vd. wiki/Triết_học_(định_nghĩa)).
  s = s.replace(/!\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1'); // ảnh → alt
  s = s.replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1'); // link → chữ
  s = s.replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1'); // link tham chiếu
  s = s.replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, ' '); // định nghĩa link tham chiếu
  s = s.replace(/<((?:https?|mailto):[^>\s]+)>/gi, '$1'); // autolink → URL (trước khi bỏ thẻ HTML)
  s = s.replace(/<\/?[a-z][^>]*>/gi, ' '); // thẻ HTML
  s = s.replace(/`([^`]*)`/g, '$1');
  s = s.replace(/\$([^$\n]+)\$/g, '$1');
  s = s.replace(/^\s{0,3}#{1,6}\s+/gm, ''); // tiêu đề
  s = s.replace(/^\s{0,3}>\s?/gm, ''); // trích dẫn
  s = s.replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/gm, ''); // danh sách, checkbox
  s = s.replace(/^\s*(?:[-*_]\s*){3,}$/gm, ' '); // đường kẻ
  s = s.replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-*:?\s*$/gm, ' '); // dòng kẻ của bảng
  s = s.replace(/\|/g, ' ');
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '$1');
  s = s.replace(/\*(?=\S)([^*]*?\S)\*/g, '$1');
  // "_" giữa chữ (snake_case) không phải nhấn mạnh (CommonMark).
  s = s.replace(/(^|[^\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu, '$1$2');
  s = s.replace(/(^|[^\p{L}\p{N}_])_(?=\S)([^_]*?\S)_(?![\p{L}\p{N}_])/gu, '$1$2');
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1');
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!|~$>])/g, '$1'); // ký tự thoát
  s = decodeEntities(s);
  s = s.replace(/\s+/g, ' ').trim();
  return truncate(s, max);
}

// ---------------------------------------------------------------------------------------------
// Dữ liệu

export interface SiteInfo {
  siteName: string;
  tagline: string | null;
  ogImagePath: string | null;
}

export interface SpaceInfo {
  id: string;
  slug: string;
  title: string;
  descriptionMd: string | null;
  coverPath: string | null;
}

export interface ItemInfo {
  slug: string;
  title: string;
  summary: string | null;
  type: string;
}

export type Resolution =
  | { kind: 'generic' }
  | { kind: 'space'; space: SpaceInfo }
  | { kind: 'item'; space: SpaceInfo; item: ItemInfo };

export interface Meta {
  /** Nội dung <title> (chưa escape). */
  title: string;
  ogTitle: string;
  description: string;
  image: string;
  imageSize: { width: number; height: number } | null;
  url: string;
  type: 'website' | 'article';
  siteName: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function nonEmpty(value: unknown): string | null {
  const s = str(value)?.trim();
  return s ? s : null;
}

/** Kết quả site_settings (mảng một dòng). Sai dạng → null. */
export function parseSiteSettings(json: unknown): SiteInfo | null {
  const row: unknown = Array.isArray(json) ? json[0] : json;
  if (!isRecord(row)) return null;
  return {
    siteName: nonEmpty(row.site_name) ?? DEFAULT_SITE_NAME,
    tagline: nonEmpty(row.tagline),
    ogImagePath: nonEmpty(row.og_image_path),
  };
}

/**
 * Kết quả RPC space_access → không gian được phép có meta giàu, hoặc null (meta chung).
 * Chỉ khi: reason = ok, can_view, visibility = public, status = published. Không gian
 * password / members / restricted / private / nháp KHÔNG BAO GIỜ lộ tiêu đề, mô tả, bìa vào thẻ
 * xem trước dù màn khoá của chúng có hiện. `listed = false` (không liệt kê) vẫn giàu: ai có link
 * thì đã biết đường dẫn. Sai dạng → ném lỗi (handler trả nguyên response).
 */
export function parseSpaceAccess(json: unknown): SpaceInfo | null {
  if (!isRecord(json) || typeof json.reason !== 'string') {
    throw new Error('space_access: unexpected shape');
  }
  if (json.reason !== 'ok' || json.can_view !== true) return null;
  const space = json.space;
  if (!isRecord(space)) throw new Error('space_access: missing space');
  if (space.visibility !== 'public' || space.status !== 'published') return null;
  const id = str(space.id);
  const slug = str(space.slug);
  const title = nonEmpty(space.title);
  if (!id || !slug || !title) throw new Error('space_access: missing fields');
  return {
    id,
    slug,
    title,
    descriptionMd: str(space.description_md),
    coverPath: nonEmpty(space.cover_path),
  };
}

/** Kết quả GET items (mảng). Rỗng → null (mục không có / nháp / bị ẩn). Sai dạng → ném lỗi. */
export function parseItem(json: unknown): ItemInfo | null {
  if (!Array.isArray(json)) throw new Error('items: unexpected shape');
  const row: unknown = json[0];
  if (row === undefined) return null;
  if (!isRecord(row)) throw new Error('items: unexpected row');
  const title = nonEmpty(row.title);
  const slug = str(row.slug);
  if (!title || !slug) throw new Error('items: missing fields');
  return { slug, title, summary: nonEmpty(row.summary), type: str(row.type) ?? '' };
}

/**
 * `/s/:space[/:item]` → slug đã chuẩn hoá; đường dẫn khác hoặc slug không gian sai dạng → null.
 * Chỉ đoạn mục sai dạng (vd. /s/triet-hoc/Giao_Trinh) → vẫn giữ không gian, item = null (meta của
 * không gian, như mục không tồn tại).
 */
export function parseSpacePath(pathname: string): { space: string; item: string | null } | null {
  const parts = pathname.split('/').filter((p) => p !== '');
  if (parts[0] !== 's' || parts.length < 2 || parts.length > 3) return null;
  let space: string;
  let item: string | null = null;
  try {
    space = decodeURIComponent(parts[1] ?? '')
      .trim()
      .toLowerCase();
  } catch {
    return null;
  }
  if (!SPACE_SLUG_RE.test(space) || space.length < 3 || space.length > 60) return null;
  if (parts[2] !== undefined) {
    try {
      const candidate = decodeURIComponent(parts[2]).trim().toLowerCase();
      if (SPACE_SLUG_RE.test(candidate) && candidate.length <= 80) item = candidate;
    } catch {
      // Đoạn mục mã hoá hỏng: coi như không có mục.
    }
  }
  return { space, item };
}

/** Đường dẫn trong khu public của R2 (như cover_path) → URL qua Worker stvfiles. */
export function publicFileUrl(path: string, filesBase: string = DEFAULT_FILES_BASE): string {
  const clean = path.replace(/^\/+/, '');
  return `${filesBase.replace(/\/+$/, '')}/public/${clean.split('/').map(encodeURIComponent).join('/')}`;
}

/** og_image_path: URL https tuyệt đối giữ nguyên; bắt đầu bằng "/" = file của site; còn lại = khu public R2. */
export function siteImageUrl(path: string, origin: string, filesBase?: string): string | null {
  if (/^https:\/\//i.test(path)) {
    try {
      return new URL(path).href;
    } catch {
      return null;
    }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return null; // http:, javascript:, data:…
  if (path.startsWith('//')) return null;
  if (path.startsWith('/')) return `${origin}${encodeURI(path)}`;
  return publicFileUrl(path, filesBase);
}

export interface BuildMetaInput {
  resolution: Resolution;
  site: SiteInfo;
  /** Origin của request (bản chính hay Deploy Preview). */
  origin: string;
  /** pathname của request (dùng cho og:url khi meta chung). */
  pathname: string;
  /** Mô tả có sẵn trong index.html, dùng khi không có gì tốt hơn. */
  fallbackDescription?: string | null;
  filesBase?: string;
}

export function buildMeta(input: BuildMetaInput): Meta {
  const { resolution, site, origin, filesBase } = input;
  const siteDescription =
    site.tagline ?? (input.fallbackDescription?.trim() || null) ?? site.siteName;
  const siteImage = site.ogImagePath ? siteImageUrl(site.ogImagePath, origin, filesBase) : null;
  const defaultImage = `${origin}${DEFAULT_OG_IMAGE_PATH}`;
  const fallbackImage = siteImage ?? defaultImage;
  const fallbackSize = siteImage ? null : { ...DEFAULT_OG_IMAGE_SIZE };

  if (resolution.kind === 'generic') {
    return {
      title: site.siteName,
      ogTitle: site.siteName,
      description: truncate(siteDescription, DESCRIPTION_MAX),
      image: fallbackImage,
      imageSize: fallbackSize,
      url: `${origin}${encodeURI(safeDecode(input.pathname))}`,
      type: 'website',
      siteName: site.siteName,
    };
  }

  const { space } = resolution;
  const cover = space.coverPath ? publicFileUrl(space.coverPath, filesBase) : null;
  const spaceDescription = markdownToPlain(space.descriptionMd);
  const image = cover ?? fallbackImage;
  const imageSize = cover ? null : fallbackSize;
  const spaceUrl = `${origin}/s/${encodeURIComponent(space.slug)}`;

  if (resolution.kind === 'item') {
    const { item } = resolution;
    const ogTitle = `${item.title} · ${space.title}`;
    return {
      title: `${ogTitle} · ${site.siteName}`,
      ogTitle,
      description:
        markdownToPlain(item.summary) ||
        spaceDescription ||
        truncate(siteDescription, DESCRIPTION_MAX),
      image,
      imageSize,
      url: `${spaceUrl}/${encodeURIComponent(item.slug)}`,
      type: 'article',
      siteName: site.siteName,
    };
  }

  return {
    title: `${space.title} · ${site.siteName}`,
    ogTitle: space.title,
    description: spaceDescription || truncate(siteDescription, DESCRIPTION_MAX),
    image,
    imageSize,
    url: spaceUrl,
    type: 'website',
    siteName: site.siteName,
  };
}

function safeDecode(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return '/';
  }
}

/** Các thẻ <meta> (đã escape), mỗi thẻ một dòng. */
export function renderMetaTags(meta: Meta): string {
  const tags: [string, string, string][] = [
    ['name', 'description', meta.description],
    ['property', 'og:site_name', meta.siteName],
    ['property', 'og:locale', 'vi_VN'],
    ['property', 'og:type', meta.type],
    ['property', 'og:title', meta.ogTitle],
    ['property', 'og:description', meta.description],
    ['property', 'og:url', meta.url],
    ['property', 'og:image', meta.image],
  ];
  if (meta.imageSize) {
    tags.push(['property', 'og:image:width', String(meta.imageSize.width)]);
    tags.push(['property', 'og:image:height', String(meta.imageSize.height)]);
  }
  tags.push(
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', meta.ogTitle],
    ['name', 'twitter:description', meta.description],
    ['name', 'twitter:image', meta.image],
  );
  return tags
    .map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`)
    .join('\n    ');
}

/** Nội dung của <meta name="description"> có sẵn trong trang (đã giải mã), nếu có. */
export function readExistingDescription(html: string): string | null {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/\bname\s*=\s*["']description["']/i.test(tag)) {
      const content = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const value = content?.[1] ?? content?.[2];
      return value ? decodeEntities(value) : null;
    }
  }
  return null;
}

const OWNED_META_RE =
  /<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:description|og:[^"']*|twitter:[^"']*)["'][^>]*>\s*/gi;

/**
 * Chèn meta vào <head>: thay <title>, bỏ meta description / og:* / twitter:* cũ, thêm thẻ mới
 * trước </head>. Không có </head> → trả nguyên HTML.
 */
export function injectHead(html: string, meta: Meta): string {
  const headMatch = html.match(/(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i);
  if (!headMatch || headMatch.index === undefined) return html;
  const [whole, openTag = '<head>', inner = '', closeTag = '</head>'] = headMatch;
  const titleTag = `<title>${escapeHtml(meta.title)}</title>`;
  let head = inner;
  head = head.replace(OWNED_META_RE, '');
  let hadTitle = false;
  head = head.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, () => {
    hadTitle = true;
    return titleTag;
  });
  const indent = '    ';
  const block = `${hadTitle ? '' : `${indent}${titleTag}\n`}${indent}${renderMetaTags(meta)}\n  `;
  head = `${head.replace(/\s*$/, '\n')}${block}`;
  const start = headMatch.index;
  const end = start + whole.length;
  return `${html.slice(0, start)}${openTag}${head}${closeTag}${html.slice(end)}`;
}

// ---------------------------------------------------------------------------------------------
// Cache trong bộ nhớ của isolate (mỗi isolate Netlify một bản; không chia sẻ giữa vùng)

export class TtlCache<V> {
  private readonly map = new Map<string, { value: V; expires: number }>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(ttlMs: number, maxEntries: number, now: () => number) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.now = now;
  }

  get size(): number {
    return this.map.size;
  }

  get(key: string): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: V): void {
    this.map.delete(key);
    if (this.map.size >= this.maxEntries) {
      const now = this.now();
      for (const [k, v] of this.map) if (v.expires <= now) this.map.delete(k);
      while (this.map.size >= this.maxEntries) {
        const oldest = this.map.keys().next();
        if (oldest.done) break;
        this.map.delete(oldest.value);
      }
    }
    this.map.set(key, { value, expires: this.now() + this.ttlMs });
  }

  clear(): void {
    this.map.clear();
  }
}

// ---------------------------------------------------------------------------------------------
// Handler

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface EdgeContextLike {
  next(): Promise<Response>;
}

export interface OgHandlerOptions {
  supabaseUrl: string | null | undefined;
  publishableKey: string | null | undefined;
  fetch: FetchLike;
  filesBase?: string;
  timeoutMs?: number;
  now?: () => number;
  /** Báo lỗi (mặc định console.warn). Không bao giờ chứa khoá. */
  onError?: (error: unknown) => void;
}

export type OgHandler = ((
  request: Request,
  context: EdgeContextLike,
) => Promise<Response | undefined>) & {
  /** Chỉ cho test. */
  readonly cache: { resolutions: TtlCache<Resolution>; site: TtlCache<SiteInfo> };
};

const SITE_KEY = 'site';

export function createOgHandler(options: OgHandlerOptions): OgHandler {
  const now = options.now ?? (() => Date.now());
  const timeoutMs = options.timeoutMs ?? LOOKUP_TIMEOUT_MS;
  const resolutions = new TtlCache<Resolution>(CACHE_TTL_MS, CACHE_MAX_ENTRIES, now);
  const siteCache = new TtlCache<SiteInfo>(CACHE_TTL_MS, 1, now);
  const report = options.onError ?? ((error: unknown) => console.warn('[og]', String(error)));
  const base = options.supabaseUrl?.trim().replace(/\/+$/, '') ?? '';
  const key = options.publishableKey?.trim() ?? '';

  async function getJson(url: string, init: RequestInit): Promise<unknown> {
    const res = await options.fetch(url, init);
    if (!res.ok) throw new Error(`${new URL(url).pathname} → HTTP ${res.status}`);
    return (await res.json()) as unknown;
  }

  async function loadSite(signal: AbortSignal): Promise<SiteInfo> {
    const cached = siteCache.get(SITE_KEY);
    if (cached) return cached;
    try {
      const json = await getJson(
        `${base}/rest/v1/site_settings?select=site_name,tagline,og_image_path&limit=1`,
        { method: 'GET', headers: { apikey: key, accept: 'application/json' }, signal },
      );
      const site = parseSiteSettings(json);
      if (site) {
        siteCache.set(SITE_KEY, site);
        return site;
      }
    } catch (error) {
      report(error);
    }
    // Không cache giá trị mặc định: lần sau thử lại.
    return { siteName: DEFAULT_SITE_NAME, tagline: null, ogImagePath: null };
  }

  async function resolve(
    path: { space: string; item: string | null },
    signal: AbortSignal,
  ): Promise<Resolution> {
    const cacheKey = path.item ? `${path.space}/${path.item}` : path.space;
    const cached = resolutions.get(cacheKey);
    if (cached) return cached;

    const access = await getJson(`${base}/rest/v1/rpc/space_access`, {
      method: 'POST',
      headers: { apikey: key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ p_slug: path.space }),
      signal,
    });
    const space = parseSpaceAccess(access);
    let resolution: Resolution = space ? { kind: 'space', space } : { kind: 'generic' };

    if (space && path.item) {
      const query = new URLSearchParams({
        select: 'slug,title,summary,type',
        space_id: `eq.${space.id}`,
        slug: `eq.${path.item}`,
        status: 'eq.published',
        deleted_at: 'is.null',
        limit: '1',
      });
      const item = parseItem(
        await getJson(`${base}/rest/v1/items?${query.toString()}`, {
          method: 'GET',
          headers: { apikey: key, accept: 'application/json' },
          signal,
        }),
      );
      // Mục không có / nháp: vẫn dùng meta của không gian (công khai).
      if (item) resolution = { kind: 'item', space, item };
    }

    resolutions.set(cacheKey, resolution);
    return resolution;
  }

  const handler = async (
    request: Request,
    context: EdgeContextLike,
  ): Promise<Response | undefined> => {
    // Người dùng thật, bot tìm kiếm, HEAD/POST…: không đụng tới (Netlify tiếp tục như thường).
    if (!wantsOg(request)) return undefined;
    if (!base || !key) return undefined;

    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      return undefined;
    }

    // Lấy trang (index.html qua luật SPA) song song với tra cứu để bot không phải chờ thêm.
    const pending = context.next().then(
      (res) => ({ res }),
      (error: unknown) => ({ error }),
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let resolution: Resolution | null = null;
    let site: SiteInfo | null = null;
    try {
      const path = parseSpacePath(url.pathname);
      const [resolved, loadedSite] = await Promise.all([
        path ? resolve(path, controller.signal) : Promise.resolve<Resolution>({ kind: 'generic' }),
        loadSite(controller.signal),
      ]);
      resolution = resolved;
      site = loadedSite;
    } catch (error) {
      report(error);
    } finally {
      clearTimeout(timer);
    }

    const next = await pending;
    if ('error' in next) {
      report(next.error);
      return undefined;
    }
    const response = next.res;
    // Tra cứu lỗi / quá giờ: trả nguyên trang, không thêm gì.
    if (!resolution || !site) return response;

    try {
      const type = response.headers.get('content-type') ?? '';
      if (response.status !== 200 || !/text\/html/i.test(type)) return response;
      const html = await response.clone().text();
      const meta = buildMeta({
        resolution,
        site,
        origin: url.origin,
        pathname: url.pathname,
        fallbackDescription: readExistingDescription(html),
        filesBase: options.filesBase,
      });
      const out = injectHead(html, meta);
      if (out === html) return response;
      const headers = new Headers(response.headers);
      // Thân đã đổi: độ dài / mã hoá / ETag cũ không còn đúng. Cache-Control giữ nguyên.
      headers.delete('content-length');
      headers.delete('content-encoding');
      headers.delete('etag');
      headers.set('content-type', 'text/html; charset=utf-8');
      return new Response(out, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch (error) {
      report(error);
      return response;
    }
  };

  return Object.assign(handler, { cache: { resolutions, site: siteCache } });
}
