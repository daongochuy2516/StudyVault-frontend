import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Select, type SelectOption } from './Select';

type Mode = 'public' | 'password' | 'members' | 'private';

const options: SelectOption<Mode>[] = [
  { value: 'public', label: 'Công khai' },
  { value: 'password', label: 'Mật khẩu', disabled: true },
  { value: 'members', label: 'Thành viên' },
  { value: 'private', label: 'Riêng tư' },
];

function Harness({ onChange }: { onChange: (value: Mode) => void }) {
  const [value, setValue] = useState<Mode | null>(null);
  return (
    <Select
      label="Quyền truy cập"
      options={options}
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
      placeholder="Chọn quyền"
    />
  );
}

describe('Select', () => {
  it('chọn bằng bàn phím, bỏ qua mục bị khoá', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: Mode) => void>();
    render(<Harness onChange={onChange} />);
    const combo = screen.getByRole('combobox', { name: 'Quyền truy cập' });
    expect(combo).toHaveTextContent('Chọn quyền');

    combo.focus();
    await user.keyboard('{ArrowDown}');
    expect(combo).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    // Mục đầu đang trỏ; ArrowDown nhảy qua "Mật khẩu" (khoá) tới "Thành viên".
    await user.keyboard('{ArrowDown}');
    const active = combo.getAttribute('aria-activedescendant');
    expect(active && document.getElementById(active)).toHaveTextContent('Thành viên');

    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('members');
    expect(combo).toHaveAttribute('aria-expanded', 'false');
    expect(combo).toHaveTextContent('Thành viên');
    expect(combo).toHaveFocus();
  });

  it('Home / End, gõ chữ đầu để nhảy và Esc để đóng', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: Mode) => void>();
    render(<Harness onChange={onChange} />);
    const combo = screen.getByRole('combobox');
    combo.focus();

    await user.keyboard('{End}');
    let active = combo.getAttribute('aria-activedescendant');
    expect(active && document.getElementById(active)).toHaveTextContent('Riêng tư');

    await user.keyboard('{Home}');
    active = combo.getAttribute('aria-activedescendant');
    expect(active && document.getElementById(active)).toHaveTextContent('Công khai');

    await user.keyboard('{Escape}');
    expect(combo).toHaveAttribute('aria-expanded', 'false');
    expect(onChange).not.toHaveBeenCalled();

    // Gõ "t" khi đang đóng: mở và trỏ vào mục đầu tiên bắt đầu bằng "T".
    await user.keyboard('t');
    active = combo.getAttribute('aria-activedescendant');
    expect(active && document.getElementById(active)).toHaveTextContent('Thành viên');
  });

  it('bấm chuột vào mục để chọn', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: Mode) => void>();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'Riêng tư' }));
    expect(onChange).toHaveBeenCalledWith('private');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
