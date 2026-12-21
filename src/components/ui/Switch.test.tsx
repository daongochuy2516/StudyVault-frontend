import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Switch } from './Switch';

function Harness() {
  const [on, setOn] = useState(false);
  return (
    <Switch
      checked={on}
      onChange={setOn}
      label="Hiện đáp án ngay"
      description="Xem đúng / sai sau mỗi câu"
    />
  );
}

describe('Switch', () => {
  it('bật / tắt bằng chuột, phím và bấm vào nhãn', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const toggle = screen.getByRole('switch', { name: 'Hiện đáp án ngay' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(toggle).toHaveAccessibleDescription('Xem đúng / sai sau mỗi câu');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    await user.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    await user.click(screen.getByText('Hiện đáp án ngay'));
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });
});
