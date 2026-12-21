// t() chạy lúc module nạp (hằng cấp module như danh sách option) chỉ dịch một lần: đổi ngôn ngữ
// sau đó không cập nhật (W15). Quét AST toàn bộ src: mọi lời gọi t(...) phải nằm trong một hàm.
// Muốn khai báo nhãn ở cấp module thì lưu TranslationKey rồi gọi t() lúc render.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(
  [
    '/src/**/*.{ts,tsx}',
    '!/src/**/*.test.{ts,tsx}',
    '!/src/test/**',
    '!/src/lib/database.types.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
);

function moduleLevelCalls(path: string, code: string): string[] {
  const kind = path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, kind);
  const found: string[] = [];
  const visit = (node: ts.Node, inFunction: boolean): void => {
    const nested = inFunction || ts.isFunctionLike(node) || ts.isClassLike(node);
    if (
      !nested &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 't'
    ) {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart());
      found.push(`${path}:${line + 1} ${node.getText().slice(0, 60)}`);
    }
    ts.forEachChild(node, (child) => visit(child, nested));
  };
  visit(file, false);
  return found;
}

describe('t() không được gọi ở cấp module', () => {
  it('quét được mã nguồn', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
  });

  it('bắt được trường hợp sai (tự kiểm)', () => {
    const sample = "const A = [t('x')];\nfunction f() { return t('y'); }\nconst g = () => t('z');";
    expect(moduleLevelCalls('/src/sample.ts', sample)).toEqual(["/src/sample.ts:1 t('x')"]);
  });

  it('không có lời gọi nào ngoài hàm trong src', () => {
    const calls = Object.entries(sources).flatMap(([path, code]) => moduleLevelCalls(path, code));
    expect(calls).toEqual([]);
  });
});
