import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { extractJson, parseAnswerKey, parseSvqf } from '../formats';
import { parseSvlf } from '../formats/svlf';
import {
  SKILL_DESCRIPTION,
  SKILL_NAME,
  buildSkillFiles,
  buildSkillZip,
  exampleBody,
  exampleExt,
} from './skill';
import { ALL_TEMPLATES, PDF_FALLBACK_LINE, getTemplate } from './templates';
import { QUIZ_ON } from './templates/lessonConvert';

const files = buildSkillFiles();
const paths = Object.keys(files).sort();

describe('buildSkillFiles', () => {
  it('đủ file theo bố cục studyvault-import/…', () => {
    expect(paths).toEqual(
      [
        'studyvault-import/SKILL.md',
        'studyvault-import/reference/pdf.md',
        'studyvault-import/reference/svaf.md',
        'studyvault-import/reference/svlf.md',
        'studyvault-import/reference/svqf.md',
        ...ALL_TEMPLATES.flatMap((t) => [
          `studyvault-import/templates/${t.id}.md`,
          `studyvault-import/examples/${t.id}.${exampleExt(t)}`,
        ]),
      ].sort(),
    );
  });

  it('SKILL.md: front matter đúng luật Agent Skills (name, description)', () => {
    const md = files['studyvault-import/SKILL.md']!;
    const fm = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(md);
    expect(fm).not.toBeNull();
    expect(fm![1]).toBe(SKILL_NAME);
    expect(SKILL_NAME).toMatch(/^[a-z0-9-]{1,64}$/);
    expect(SKILL_NAME).not.toMatch(/anthropic|claude/);
    // description là chuỗi YAML trong nháy kép (có dấu ":" bên trong).
    expect(JSON.parse(fm![2]!)).toBe(SKILL_DESCRIPTION);
    expect(SKILL_DESCRIPTION.length).toBeGreaterThan(0);
    expect(SKILL_DESCRIPTION.length).toBeLessThanOrEqual(1024);
    expect(SKILL_DESCRIPTION).not.toMatch(/[<>"]/);
    for (const t of ALL_TEMPLATES) {
      expect(md).toContain(`templates/${t.id}.md`);
      expect(md).toContain(`${t.id} v${t.version}`);
    }
  });

  it('SKILL.md (snapshot)', () => {
    expect(files['studyvault-import/SKILL.md']).toMatchSnapshot();
  });

  it('không file nào còn chỗ trống {{…}}', () => {
    expect(paths.filter((p) => /\{\{|\}\}/.test(files[p]!))).toEqual([]);
  });

  it('mẫu trong skill = prompt mặc định của wizard', () => {
    for (const t of ALL_TEMPLATES) {
      expect(files[`studyvault-import/templates/${t.id}.md`]).toContain(t.render());
    }
  });

  it('ví dụ đầu ra qua parser không lỗi; quiz-generate có câu short_text không cảnh báo', () => {
    expect(ALL_TEMPLATES.map((t) => `${t.output}:${exampleExt(t)}`)).toEqual(
      expect.arrayContaining(['svqf:json', 'svlf:md', 'svaf:json', 'pdf:md']),
    );
    for (const t of ALL_TEMPLATES) {
      const body = files[`studyvault-import/examples/${t.id}.${exampleExt(t)}`]!;
      expect(body).toBe(exampleBody(t));
      // Ví dụ PDF không parse (kiểm riêng bên dưới).
      if (t.output === 'pdf') continue;
      const errors =
        t.output === 'svqf'
          ? parseSvqf([JSON.parse(body)]).errors
          : t.output === 'svaf'
            ? parseAnswerKey([JSON.parse(body)]).errors
            : parseSvlf(body).errors;
      expect(errors).toEqual([]);
    }
    for (const t of ALL_TEMPLATES.filter((x) => x.output === 'pdf')) {
      // Ví dụ PDF: dòng báo đã tạo file, không phải dòng "không tạo được".
      const body = files[`studyvault-import/examples/${t.id}.md`]!;
      expect(body).toContain('Đã tạo: ');
      expect(body).not.toContain(PDF_FALLBACK_LINE);
    }
    const gen = files['studyvault-import/examples/quiz-generate.json']!;
    const r = parseSvqf(extractJson(`\`\`\`json\n${gen}\`\`\``).batches);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.sections[0]?.questions.some((q) => q.type === 'short_text')).toBe(true);
  });

  it('lesson-convert: SKILL.md nói "có câu hỏi kiểm tra" thì file mẫu có cách bật (không mâu thuẫn dòng mặc định)', () => {
    expect(files['studyvault-import/SKILL.md']).toContain('có câu hỏi kiểm tra');
    const tpl = files['studyvault-import/templates/lesson-convert.md']!;
    expect(tpl).toContain('Câu hỏi nhúng: không thêm khối ":::quiz".');
    expect(tpl).toContain(`dòng "Câu hỏi nhúng" của prompt đổi thành: ${QUIZ_ON}`);
    expect(QUIZ_ON).toContain('1–3');
    expect(QUIZ_ON).toContain('trước mục con "### Tự kiểm tra"');
    // Mẫu khác không có ghi chú này.
    expect(files['studyvault-import/templates/lesson-solve-exam.md']).not.toContain(
      'Câu hỏi nhúng" của prompt',
    );
  });

  it('áp bản admin sửa; bản sai bị bỏ qua', () => {
    const t = getTemplate('quiz-solve')!;
    const withOv = buildSkillFiles([
      { templateId: 'quiz-solve', body: 'GIẢI KỸ\n{{SPEC_SVQF}}', basedOnVersion: t.version },
      { templateId: 'quiz-extract', body: 'thiếu đặc tả', basedOnVersion: 1 },
    ]);
    expect(withOv['studyvault-import/templates/quiz-solve.md']).toContain('GIẢI KỸ\n');
    expect(withOv['studyvault-import/templates/quiz-solve.md']).toContain('do admin sửa trong web');
    expect(withOv['studyvault-import/SKILL.md']).toContain(
      `quiz-solve v${t.version} (đã sửa trong web)`,
    );
    expect(withOv['studyvault-import/templates/quiz-extract.md']).toBe(
      files['studyvault-import/templates/quiz-extract.md'],
    );
  });
});

describe('buildSkillZip', () => {
  it('unzip ra đúng các file và nội dung', async () => {
    const zip = await buildSkillZip();
    const out = unzipSync(zip);
    expect(Object.keys(out).sort()).toEqual(paths);
    for (const p of paths) expect(strFromU8(out[p]!)).toBe(files[p]);
  });
});
