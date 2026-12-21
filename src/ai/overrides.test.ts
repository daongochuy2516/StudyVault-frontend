import { describe, expect, it } from 'vitest';
import {
  OVERRIDE_MAX_CHARS,
  PLACEHOLDERS,
  REQUIRED_PLACEHOLDER,
  applyOverrides,
  checkOverride,
  diffLines,
  isOutdated,
  overridesById,
  placeholdersIn,
  placeholdersOf,
  usesOverride,
  withOverride,
  type PromptOverride,
} from './overrides';
import { ALL_TEMPLATES, QUIZ_TEMPLATES, getTemplate } from './templates';

const extract = getTemplate('quiz-extract')!;
const lesson = getTemplate('lesson-convert')!;

const ov = (templateId: string, body: string, basedOnVersion = 1): PromptOverride => ({
  templateId,
  body,
  basedOnVersion,
});

describe('PLACEHOLDERS', () => {
  it('mỗi mẫu: đúng các chỗ trống của thân mẫu trong code, có chỗ trống đặc tả', () => {
    for (const t of ALL_TEMPLATES) {
      expect([...PLACEHOLDERS[t.id]].sort()).toEqual(placeholdersIn(t.body).sort());
      expect(PLACEHOLDERS[t.id]).toContain(REQUIRED_PLACEHOLDER[t.output]);
      expect(placeholdersOf(t)).toEqual(PLACEHOLDERS[t.id]);
    }
    expect(PLACEHOLDERS['quiz-solve']).toEqual(['SPEC_SVQF']);
  });

  it('placeholdersIn: không trùng, theo thứ tự, bỏ qua dạng sai', () => {
    expect(placeholdersIn('{{b}} {{a}} {{b}} {{ c }} {c} {{d-e}}')).toEqual(['b', 'a']);
  });
});

describe('checkOverride', () => {
  it('hợp lệ khi chỉ dùng chỗ trống đã biết và có đặc tả', () => {
    expect(checkOverride(extract, 'Chép hết.\n{{sectionRuleText}}\n{{SPEC_SVQF}}').ok).toBe(true);
    expect(checkOverride(lesson, 'Viết bài.\n{{SPEC_SVLF}}').ok).toBe(true);
  });

  it('chỗ trống lạ, thiếu đặc tả, rỗng, quá dài đều bị chặn', () => {
    const c1 = checkOverride(extract, '{{SPEC_SVQF}} {{count}} {{abc}}');
    expect(c1.unknown).toEqual(['count', 'abc']);
    expect(c1.ok).toBe(false);
    const c2 = checkOverride(extract, 'Không có đặc tả {{sectionRuleText}}');
    expect(c2.missingRequired).toBe('SPEC_SVQF');
    expect(c2.ok).toBe(false);
    // Mẫu bài học cần SPEC_SVLF, không nhận SPEC_SVQF.
    const c3 = checkOverride(lesson, '{{SPEC_SVQF}}');
    expect(c3.missingRequired).toBe('SPEC_SVLF');
    expect(c3.unknown).toEqual(['SPEC_SVQF']);
    expect(checkOverride(extract, '   ').empty).toBe(true);
    const long = `{{SPEC_SVQF}}${'x'.repeat(OVERRIDE_MAX_CHARS)}`;
    expect(checkOverride(extract, long).tooLong).toBe(true);
    expect(checkOverride(extract, long).ok).toBe(false);
  });
});

describe('áp bản ghi đè', () => {
  it('withOverride: render dùng thân đã sửa, vẫn điền tuỳ chọn', () => {
    const t = withOverride(extract, ov('quiz-extract', 'TÔI SỬA\n{{SPEC_SVQF}}'));
    expect(t.body).toBe('TÔI SỬA\n{{SPEC_SVQF}}');
    const prompt = t.render({ language: 'en' });
    expect(prompt.startsWith('TÔI SỬA\n')).toBe(true);
    expect(prompt).toContain('"language": "en"');
    expect(prompt).not.toMatch(/\{\{|\}\}/);
    // Gọi với thân khác vẫn được (xem trước ở trang /admin/prompts).
    expect(t.render({}, 'KHÁC {{SPEC_SVQF}}').startsWith('KHÁC ')).toBe(true);
  });

  it('bản sai / khác mẫu / không có → giữ nguyên mẫu trong code', () => {
    expect(withOverride(extract, undefined)).toBe(extract);
    expect(withOverride(extract, ov('quiz-solve', '{{SPEC_SVQF}}'))).toBe(extract);
    expect(withOverride(extract, ov('quiz-extract', 'thiếu đặc tả'))).toBe(extract);
    expect(withOverride(extract, ov('quiz-extract', '{{SPEC_SVQF}} {{la}}'))).toBe(extract);
  });

  it('applyOverrides: giữ thứ tự, bỏ mẫu lạ, chỉ đổi mẫu có bản hợp lệ', () => {
    const list = applyOverrides(QUIZ_TEMPLATES, [
      ov('quiz-generate', 'G {{SPEC_SVQF}}'),
      ov('khong-co-mau', '{{SPEC_SVQF}}'),
      ov('quiz-solve', 'sai'),
    ]);
    expect(list.map((t) => t.id)).toEqual(QUIZ_TEMPLATES.map((t) => t.id));
    expect(list[0]).toBe(QUIZ_TEMPLATES[0]);
    expect(list[1]!.render().startsWith('G ')).toBe(true);
    expect(list[2]).toBe(QUIZ_TEMPLATES[2]);
    expect(applyOverrides(QUIZ_TEMPLATES, undefined)).toEqual([...QUIZ_TEMPLATES]);
    expect([...overridesById([ov('khong-co-mau', 'x')]).keys()]).toEqual([]);
  });

  it('usesOverride / isOutdated', () => {
    const good = [ov('quiz-extract', '{{SPEC_SVQF}}', extract.version)];
    expect(usesOverride(extract, good)).toBe(true);
    expect(usesOverride(extract, [ov('quiz-extract', 'sai')])).toBe(false);
    expect(usesOverride(extract, undefined)).toBe(false);
    expect(isOutdated(extract, ov('quiz-extract', 'x', extract.version))).toBe(false);
    expect(isOutdated(extract, ov('quiz-extract', 'x', extract.version - 1))).toBe(true);
  });
});

describe('diffLines', () => {
  it('giống nhau → toàn same; khác → del rồi add đúng chỗ', () => {
    expect(diffLines('a\nb', 'a\nb').every((l) => l.kind === 'same')).toBe(true);
    expect(diffLines('a\nb\nc', 'a\nx\nc')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'del', text: 'b' },
      { kind: 'add', text: 'x' },
      { kind: 'same', text: 'c' },
    ]);
    expect(diffLines('a', 'a\nb')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'add', text: 'b' },
    ]);
    expect(diffLines('a\nb', 'b')).toEqual([
      { kind: 'del', text: 'a' },
      { kind: 'same', text: 'b' },
    ]);
  });

  it('thân mẫu thật: ghép lại phía mới từ diff ra đúng bản sửa', () => {
    const edited =
      extract.body.replace('Chép trung thành', 'Chép thật trung thành') + '\nThêm dòng.';
    const d = diffLines(extract.body, edited);
    expect(
      d
        .filter((l) => l.kind !== 'del')
        .map((l) => l.text)
        .join('\n'),
    ).toBe(edited);
    expect(d.filter((l) => l.kind === 'add')).toHaveLength(2);
  });
});
