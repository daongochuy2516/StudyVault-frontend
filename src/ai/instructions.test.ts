import { describe, expect, it } from 'vitest';
import { SVAF_FORMAT, SVLF_FORMAT, SVQF_FORMAT, SVQF_LIMITS } from '../formats';
import {
  AI_INSTRUCTIONS_FILE,
  AI_INSTRUCTIONS_VERSION,
  buildAgentInstructions,
} from './instructions';
import {
  ALL_TEMPLATES,
  PDF_FALLBACK_LINE,
  SPEC_PDF,
  SPEC_SVAF,
  SPEC_SVLF,
  SPEC_SVQF,
} from './templates';

/** Dòng của đặc tả không chứa chỗ trống (dòng có chỗ trống đã được điền nên khác nguyên văn). */
const fixedLines = (spec: string) => spec.split('\n').filter((line) => !line.includes('{{'));

describe('buildAgentInstructions', () => {
  const md = buildAgentInstructions();

  it('không còn chỗ trống {{…}} chưa điền', () => {
    expect(md).not.toMatch(/\{\{|\}\}/);
  });

  it('có vai trò, bảng lệnh, toàn bộ đặc tả SVQF, SVLF, SVAF và PDF', () => {
    expect(md).toContain('## Vai trò');
    expect(md).toContain('## Bảng lệnh');
    for (const cmd of [
      '"trích quiz"',
      '"soạn N câu"',
      '"giải đề"',
      '"làm bài học"',
      '"giải đề tự luận"',
      '"đề PDF → bảng đáp án"',
      '"làm file PDF"',
      '"làm đề PDF kèm đáp án"',
      '"tiếp"',
    ]) {
      expect(md).toContain(cmd);
    }
    expect(md).toContain(`"format": "${SVQF_FORMAT}"`);
    expect(md).toContain(`"stem" ${SVQF_LIMITS.stem} ký tự`);
    expect(md).toContain(`"format": "${SVAF_FORMAT}"`);
    expect(md).toContain(`format: ${SVLF_FORMAT}`);
    for (const title of [
      '## Đặc tả câu hỏi trắc nghiệm (SVQF)',
      '## Đặc tả bài học (SVLF)',
      '## Đặc tả bảng đáp án của đề PDF (SVAF)',
      '## Đặc tả file PDF',
    ]) {
      expect(md).toContain(title);
    }
    // Mọi dòng của đặc tả (trừ dòng có chỗ trống đã điền) đều có mặt nguyên văn.
    for (const spec of [SPEC_SVQF, SPEC_SVLF, SPEC_SVAF, SPEC_PDF]) {
      expect(fixedLines(spec).filter((line) => !md.includes(line))).toEqual([]);
    }
    expect(md).toContain(`"${PDF_FALLBACK_LINE}"`);
    // Lệnh bài học nhắc các quy tắc chính của mẫu lesson-convert / lesson-solve-exam.
    expect(md).toContain('chép TRUNG THÀNH');
    expect(md).toContain('**Đáp án cuối:**');
    expect(md).toContain('**Chưa chắc chắn:**');
  });

  it('trung lập nhà cung cấp: tên nhà cung cấp chỉ trong khối trích dẫn đầu file', () => {
    const body = md
      .split('\n')
      .filter((line) => !line.startsWith('>'))
      .join('\n');
    expect(body).not.toMatch(/Claude|ChatGPT|Gemini|Anthropic|OpenAI/);
    expect(md).toContain('# StudyVault · Hướng dẫn cho trợ lý AI');
  });

  it('ghi phiên bản các mẫu, phiên bản hướng dẫn và tên file', () => {
    for (const t of ALL_TEMPLATES) expect(md).toContain(`${t.id} v${t.version}`);
    expect(md).toContain(`hướng dẫn v${AI_INSTRUCTIONS_VERSION}`);
    expect(AI_INSTRUCTIONS_VERSION).toBe(6);
    expect(AI_INSTRUCTIONS_FILE).toBe('studyvault-ai-instructions.md');
  });
});
