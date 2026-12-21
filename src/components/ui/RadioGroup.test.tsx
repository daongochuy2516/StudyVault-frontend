import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Radio } from './Radio';
import { RadioGroup } from './RadioGroup';

function Harness() {
  const [value, setValue] = useState<'a' | 'b' | 'c' | null>(null);
  return (
    <RadioGroup label="Chế độ" value={value} onChange={setValue} variant="card">
      <Radio value="a" label="Luyện tập" />
      <Radio value="b" label="Thi thử" disabled />
      <Radio value="c" label="Ôn sai" />
    </RadioGroup>
  );
}

describe('RadioGroup', () => {
  it('một điểm dừng Tab, mũi tên chọn và bỏ qua mục khoá', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const [a, , c] = screen.getAllByRole('radio');
    expect(screen.getByRole('radiogroup', { name: 'Chế độ' })).toBeInTheDocument();

    await user.tab();
    expect(a).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(c).toHaveFocus();
    expect(c).toHaveAttribute('aria-checked', 'true');
    expect(c).toHaveAttribute('tabindex', '0');
    expect(a).toHaveAttribute('tabindex', '-1');

    await user.keyboard('{ArrowDown}');
    expect(a).toHaveAttribute('aria-checked', 'true');
  });
});
