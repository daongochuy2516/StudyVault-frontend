import { afterEach, describe, expect, it } from 'vitest';
import { readTurnstileApi } from './Turnstile';

describe('readTurnstileApi', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    Reflect.deleteProperty(window, 'turnstile');
  });

  it('phần tử id="turnstile" (window.turnstile do named access) không bị nhầm là thư viện', () => {
    document.body.innerHTML = '<h1 id="turnstile">Turnstile</h1>';
    // jsdom không có named access: giả lập như trình duyệt thật.
    Object.defineProperty(window, 'turnstile', {
      value: document.getElementById('turnstile'),
      configurable: true,
    });
    expect(readTurnstileApi()).toBeNull();
  });

  it('API thật (có render) thì dùng', () => {
    const api = { render: () => 'id', remove: () => undefined, reset: () => undefined };
    Object.defineProperty(window, 'turnstile', { value: api, configurable: true });
    expect(readTurnstileApi()).toBe(api);
  });
});
