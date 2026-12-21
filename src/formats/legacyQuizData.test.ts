import { describe, expect, it } from 'vitest';
import trietgk1 from '../../tests/fixtures/trietgk1-data.js?raw';
import { parseQuizInput } from './index';
import {
  isLegacyQuizObject,
  legacyToSvqf,
  looksLikeLegacyJs,
  parseLegacyQuizData,
} from './legacyQuizData';
import { parseSvqf, payloadToSvqf } from './svqf';

const small = {
  banks: [
    {
      id: 'p1',
      name: 'Phần 1',
      desc: 'Bài tập hỏi đáp Phần 1',
      qs: [
        {
          n: 1,
          q: 'Hình thức tồn tại của vật chất?',
          o: ['Không gian, thời gian', 'Vận động', 'Nguyên nhân', 'Linh hồn'],
          a: 0,
        },
        {
          n: 2,
          q: 'Điều kiện ra đời?',
          o: ['Nhận thức', 'Xã hội', 'Cả A và B', 'Không có'],
          a: 2,
          k: 1,
        },
      ],
    },
  ],
};

describe('legacyToSvqf', () => {
  it('ánh xạ theo 07 §1.7', () => {
    const r = legacyToSvqf(small);
    expect(r.errors).toEqual([]);
    expect(r.data).toEqual({
      format: 'studyvault.quiz',
      version: 1,
      language: 'vi',
      sections: [
        {
          key: 'p1',
          title: 'Phần 1',
          description: 'Bài tập hỏi đáp Phần 1',
          questions: [
            {
              n: 1,
              stem: 'Hình thức tồn tại của vật chất?',
              options: ['Không gian, thời gian', 'Vận động', 'Nguyên nhân', 'Linh hồn'],
              answer: 'A',
            },
            {
              n: 2,
              stem: 'Điều kiện ra đời?',
              options: ['Nhận thức', 'Xã hội', 'Cả A và B', 'Không có'],
              answer: 'C',
              lockOptions: true,
            },
          ],
        },
      ],
    });
  });

  it('a vượt số phương án → E_ANSWER_RANGE với đường dẫn cũ', () => {
    const bad = { banks: [{ id: 'p1', name: 'P', qs: [{ n: 1, q: 'x', o: ['a', 'b'], a: 2 }] }] };
    const r = legacyToSvqf(bad);
    expect(r.data).toBeNull();
    expect(r.errors).toEqual([
      {
        code: 'E_ANSWER_RANGE',
        path: 'banks[0].qs[0].a',
        batch: 0,
        params: { letter: 'C', optionCount: 2 },
      },
    ]);
  });

  it('sai cấu trúc → lỗi có đường dẫn', () => {
    expect(legacyToSvqf({ banks: [] }).errors).toMatchObject([
      { code: 'E_REQUIRED', path: 'banks' },
    ]);
    expect(
      legacyToSvqf({ banks: [{ id: 'p1', name: 'P', qs: [{ n: 1, o: [], a: 0 }] }] }).errors,
    ).toMatchObject([{ code: 'E_REQUIRED', path: 'banks[0].qs[0].q' }]);
    expect(
      legacyToSvqf({ banks: [{ id: 1, name: 'P', qs: [{ q: 'x', o: ['a', 'b'], a: -1 }] }] })
        .errors,
    ).toMatchObject([{ code: 'E_INVALID', path: 'banks[0].qs[0].a' }]);
  });

  it('id số / không hợp lệ được chuẩn hoá thành key', () => {
    const r = legacyToSvqf({
      banks: [
        { id: 'Phần 1', name: 'P', qs: [] },
        { id: 7, name: 'Q', qs: [] },
      ],
    });
    expect(r.data?.sections.map((s) => s.key)).toEqual(['phan-1', '7']);
  });
});

describe('parseLegacyQuizData', () => {
  it('nhận cả "window.QUIZ_DATA = {...};" lẫn JSON thuần', () => {
    const json = JSON.stringify(small);
    for (const text of [
      `window.QUIZ_DATA=${json};`,
      `window.QUIZ_DATA = ${json} ;\n`,
      `const QUIZ_DATA = ${json}`,
      json,
    ]) {
      expect(parseLegacyQuizData(text).data?.sections[0]?.questions).toHaveLength(2);
    }
  });

  it('JSON hỏng → E_JSON với vị trí trong văn bản gốc', () => {
    const r = parseLegacyQuizData('window.QUIZ_DATA={"banks": [}');
    expect(r.data).toBeNull();
    expect(r.errors[0]).toMatchObject({ code: 'E_JSON', line: 1, column: 29 });
  });

  it('nhận diện', () => {
    expect(looksLikeLegacyJs('window.QUIZ_DATA = {}')).toBe(true);
    expect(looksLikeLegacyJs('{"banks": []}')).toBe(false);
    expect(isLegacyQuizObject({ banks: [] })).toBe(true);
    expect(isLegacyQuizObject({ format: 'studyvault.quiz', banks: [] })).toBe(false);
    expect(isLegacyQuizObject([])).toBe(false);
  });
});

describe('dữ liệu thật trietgk1 (tests/fixtures/trietgk1-data.js)', () => {
  const legacy = parseLegacyQuizData(trietgk1);

  it('ra đúng 3 phần, 1149 câu, 48 câu lockOptions', () => {
    expect(legacy.errors).toEqual([]);
    const doc = legacy.data!;
    expect(doc.sections).toHaveLength(3);
    expect(doc.sections.map((s) => s.key)).toEqual(['p1', 'p2', 's200']);
    const questions = doc.sections.flatMap((s) => s.questions);
    expect(questions).toHaveLength(1149);
    expect(questions.filter((q) => q.lockOptions)).toHaveLength(48);
  });

  it('qua parseSvqf không lỗi, giữ nguyên số câu và khoá', () => {
    const r = parseSvqf(legacy.data);
    expect(r.errors).toEqual([]);
    const questions = r.data!.sections.flatMap((s) => s.questions);
    expect(questions).toHaveLength(1149);
    expect(questions.filter((q) => q.lock_options)).toHaveLength(48);
    expect(questions.every((q) => q.type === 'single' && q.options.length === 4)).toBe(true);
    // Không có tiền tố "A." còn sót, không lệch đáp án.
    expect(r.warnings.filter((w) => w.code === 'W_PREFIX' || w.code === 'W_ANSWER_SKEW')).toEqual(
      [],
    );
  });

  it('round-trip legacy → SVQF → ImportPayload → SVQF → ImportPayload ổn định', () => {
    const first = parseSvqf(legacy.data);
    const exported = JSON.parse(JSON.stringify(payloadToSvqf(first.data!))) as unknown;
    const second = parseSvqf(exported);
    expect(second.errors).toEqual([]);
    expect(second.data).toEqual(first.data);
    expect(second.warnings).toEqual(first.warnings);
  });

  it('parseQuizInput tự nhận file data.js', () => {
    const r = parseQuizInput(trietgk1);
    expect(r.source).toBe('legacy');
    expect(r.errors).toEqual([]);
    expect(r.data?.sections.map((s) => s.questions.length)).toEqual([308, 641, 200]);
  });
});
