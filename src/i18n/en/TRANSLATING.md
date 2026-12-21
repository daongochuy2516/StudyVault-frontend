# Translating StudyVault to English (W15)

Source of truth: `src/i18n/vi/<part>.ts`. Each translator writes **only** `src/i18n/en/<part>.ts` for their parts. Do not edit `en/parts.ts`, `en/index.ts`, `vi/*`, or any other shared file.

## File template

```ts
import type { quiz as vi } from '../vi/quiz';
import type { EnPart, SameAsVi } from './types';

export const quiz = {
  'quiz.start': 'Start',
  // …every key of vi/quiz.ts, same order
} satisfies EnPart<typeof vi>;

// Optional: keys whose English text is intentionally identical to the Vietnamese one.
export const identical: SameAsVi<typeof vi> = ['quiz.svqf'];
```

- The export name and file name must equal the vi part name.
- `satisfies EnPart<typeof vi>` makes tsc fail on a missing **or** extra key in that file.
- Check your file: `npx tsc -b` and `npx vitest run src/i18n/parity.test.ts` (parity picks up any `en/*.ts` file on disk, registered or not).

Parity rules (enforced by `parity.test.ts`): no empty strings; the same `{param}` names as vi; plural forms written exactly as `{name|one|other}`; a string identical to vi only if it is in `identical`, a brand name (StudyVault, Claude, Markdown, KaTeX, Supabase…), or code-like (no lowercase letters: `SVQF`, `PDF`, `{count}`).

## Plurals

Vietnamese has no plural forms, so about 200 vi strings use a bare count (`'{count} câu hỏi'`). In English write the plural inline: `{name|one form|other form}`. `t()` picks the form with `Intl.PluralRules` for the count and replaces `#` inside the form with the value.

```ts
'quiz.count': '{count|# question|# questions}',          // vi: '{count} câu'
'trash.purged': 'Deleted {n|# item|# items} permanently', // vi: 'Đã xoá vĩnh viễn {n} mục'
```

- Use it whenever a noun follows or depends on a count. Never write `question(s)` or leave `1 questions`.
- Exactly two forms, separated by `|`, no nested `{ }` inside. The value may already be formatted (`1,149`): only "is it 1" matters.
- If the count is not next to a noun (`'Questions: {count}'`, `'{done}/{total}'`), keep the bare `{count}`.

## Coverage

Every vi part has an en part (complete since the W15 finish step). A part added to `vi/parts.ts` later also needs `en/<part>.ts` plus one line in `en/parts.ts`; otherwise `tsc -b` fails at `export const en` in `en/index.ts` and `parity.test.ts` fails.

## Glossary

| Vietnamese | English |
| --- | --- |
| không gian | space |
| mục | item |
| bài học | lesson |
| đề, quiz, bài trắc nghiệm | quiz |
| câu hỏi | question |
| phần (của đề) | section |
| ngân hàng câu hỏi | question bank |
| đáp án | answer / correct answer |
| giải thích | explanation |
| luyện tập / thi thử | practice / exam mode |
| ôn tập, ôn lại | review |
| câu sai | wrong answers |
| tiến độ | progress |
| thùng rác | trash |
| khôi phục | restore |
| xoá vĩnh viễn | delete permanently |
| quản trị, admin | admin |
| biên tập viên | editor |
| đồng biên tập | co-editor |
| thành viên | member |
| khách | guest |
| tài khoản | account |
| mã mời | invite code |
| lời mời | invitation |
| đăng nhập / đăng xuất / đăng ký | sign in / sign out / sign up |
| nhập (nội dung) | import |
| xuất | export |
| mẫu prompt | prompt template |
| bản nháp | draft |
| xuất bản / ẩn | publish / unpublish |
| công khai / mật khẩu / thành viên / riêng tư (quyền truy cập) | public / password / members / private |
| được mời (quyền "restricted": chỉ người được mời) | invited only |
| tệp, tài liệu | file, material |
| tài sản (ảnh trong không gian) | asset |
| đánh dấu, ghi chú | highlight, note |
| dấu trang | bookmark |
| nhật ký (audit) | audit log |
| cài đặt | settings |
| hướng dẫn | help |

## Tone and style

- Concise, friendly, plain English. Address the user as "you".
- Sentence case everywhere ("Delete space", not "Delete Space").
- No trailing period on buttons, menu items, tabs, labels and titles. Full sentences in messages and hints end with a period.
- Toasts after an action: past tense, short ("Space deleted").
- Prefer short words: English strings are often longer than Vietnamese and must fit at 375px.

## Keep unchanged

- `{params}` exactly as in vi (name and braces). Reorder freely inside the sentence.
- Markdown (`**bold**`, `` `code` ``, links, lists, line breaks `\n`), typographic quotes “ ”, the ellipsis `…`.
- Keyboard shortcuts and keys (`Ctrl+K`, `Esc`, `Enter`, `↑ ↓`).
- Code identifiers, formats and file names: SVQF, SVLF, JSON, `:::quiz`, `.env.local`, URLs, route paths.
- Brand and product names: StudyVault, Claude, ChatGPT, Gemini, Supabase, Netlify, Cloudflare.
- Do not translate AI prompt templates (`src/ai/**`): they are content, not UI, and are not in the dictionary.

## Finish step (done)

`en/parts.ts` registers every part and `en/index.ts` types `en` as `Record<TranslationKey, string>`. Check a change with `npx tsc -b` and `npm test -- src/i18n`.
