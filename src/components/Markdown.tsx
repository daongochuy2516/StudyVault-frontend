import { ImageOff, Link as LinkIcon } from 'lucide-react';
import { createContext, use, useContext, useId, useMemo, type ReactNode } from 'react';
import ReactMarkdown, {
  type Components,
  type ExtraProps,
  type Options as MarkdownOptions,
  type UrlTransform,
} from 'react-markdown';
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { t } from '../i18n/t';
import {
  assetName,
  isAssetUrl,
  safeResolvedUrl,
  useMarkdownAssets,
  type AssetResolver,
} from './markdown/assets';
import { Callout, isCalloutType } from './markdown/Callout';
import { CodeBlock } from './markdown/CodeBlock';
import { CopyButton } from './markdown/CopyButton';
import { mayContainMath } from './markdown/detectMath';
import { remarkDisplayMath } from './markdown/displayMath';
import { MermaidBlock } from './markdown/MermaidBlock';
import { HEADING_ID_PREFIX } from '../lib/slug';
import { isAllowedImageUrl } from './markdown/imageOrigin';
import { lazyChunk } from './markdown/lazyChunk';
import { QuizEmbedSlot } from './markdown/QuizEmbedSlot';
import {
  createEmbedNonce,
  preprocessQuizEmbeds,
  QUIZ_EMBED_ATTRIBUTES,
  QUIZ_EMBED_TAG,
  rehypeQuizEmbeds,
} from './markdown/quizEmbeds';
import { rehypeClobberedLinks, rehypeEnhance, textOf } from './markdown/rehype';
import { ScrollArea } from './ui';

/*
  Nơi DUY NHẤT render Markdown của người dùng (P1-32, P4-03, 09-ui-ux §4). Nội dung đến từ admin
  hoặc từ Claude qua prompt mẫu nên coi là không tin cậy.

  Hai chế độ:
  - compact (quiz, mô tả thẻ): như Phase 2, HTML thô bị bỏ hẳn, không thêm gì. Riêng quiz (batch E,
    D-52): `diagrams` bật Mermaid; có nguồn URL asset (MarkdownAssetsProvider hoặc prop resolveAsset)
    thì ảnh `asset:` chưa có URL hiện khung giữ chỗ như bản đầy đủ (không có nguồn thì bỏ ảnh).
  - đầy đủ (bài học, mô tả không gian): thêm HTML thô trong danh sách cho phép (details, summary,
    kbd, sub, sup, mark, br), callout GFM, nút copy code, Mermaid (lười), khung giữ chỗ cho asset
    chưa có URL, ngắt trang in `<!-- pagebreak -->`. Id + neo heading chỉ khi `headingIds`
    (trình đọc bài học); id có tiền tố `h-` (lib/slug.ts). Cũng chỉ khi `headingIds`: khối
    `:::quiz` (SVLF v2) thành câu hỏi nhúng <sv-quiz> → QuizEmbed (./markdown/quizEmbeds).

  Pipeline: remark-gfm, remark-math → remark-rehype (clobberPrefix '') → [đầy đủ, nguồn có thẻ
  HTML: rehypeAllowlistRaw → rehype-raw, chunk riêng] → rehype-sanitize (tiền tố chống clobbering
  cho id, xem idPrefix) → [đầy đủ: rehypeEnhance] → rehypeClobberedLinks (neo `#x` → `#<tiền tố>x`)
  → rehype-katex (chunk riêng, chỉ khi có công thức).

  Tiền tố id: trình đọc bài học (headingIds) dùng `user-content-` (một tài liệu mỗi trang; dạng
  trang A4 tự đổi theo tờ bằng namespaceId). Mọi chỗ khác dùng `user-content-<useId>-`: một trang
  quiz / không gian có nhiều khối Markdown, id chú thích `fn-1` trùng nhau thì neo nhảy sai khối.
  Shiki và Mermaid chạy ở tầng component, mỗi thứ một chunk riêng. URL lọc hai lớp (schema
  sanitize + urlTransform). Không bao giờ dangerouslySetInnerHTML với dữ liệu chưa lọc (SVG
  Mermaid đi qua DOMPurify trước).
*/

// Schema gốc của GitHub, nới:
// - giao thức `asset:` sống sót qua sanitize (sanitize chạy TRƯỚC urlTransform);
// - class math-inline / math-display mà remark-math gắn lên <code>, để rehype-katex chạy sau
//   sanitize còn nhận ra công thức;
// - <mark>, <details open> (07 §2.3) và data-pagebreak trên <hr> (chỉ rehypeAllowlistRaw tạo ra
//   được: HTML thô <hr> không nằm trong danh sách cho phép).
// - <sv-quiz> với đúng bốn thuộc tính data-*, mỗi cái một regex (chỉ rehypeQuizEmbeds tạo ra được,
//   HTML thô <sv-quiz> bị rehypeAllowlistRaw bỏ).
const DOC_ID_PREFIX = 'user-content-';

const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  clobberPrefix: DOC_ID_PREFIX,
  tagNames: [...(defaultSchema.tagNames ?? []), 'mark', QUIZ_EMBED_TAG],
  attributes: {
    ...defaultSchema.attributes,
    code: [['className', /^language-./, 'math-inline', 'math-display']],
    details: ['open'],
    hr: ['dataPagebreak'],
    [QUIZ_EMBED_TAG]: QUIZ_EMBED_ATTRIBUTES,
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto', 'asset'],
    src: ['http', 'https', 'asset'],
  },
};

const ABSOLUTE_OK = /^(?:https?:\/\/|mailto:|asset:)/i;

// Lớp lọc thứ hai, chặt hơn sanitize: chỉ cho http(s), mailto, asset: và đường dẫn tương đối
// bắt đầu bằng '#' hoặc một '/'. '//host' và '/\host' bị trình duyệt hiểu là host khác nên chặn.
const urlTransform: UrlTransform = (url) => {
  const value = url.trim();
  if (hasControlChar(value)) return null;
  if (value.startsWith('#')) return value;
  if (value.startsWith('/')) {
    return value.startsWith('//') || value.includes('\\') ? null : value;
  }
  return ABSOLUTE_OK.test(value) ? value : null;
};

// Tab/xuống dòng giữa URL bị trình duyệt bỏ đi lặng lẽ ("java\tscript:" thành "javascript:").
function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

// Kiểu chữ dùng chung, viết bằng selector con trên wrapper vì không được sửa index.css.
// Selector [&_x] có độ ưu tiên (0,1,1) nên thắng khoảng cách chung [&>*+*] (0,1,0).
// Đích neo chú thích (`[id^=user-content-]`: li chú thích, ref ↩) chừa chỗ cho header dính như
// heading; trong bài học dưới 1024px thêm thanh công cụ đọc (cùng số với .sv-lesson ở index.css).
const BASE =
  'min-w-0 break-words text-text leading-relaxed [&_strong]:font-semibold [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-accent-hover [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li+li]:mt-1 [&_li>ul]:mt-1 [&_li>ol]:mt-1 [&_li>p+p]:mt-2 [&_.contains-task-list]:list-none [&_.contains-task-list]:pl-1 [&_input]:mr-2 [&_input]:align-middle [&_input]:accent-accent [&_input]:cursor-default [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted [&_hr]:border-border [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em] [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-border [&_pre]:bg-surface-2 [&_pre]:p-3 [&_pre]:text-sm [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[1em] [&_table]:min-w-full [&_table]:border-collapse [&_table]:text-sm [&_th]:border [&_th]:border-border [&_th]:bg-surface-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_.footnotes]:mt-8 [&_.footnotes]:border-t [&_.footnotes]:border-border [&_.footnotes]:pt-4 [&_.footnotes]:text-sm [&_.footnotes]:text-muted [&_[id^=user-content-]]:scroll-mt-20 max-lg:[.sv-lesson_&_[id^=user-content-]]:scroll-mt-[calc(7.5rem+env(safe-area-inset-top))]';

const FULL =
  '[&>*+*]:mt-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-8 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-6 [&_h4]:font-semibold [&_h4]:mt-6 [&>:first-child]:mt-0 [&_kbd]:rounded [&_kbd]:border [&_kbd]:border-border [&_kbd]:bg-surface [&_kbd]:px-1.5 [&_kbd]:font-mono [&_kbd]:text-[0.85em] [&_mark]:rounded-sm [&_mark]:bg-warning/25 [&_mark]:text-text [&_details]:rounded-lg [&_details]:border [&_details]:border-border [&_details]:bg-surface [&_details]:px-4 [&_details]:py-2 [&_details>*+*]:mt-3 [&_summary]:-mx-4 [&_summary]:-my-2 [&_summary]:flex [&_summary]:min-h-11 [&_summary]:cursor-pointer [&_summary]:items-center [&_summary]:px-4 [&_summary]:font-medium sm:[&_summary]:min-h-10 [&_details[open]>summary]:mb-2 [&_details[open]>summary]:border-b [&_details[open]>summary]:border-border';

// Dùng cho chỗ hẹp (phương án quiz, mô tả thẻ): khoảng cách và tiêu đề nhỏ lại.
const COMPACT =
  '[&>*+*]:mt-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:font-semibold [&_h4]:font-semibold';

interface RenderOptions {
  full: boolean;
  /** Vẽ khối ```mermaid cả ở bản gọn (quiz). Bản đầy đủ luôn vẽ. */
  diagrams?: boolean;
  /** Prop resolveAsset (cũ) thắng MarkdownAssetsProvider nếu cả hai cùng có. */
  resolveAsset?: AssetResolver;
}

// Truyền tuỳ chọn qua context để bộ components là hằng ở cấp module: nếu tạo components trong
// lúc render, React coi mỗi lần là kiểu component mới và gắn lại mọi ảnh (nháy, tải lại).
const RenderContext = createContext<RenderOptions>({ full: false });

type ResolvedUrl =
  | { kind: 'url'; url: string }
  // provided: trang có nguồn URL asset (provider / prop), tức ảnh này thật sự thiếu hoặc đang tải.
  | { kind: 'asset-missing'; name: string; pending: boolean; provided: boolean }
  | { kind: 'none' };

function useResolveUrl(): (url: string | undefined) => ResolvedUrl {
  const { resolveAsset } = useContext(RenderContext);
  const assets = useMarkdownAssets();
  const resolve = resolveAsset ?? assets.resolve;
  return (url) => {
    if (!url) return { kind: 'none' };
    if (isAssetUrl(url)) {
      const name = assetName(url);
      const resolved = safeResolvedUrl(resolve?.(name));
      if (resolved) return { kind: 'url', url: resolved };
      return {
        kind: 'asset-missing',
        name,
        pending: assets.pending === true,
        provided: resolve !== undefined,
      };
    }
    return { kind: 'url', url };
  };
}

const MarkdownLink: NonNullable<Components['a']> = ({ node, href, title, children, ...rest }) => {
  void node;
  const resolved = useResolveUrl()(href);
  // Link bị lọc (javascript:, data:…) hoặc asset chưa có: giữ chữ, bỏ khả năng bấm.
  if (resolved.kind !== 'url') return <span>{children}</span>;
  const url = resolved.url;
  const external = /^https?:\/\//i.test(url);
  return (
    <a
      {...rest}
      href={url}
      data-tooltip={title || undefined}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}
    >
      {children}
      {external && <span className="sr-only"> {t('content.opensInNewTab')}</span>}
    </a>
  );
};

const MarkdownImage: NonNullable<Components['img']> = ({ node, src, alt, title }) => {
  void node;
  const { full } = useContext(RenderContext);
  const resolved = useResolveUrl()(typeof src === 'string' ? src : undefined);
  // Bản gọn (quiz) chỉ hiện khung khi trang có nguồn URL asset: không có thì bỏ ảnh như trước.
  if (resolved.kind === 'asset-missing' && (full || resolved.provided)) {
    const label = resolved.pending
      ? t('reader.asset.loading', { name: resolved.name })
      : t('reader.asset.missing', { name: resolved.name });
    return (
      <span
        role="img"
        aria-label={label}
        data-asset-missing=""
        className={
          full
            ? 'inline-flex min-h-24 max-w-full items-center gap-2 rounded-lg border border-dashed border-border bg-surface-2 px-4 py-3 align-middle text-sm text-muted'
            : 'inline-flex min-h-16 max-w-full items-center gap-2 rounded-lg border border-dashed border-border bg-surface-2 px-3 py-2 align-middle text-sm text-muted'
        }
      >
        <ImageOff className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-all" aria-hidden="true">
          {alt || resolved.name}
        </span>
      </span>
    );
  }
  if (resolved.kind !== 'url') return null;
  // Chỉ xét ảnh tác giả viết thẳng URL (asset: luôn đổi sang URL ký của Worker file).
  const authored = typeof src === 'string' && /^(https?:)?\/\//i.test(src.trim());
  if (authored && !isAllowedImageUrl(resolved.url)) {
    // Ảnh ở máy chủ ngoài: CSP chặn tải ảnh, nên đưa liên kết để mở ở tab mới.
    return (
      <a
        href={resolved.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        referrerPolicy="no-referrer"
        data-external-image=""
        data-tooltip={title || undefined}
        className="inline-flex max-w-full items-center gap-1.5 align-middle"
      >
        <ImageOff className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-all">
          {alt ? t('content.externalImage', { alt }) : t('content.externalImageNoAlt')}
        </span>
        <span className="sr-only"> {t('content.opensInNewTab')}</span>
      </a>
    );
  }
  return (
    <img
      src={resolved.url}
      alt={alt ?? ''}
      data-tooltip={title || undefined}
      loading="lazy"
      decoding="async"
      // Ảnh ngoài: không lộ địa chỉ trang đang học cho máy chủ ảnh.
      referrerPolicy="no-referrer"
      className="inline-block h-auto max-w-full rounded-lg"
    />
  );
};

// Bảng rộng cuộn ngang trong khung riêng thay vì đẩy cả trang tràn ra trên điện thoại.
const MarkdownTable: NonNullable<Components['table']> = ({ node, ...rest }) => {
  void node;
  return (
    <ScrollArea axis="x" rootClassName="max-w-full" className="overflow-x-auto">
      <table {...rest} />
    </ScrollArea>
  );
};

type HastElement = NonNullable<ExtraProps['node']>;

function fenceLanguage(code: HastElement): string | undefined {
  const classes = code.properties.className;
  if (!Array.isArray(classes)) return undefined;
  for (const value of classes) {
    if (typeof value === 'string' && value.startsWith('language-')) {
      const lang = value.slice('language-'.length);
      // language-math còn sót lại khi KaTeX không tải được: để nguyên chữ, không tô.
      return lang === 'math' ? undefined : lang;
    }
  }
  return undefined;
}

function withCopy(block: ReactNode, text: string): ReactNode {
  return (
    <div className="group/code relative" data-code-block="">
      {block}
      <CopyButton
        text={text}
        className="absolute top-1.5 right-1.5 bg-surface/90 sm:opacity-0 sm:group-hover/code:opacity-100 sm:focus-visible:opacity-100"
      />
    </div>
  );
}

// Khối code có ngôn ngữ thì giao cho CodeBlock (Shiki lười); ```mermaid thì vẽ sơ đồ (chế độ đầy
// đủ, hoặc bản gọn có `diagrams`). Inline code không đi qua đây (chỉ <pre> mới bị thay).
const MarkdownPre: NonNullable<Components['pre']> = ({ node, ...rest }) => {
  const { full, diagrams } = useContext(RenderContext);
  const plain = <pre {...rest} />;
  const code = node?.children.find(
    (child): child is HastElement => child.type === 'element' && child.tagName === 'code',
  );
  const language = code ? fenceLanguage(code) : undefined;
  const source = code ? textOf(code) : '';
  const trimmed = source.endsWith('\n') ? source.slice(0, -1) : source;

  if ((full || diagrams) && language?.toLowerCase() === 'mermaid') {
    return <MermaidBlock code={trimmed} fallback={plain} />;
  }
  const block =
    code && language ? (
      <CodeBlock
        language={language}
        code={source}
        codeClassName={
          Array.isArray(code.properties.className) ? code.properties.className.join(' ') : undefined
        }
        fallback={plain}
      />
    ) : (
      plain
    );
  return full && code ? withCopy(block, trimmed) : block;
};

const MarkdownBlockquote: NonNullable<Components['blockquote']> = ({ node, children, ...rest }) => {
  const type = node?.properties.dataCallout;
  if (isCalloutType(type)) return <Callout type={type}>{children}</Callout>;
  return <blockquote {...rest}>{children}</blockquote>;
};

const MarkdownHr: NonNullable<Components['hr']> = ({ node, ...rest }) => {
  if (node?.properties.dataPagebreak !== undefined) {
    // Ngắt trang khi in (P4-09); trên màn hình chỉ là khoảng trống.
    return <div data-pagebreak="" aria-hidden="true" className="h-0 break-after-page" />;
  }
  return <hr {...rest} />;
};

function makeHeading(Tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6') {
  const Heading: NonNullable<Components[typeof Tag]> = ({ node, id, children, ...rest }) => {
    // Chỉ id do rehypeEnhance gắn mới có neo (id "user-content-…" của nhãn chú thích thì không).
    if (!id || !node || !id.startsWith(HEADING_ID_PREFIX)) {
      return (
        <Tag id={id} {...rest}>
          {children}
        </Tag>
      );
    }
    const title = textOf(node);
    return (
      <Tag id={id} {...rest} className="group/heading scroll-mt-20">
        {children}
        {/* Neo chỉ hiện khi rê chuột / focus; dưới 640px ẩn (không có hover, vùng chạm nhỏ). */}
        <a
          href={`#${id}`}
          aria-label={t('reader.heading.anchor', { title })}
          data-heading-anchor=""
          className="ml-2 hidden size-7 items-center justify-center rounded align-middle text-muted no-underline opacity-0 group-hover/heading:opacity-100 hover:text-accent focus-visible:opacity-100 sm:inline-flex"
        >
          <LinkIcon className="size-4" aria-hidden="true" />
        </a>
      </Tag>
    );
  };
  return Heading;
}

// `sv-quiz` không phải thẻ JSX có sẵn nên Components không có khoá này: ép kiểu một lần ở đây.
const components = {
  [QUIZ_EMBED_TAG]: QuizEmbedSlot,
  a: MarkdownLink,
  img: MarkdownImage,
  table: MarkdownTable,
  pre: MarkdownPre,
  blockquote: MarkdownBlockquote,
  hr: MarkdownHr,
  h1: makeHeading('h1'),
  h2: makeHeading('h2'),
  h3: makeHeading('h3'),
  h4: makeHeading('h4'),
  h5: makeHeading('h5'),
  h6: makeHeading('h6'),
} as Components;

// KaTeX, rehype-raw, svlf: mỗi thứ một chunk, chỉ tải khi nguồn cần (xem ./markdown/lazyChunk).
// Tải hỏng: công thức hiện dạng chữ code / HTML thô bị bỏ như bản gọn / không gắn id heading.
const loadMath = lazyChunk(() => import('./markdown/math'));
const loadRaw = lazyChunk(() => import('./markdown/raw'));
// Slug heading lấy từ svlf (cùng nguồn với mục lục `toc`); chỉ trình đọc bài học cần.
const loadSvlf = lazyChunk(() => import('../formats/svlf'));

// Có thể có HTML thô / chú thích HTML (`<details>`, `<!-- pagebreak -->`…). Autolink `<https://…>`
// cũng khớp: tải thừa, vô hại.
const MAY_HAVE_HTML = /<[A-Za-z!/]/;

/** Tải trước các chunk phụ (test, hoặc trang biết chắc sẽ cần) để lần render đầu không suspend. */
export async function preloadMarkdownChunks(): Promise<void> {
  await Promise.all([loadRaw(), loadMath(), loadSvlf()]);
}

type Plugins = NonNullable<MarkdownOptions['rehypePlugins']>;

const ENHANCE: Plugins = [[rehypeEnhance, {}]];

/**
 * Tiền tố id của một khối: luôn bắt đầu `user-content-` (namespaceId của dạng trang A4 và CSS
 * dựa vào đó). Id React (`«r1»`, `_r_1_`…) đổi ký tự lạ thành '-' để neo `#…` không phải mã hoá.
 */
export function markdownIdPrefix(instanceId: string | null): string {
  if (instanceId === null) return DOC_ID_PREFIX;
  const safe = instanceId.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${DOC_ID_PREFIX}${safe || 'md'}-`;
}

export interface MarkdownProps {
  children: string;
  className?: string;
  /**
   * Đổi `asset:<tên>` sang URL thật (signed URL). Trả undefined khi chưa có. Cách mới: bọc
   * <MarkdownAssetsProvider> (lấy URL theo lô); prop này vẫn dùng được và thắng provider.
   */
  resolveAsset?: AssetResolver;
  /** Bản gọn cho quiz / mô tả thẻ: không HTML thô, callout, neo, copy, Mermaid. */
  compact?: boolean;
  /**
   * Vẽ khối ```mermaid ngay cả khi compact (đề / phương án / lời giải quiz, batch E). Bản đầy đủ
   * luôn vẽ, prop này không đổi gì.
   */
  diagrams?: boolean;
  /**
   * Gắn id `h-<slug>` + neo cho heading (chỉ trình đọc bài học, cần cho mục lục `toc`). Mô tả
   * không gian, ghi chú link không bật. Bỏ qua khi compact.
   */
  headingIds?: boolean;
}

export function Markdown({
  children,
  className,
  resolveAsset,
  compact = false,
  diagrams = false,
  headingIds = false,
}: MarkdownProps) {
  const classes = [BASE, compact ? COMPACT : FULL, className].filter(Boolean).join(' ');
  const instanceId = useId();
  // Câu hỏi :::quiz chỉ trong bài học (trình đọc, xem trước). Nonce theo phiên bản component: chỉ
  // khối do preprocess sinh ra mới thành <sv-quiz>, HTML thô người soạn gõ thì không. Chỉ tạo nonce
  // khi có nhúng (Markdown gọn của phương án / ngân hàng câu render hàng nghìn lần); nonce đổi thì
  // source và plugin cùng đổi theo nên vẫn khớp nhau.
  const embeds = headingIds && !compact;
  const nonce = useMemo(() => (embeds ? createEmbedNonce() : ''), [embeds]);
  const source = useMemo(
    () => (embeds ? preprocessQuizEmbeds(children, nonce) : children),
    [embeds, children, nonce],
  );
  const hasEmbeds = source !== children;
  const idPrefix = markdownIdPrefix(headingIds && !compact ? null : instanceId);
  // Sanitize thêm idPrefix vào id / aria-describedby; sau sanitize + enhance, linkPlugins đổi neo
  // `#fn-1` → `#<idPrefix>fn-1` cho khớp.
  const [sanitizePlugins, linkPlugins] = useMemo((): [Plugins, Plugins] => {
    const schema =
      idPrefix === DOC_ID_PREFIX ? sanitizeSchema : { ...sanitizeSchema, clobberPrefix: idPrefix };
    return [[[rehypeSanitize, schema]], [[rehypeClobberedLinks, { prefix: idPrefix }]]];
  }, [idPrefix]);
  // Có công thức / HTML thô mà chunk chưa tải: suspend (MarkdownView hiện chữ thô trong lúc chờ).
  const math = mayContainMath(source) ? use(loadMath()) : null;
  const mathPlugins = math?.mathRehypePlugins ?? [];
  const raw = !compact && MAY_HAVE_HTML.test(source) ? use(loadRaw()) : null;
  const svlf = headingIds && !compact ? use(loadSvlf()) : null;
  // Theo văn bản đã xử lý (số dòng có thể đổi khi thay khối :::quiz); chuỗi slug vẫn như mục lục.
  const headings = useMemo(() => svlf?.listHeadings(source), [svlf, source]);
  const embedPlugins: Plugins = useMemo(
    () => (hasEmbeds ? [[rehypeQuizEmbeds, { nonce }]] : []),
    [hasEmbeds, nonce],
  );
  const rehypePlugins: Plugins = compact
    ? [...sanitizePlugins, ...linkPlugins, ...mathPlugins]
    : [
        ...embedPlugins,
        ...(raw?.rawRehypePlugins ?? []),
        ...sanitizePlugins,
        ...(headings ? ([[rehypeEnhance, { headings }]] satisfies Plugins) : ENHANCE),
        ...linkPlugins,
        ...mathPlugins,
      ];

  return (
    <div className={classes}>
      <RenderContext value={{ full: !compact, diagrams, resolveAsset }}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath, remarkDisplayMath]}
          remarkRehypeOptions={{
            allowDangerousHtml: raw !== null,
            // Tiền tố chống clobbering do sanitize thêm (một lần); remark-rehype mà cũng thêm thì
            // id thành `user-content-user-content-fn-1` còn neo vẫn `#user-content-fn-1`.
            clobberPrefix: '',
            footnoteLabel: t('content.footnotes'),
            footnoteBackLabel: t('content.footnoteBack'),
          }}
          rehypePlugins={rehypePlugins}
          urlTransform={urlTransform}
          components={components}
        >
          {source}
        </ReactMarkdown>
      </RenderContext>
    </div>
  );
}
