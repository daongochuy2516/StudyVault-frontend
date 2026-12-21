import { describe, expect, it } from 'vitest';
import {
  AGENT_PREAMBLE,
  AGENT_PREAMBLE_VERSION,
  ONBOARDING_GOAL_IDS,
  ONBOARDING_GOALS,
  ONBOARDING_MAX_CHARS,
  buildOnboardingPrompt,
  findGoal,
  goalOptions,
  onboardingFileName,
  visibleOptions,
  withPreamble,
  type OnboardingGoal,
} from './onboarding';
import type { PromptOverride } from './overrides';
import { PDF_FALLBACK_LINE, SPEC_SVAF } from './templates';
import type { OptionValue, TemplateOption } from './templates/types';

const VENDOR_RE =
  /claude|anthropic|chatgpt|openai|\bgpt|gemini|google|copilot|microsoft|grok|deepseek|mistral|llama|perplexity|\bbard\b/i;

/** Mọi tổ hợp đáng kể của tuỳ chọn: mặc định, từng lựa chọn của mỗi select, boolean đảo, số min / max, chữ dài nhất. */
function optionVariants(goal: OnboardingGoal): Record<string, OptionValue>[] {
  const out: Record<string, OptionValue>[] = [{}];
  const all: readonly TemplateOption[] = goal.template.options;
  const maxed: Record<string, OptionValue> = {};
  for (const o of all) {
    switch (o.kind) {
      case 'select':
        for (const c of o.choices) out.push({ [o.key]: c.value });
        break;
      case 'boolean':
        out.push({ [o.key]: !o.default });
        maxed[o.key] = true;
        break;
      case 'number':
        out.push({ [o.key]: o.min });
        maxed[o.key] = o.max;
        break;
      case 'text':
        maxed[o.key] = 'Chủ đề rất dài '.repeat(100);
        break;
    }
  }
  out.push(maxed);
  return out;
}

describe('ONBOARDING_GOALS', () => {
  it('đủ 8 mục tiêu, đúng thứ tự, không trùng', () => {
    expect(ONBOARDING_GOALS.map((g) => g.id)).toEqual([...ONBOARDING_GOAL_IDS]);
    expect(new Set(ONBOARDING_GOAL_IDS).size).toBe(8);
  });

  it('mục tiêu gợi ý thay thế (PDF) là mục tiêu có thật, xuất văn bản, nhập qua wizard', () => {
    for (const g of ONBOARDING_GOALS) {
      if (!g.fallback) continue;
      const f = findGoal(g.fallback);
      expect(f).toBeDefined();
      expect(f!.next).toBe('wizard');
      expect(g.template.output).toBe('pdf');
    }
    expect(
      ONBOARDING_GOALS.filter((g) => g.template.output === 'pdf').every((g) => g.fallback),
    ).toBe(true);
  });

  it('bước tiếp theo theo định dạng đầu ra', () => {
    const next = Object.fromEntries(ONBOARDING_GOALS.map((g) => [g.id, g.next]));
    expect(next).toEqual({
      'quiz-extract': 'wizard',
      'quiz-generate': 'wizard',
      'quiz-solve': 'wizard',
      'lesson-convert': 'wizard',
      'lesson-solve-exam': 'wizard',
      'paper-key': 'paper',
      'pdf-reading': 'pdf-item',
      'pdf-exam': 'paper',
    });
  });

  it('findGoal: id lạ → undefined', () => {
    expect(findGoal('nope')).toBeUndefined();
    expect(findGoal(null)).toBeUndefined();
  });
});

describe('buildOnboardingPrompt', () => {
  for (const goal of ONBOARDING_GOALS) {
    it(`${goal.id}: mọi tuỳ chọn đều dựng được, không còn chỗ trống, dưới trần, không tên nhà cung cấp`, () => {
      for (const raw of optionVariants(goal)) {
        const p = buildOnboardingPrompt(goal.id, raw);
        expect(p.text.startsWith(AGENT_PREAMBLE)).toBe(true);
        expect(p.text).not.toMatch(/\{\{\w*\}\}/);
        expect(p.text).not.toContain('undefined');
        expect(p.text.length).toBeLessThanOrEqual(ONBOARDING_MAX_CHARS);
        expect(p.text).not.toMatch(VENDOR_RE);
        expect(p.templateId).toBe(goal.template.id);
        expect(p.templateVersion).toBe(goal.template.version);
        expect(p.overrideSkipped).toBe(false);
      }
    });
  }

  it('mục tiêu PDF luôn có dòng dự phòng khi AI không tạo được file', () => {
    expect(buildOnboardingPrompt('pdf-reading').text).toContain(`"${PDF_FALLBACK_LINE}"`);
    expect(buildOnboardingPrompt('pdf-exam').text).toContain(`"${PDF_FALLBACK_LINE}"`);
  });

  it('tuỳ chọn cố định thắng giá trị người dùng: pdf-reading không thành đề thi và ngược lại', () => {
    const reading = buildOnboardingPrompt('pdf-reading', { kind: 'exam', count: 40 }).text;
    expect(reading).toContain('tài liệu đọc');
    expect(reading).not.toContain('studyvault.answerkey');
    const exam = buildOnboardingPrompt('pdf-exam', { kind: 'reading', count: 40 }).text;
    expect(exam).toContain('studyvault.answerkey');
    expect(exam).toContain('40 câu trắc nghiệm');
    expect(goalOptions(findGoal('pdf-exam')!, { kind: 'reading' }).kind).toBe('exam');
  });

  it('paper-key dùng đặc tả SVAF, quiz dùng SVQF, bài học dùng SVLF', () => {
    expect(buildOnboardingPrompt('paper-key').text).toContain(SPEC_SVAF.split('\n')[0]!);
    expect(buildOnboardingPrompt('quiz-extract').text).toContain('studyvault.quiz');
    expect(buildOnboardingPrompt('lesson-convert').text).toContain('StudyVault Lesson Format');
  });

  it('tuỳ chọn người dùng được áp dụng', () => {
    expect(buildOnboardingPrompt('quiz-generate', { count: 37 }).text).toContain('37');
    // Giá trị sai kiểu / ngoài phạm vi → mặc định, không lỗi.
    const bad = buildOnboardingPrompt('quiz-generate', { count: 'abc', types: 42 }).text;
    expect(bad).toBe(buildOnboardingPrompt('quiz-generate').text);
  });

  it('bản admin sửa hợp lệ được dùng; bản sai bị bỏ qua', () => {
    const ok: PromptOverride[] = [
      {
        templateId: 'quiz-generate',
        body: 'BẢN SỬA CỦA ADMIN: soạn {{count}} câu.\n{{SPEC_SVQF}}',
        basedOnVersion: 1,
      },
    ];
    const text = buildOnboardingPrompt('quiz-generate', { count: 12 }, ok).text;
    expect(text).toContain('BẢN SỬA CỦA ADMIN: soạn 12 câu.');
    expect(text.startsWith(AGENT_PREAMBLE)).toBe(true);

    const bad: PromptOverride[] = [
      { templateId: 'quiz-generate', body: 'Thiếu đặc tả {{count}}', basedOnVersion: 1 },
    ];
    expect(buildOnboardingPrompt('quiz-generate', {}, bad).text).toBe(
      buildOnboardingPrompt('quiz-generate').text,
    );
    // Bản sửa của mẫu khác không ảnh hưởng.
    expect(buildOnboardingPrompt('quiz-extract', {}, ok).text).toBe(
      buildOnboardingPrompt('quiz-extract').text,
    );
  });

  it('bản sửa của pdf-document áp dụng cho cả hai mục tiêu PDF', () => {
    const o: PromptOverride[] = [
      {
        templateId: 'pdf-document',
        body: 'BẢN SỬA PDF: {{kindText}}\n{{SPEC_PDF}}',
        basedOnVersion: 1,
      },
    ];
    expect(buildOnboardingPrompt('pdf-reading', {}, o).text).toContain('BẢN SỬA PDF: Tạo MỘT file');
    expect(buildOnboardingPrompt('pdf-exam', {}, o).text).toContain('BẢN SỬA PDF: Soạn một đề');
  });

  it('bản sửa làm prompt vượt trần → dùng bản trong code, báo overrideSkipped', () => {
    const long: PromptOverride[] = [
      {
        templateId: 'quiz-generate',
        body: `${'Dặn thêm rất dài. '.repeat(1500)}\n{{SPEC_SVQF}}`,
        basedOnVersion: 1,
      },
    ];
    const p = buildOnboardingPrompt('quiz-generate', {}, long);
    expect(p.overrideSkipped).toBe(true);
    expect(p.text).toBe(buildOnboardingPrompt('quiz-generate').text);
    expect(p.text.length).toBeLessThanOrEqual(ONBOARDING_MAX_CHARS);
  });

  it('id lạ là lỗi lập trình', () => {
    // @ts-expect-error id không thuộc ONBOARDING_GOAL_IDS
    expect(() => buildOnboardingPrompt('nope')).toThrow('Unknown onboarding goal');
  });
});

describe('visibleOptions', () => {
  it('ẩn tuỳ chọn cố định và tuỳ chọn không dùng', () => {
    const keys = (id: string) => visibleOptions(findGoal(id)!).map((o) => o.key);
    expect(keys('pdf-reading')).toEqual(['style', 'language']);
    expect(keys('pdf-exam')).toEqual(['style', 'count', 'language']);
    expect(keys('quiz-generate')).toEqual(
      findGoal('quiz-generate')!.template.options.map((o) => o.key),
    );
  });

  it('gợi ý theo mục tiêu: tài liệu đọc không nhắc đề thi, đề thi không nhắc "loại file"', () => {
    const hint = (id: string, key: string) =>
      visibleOptions(findGoal(id)!).find((o) => o.key === key)?.hint;
    expect(hint('pdf-reading', 'style')).toBeUndefined();
    expect(hint('pdf-exam', 'style')).toBe('Cách viết lời giải trong bảng đáp án.');
    expect(hint('pdf-exam', 'count')).toBeUndefined();
    // Mẫu gốc giữ nguyên (wizard / trình khác vẫn dùng gợi ý chung).
    const base = findGoal('pdf-reading')!.template.options.find((o) => o.key === 'style');
    expect(base?.hint).toMatch(/đề thi/);
    // Mục tiêu không khai báo hints: trả đúng object của mẫu.
    const goal = findGoal('quiz-generate')!;
    expect(visibleOptions(goal)).toEqual(goal.template.options);
    for (const o of visibleOptions(findGoal('pdf-reading')!)) {
      expect(o.hint ?? '').not.toMatch(/đề thi|loại file/i);
    }
  });
});

describe('AGENT_PREAMBLE', () => {
  it('trung lập, không chỗ trống, ghi version', () => {
    expect(AGENT_PREAMBLE).not.toMatch(VENDOR_RE);
    expect(AGENT_PREAMBLE).not.toMatch(/\{\{|\}\}/);
    expect(AGENT_PREAMBLE).toContain(`v${AGENT_PREAMBLE_VERSION}]`);
    expect(withPreamble('X')).toBe(`${AGENT_PREAMBLE}\n\nX`);
  });

  it('nội dung (đổi thì tăng AGENT_PREAMBLE_VERSION)', () => {
    expect(AGENT_PREAMBLE).toMatchSnapshot();
  });
});

describe('onboardingFileName', () => {
  it('đuôi .md theo mục tiêu', () => {
    expect(onboardingFileName('pdf-exam')).toBe('studyvault-prompt-pdf-exam.md');
  });
});
