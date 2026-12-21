import { describe, expect, it } from 'vitest';
import { SVLF_FORMAT, SVQF_FORMAT, SVQF_LIMITS } from '../formats';
import { buildClaudeInstructions, CLAUDE_INSTRUCTIONS_FILE } from './instructions';
import { ALL_TEMPLATES, SPEC_SVLF, SPEC_SVQF } from './templates';

describe('buildClaudeInstructions', () => {
  const md = buildClaudeInstructions();

  it('không còn chỗ trống {{…}} chưa điền', () => {
    expect(md).not.toMatch(/\{\{|\}\}/);
  });

  it('có vai trò, bảng lệnh, toàn bộ đặc tả SVQF và SVLF', () => {
    expect(md).toContain('## Vai trò');
    expect(md).toContain('## Bảng lệnh');
    for (const cmd of [
      '"trích quiz"',
      '"soạn N câu"',
      '"giải đề"',
      '"làm bài học"',
      '"giải đề tự luận"',
      '"tiếp"',
    ]) {
      expect(md).toContain(cmd);
    }
    expect(md).toContain(`"format": "${SVQF_FORMAT}"`);
    expect(md).toContain(`"stem" ${SVQF_LIMITS.stem} ký tự`);
    // Mọi dòng của đặc tả (trừ dòng có chỗ trống đã điền) đều có mặt nguyên văn.
    const fixedLines = SPEC_SVQF.split('\n').filter((line) => !line.includes('{{'));
    expect(fixedLines.filter((line) => !md.includes(line))).toEqual([]);
    expect(md).toContain('## Đặc tả bài học (SVLF)');
    expect(md).toContain(`format: ${SVLF_FORMAT}`);
    const fixedLessonLines = SPEC_SVLF.split('\n').filter((line) => !line.includes('{{'));
    expect(fixedLessonLines.filter((line) => !md.includes(line))).toEqual([]);
    // Lệnh bài học nhắc các quy tắc chính của mẫu lesson-convert / lesson-solve-exam.
    expect(md).toContain('chép TRUNG THÀNH');
    expect(md).toContain('**Đáp án cuối:**');
    expect(md).toContain('**Chưa chắc chắn:**');
  });

  it('ghi phiên bản các mẫu và tên file', () => {
    for (const t of ALL_TEMPLATES) expect(md).toContain(`${t.id} v${t.version}`);
    expect(CLAUDE_INSTRUCTIONS_FILE).toBe('studyvault-claude-instructions.md');
  });
});
