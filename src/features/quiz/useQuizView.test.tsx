import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { parsePreset, useQuizParams } from './useQuizView';

describe('parsePreset (P6-12)', () => {
  it.each([
    ['due', 'due'],
    ['DUE', null],
    ['wrong', null],
    ['', null],
    [null, null],
  ] as const)('%s → %s', (raw, expected) => {
    expect(parsePreset(raw)).toBe(expected);
  });
});

function setup(initial: string) {
  let location = '';
  const hook = { current: null as unknown as ReturnType<typeof useQuizParams> };
  function Probe() {
    hook.current = useQuizParams();
    const loc = useLocation();
    location = loc.search;
    return null;
  }
  const router = createMemoryRouter([{ path: '/', element: <Probe /> }], {
    initialEntries: [initial],
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <>
      <RouterProvider router={router} />
      {children}
    </>
  );
  renderHook(() => null, { wrapper });
  return { hook, search: () => location };
}

describe('useQuizParams: preset', () => {
  it('đọc ?preset=due ở màn Thiết lập; giá trị lạ thành null', () => {
    expect(setup('/?preset=due').hook.current.preset).toBe('due');
    expect(setup('/?preset=x').hook.current.preset).toBeNull();
  });

  it('rời màn Thiết lập thì bỏ preset khỏi URL; đổi tham số khác ở setup thì giữ', () => {
    const { hook, search } = setup('/?preset=due');
    act(() => hook.current.setView('setup', { replace: true }));
    expect(search()).toBe('?preset=due&view=setup');
    act(() => hook.current.setView('play'));
    expect(search()).toBe('?view=play');
    expect(hook.current.preset).toBeNull();
  });
});
