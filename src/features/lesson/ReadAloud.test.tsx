import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReadAloudBar } from './ReadAloud';
import { installFakeSpeech, uninstallFakeSpeech, type FakeSpeech } from './speechMock';

let fake: FakeSpeech;

beforeEach(() => {
  fake = installFakeSpeech();
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  cleanup();
  uninstallFakeSpeech();
});

function article(): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = '<h2 id="h-a">Mục A</h2><p>Câu một. Câu hai.</p>';
  document.body.appendChild(el);
  return el;
}

function bar(el: HTMLElement, rate = 1, onRate = vi.fn<(r: number) => void>()) {
  return (
    <ReadAloudBar article={el} startHeading={null} rate={rate} onRate={onRate} onClose={() => {}} />
  );
}

describe('ReadAloudBar', () => {
  it('StrictMode (dev): câu đầu được đọc sau lần cancel của effect gỡ / gắn lại', () => {
    render(<StrictMode>{bar(article())}</StrictMode>);
    const lastSpeak = fake.synth.speak.mock.invocationCallOrder.at(-1) ?? 0;
    const lastCancel = fake.synth.cancel.mock.invocationCallOrder.at(-1) ?? 0;
    expect(lastSpeak).toBeGreaterThan(lastCancel);
    expect(fake.last()?.text).toBe('Mục A');
    expect(screen.getByRole('button', { name: 'Tạm dừng' })).toBeVisible();
  });

  it('heading đang xem đổi khi đang đọc (props đổi) thì không đọc lại từ đầu', () => {
    const el = article();
    const { rerender } = render(bar(el));
    act(() => fake.finish());
    const spoken = fake.spoken.length;
    rerender(
      <ReadAloudBar article={el} startHeading="a" rate={1} onRate={() => {}} onClose={() => {}} />,
    );
    expect(fake.spoken).toHaveLength(spoken);
  });

  it('lỗi máy đọc: nút "Đọc tiếp" đọc lại từ câu bị lỗi', async () => {
    const user = userEvent.setup();
    render(bar(article()));
    act(() => fake.finish());
    act(() => fake.fail('synthesis-failed'));
    expect(screen.getByText('Đang đọc câu 2 / 3')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Đọc tiếp' }));
    expect(fake.last()?.text).toBe('Câu một.');
    expect(screen.getByRole('button', { name: 'Tạm dừng' })).toBeVisible();
  });
});
