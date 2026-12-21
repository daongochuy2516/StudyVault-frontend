import { describe, expect, it } from 'vitest';
import {
  acceptLoaderMessage,
  createNonce,
  initMessage,
  loaderUrl,
  normalizeSandboxOrigin,
  renderMessage,
} from './protocol';

const SANDBOX = 'https://stvsandbox.daongochuy.qzz.io';
const NONCE = 'c'.repeat(32);

describe('giao thức sandbox: phía app', () => {
  const frame = {} as Window;
  const ctx = { frame, nonce: NONCE, sandboxOrigin: SANDBOX };
  const ready = { channel: 'studyvault-sandbox', v: 1, type: 'ready', nonce: NONCE };

  it('nhận tin đúng nguồn, origin mờ hoặc đúng origin sandbox, đúng nonce', () => {
    expect(acceptLoaderMessage({ source: frame, origin: 'null', data: ready }, ctx)).toEqual(ready);
    expect(acceptLoaderMessage({ source: frame, origin: SANDBOX, data: ready }, ctx)).toEqual(
      ready,
    );
    const err = { ...ready, type: 'error', code: 'too_large' };
    expect(acceptLoaderMessage({ source: frame, origin: 'null', data: err }, ctx)).toEqual(err);
  });

  it.each([
    ['nguồn khác (trang con, cửa sổ khác)', { source: {} as Window, origin: 'null', data: ready }],
    ['nguồn null', { source: null, origin: 'null', data: ready }],
    ['origin lạ', { source: frame, origin: 'https://evil.example', data: ready }],
    [
      'origin của app',
      { source: frame, origin: 'https://studyvault.daongochuy.qzz.io', data: ready },
    ],
    ['sai nonce', { source: frame, origin: 'null', data: { ...ready, nonce: 'd'.repeat(32) } }],
    ['sai kênh', { source: frame, origin: 'null', data: { ...ready, channel: 'x' } }],
    ['sai phiên bản', { source: frame, origin: 'null', data: { ...ready, v: 2 } }],
    ['loại lạ', { source: frame, origin: 'null', data: { ...ready, type: 'eval' } }],
    ['mã lỗi lạ', { source: frame, origin: 'null', data: { ...ready, type: 'error', code: 'x' } }],
    ['không phải object', { source: frame, origin: 'null', data: 'ready' }],
  ])('bỏ qua: %s', (_name, event) => {
    expect(
      acceptLoaderMessage(event as Pick<MessageEvent, 'source' | 'origin' | 'data'>, ctx),
    ).toBeNull();
  });

  it('không có iframe thì bỏ qua mọi tin', () => {
    expect(
      acceptLoaderMessage({ source: null, origin: 'null', data: ready }, { ...ctx, frame: null }),
    ).toBeNull();
  });

  it('nonce 128 bit hex, mỗi lần khác nhau', () => {
    const a = createNonce();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(createNonce()).not.toBe(a);
  });

  it('tin gửi đi đúng dạng loader chờ', () => {
    expect(initMessage(NONCE)).toEqual({
      channel: 'studyvault-sandbox',
      v: 1,
      type: 'init',
      nonce: NONCE,
    });
    expect(renderMessage(NONCE, '<p>', 'T')).toMatchObject({
      type: 'render',
      html: '<p>',
      title: 'T',
    });
    expect(loaderUrl(SANDBOX)).toBe(`${SANDBOX}/loader`);
  });

  it.each([
    [SANDBOX, SANDBOX],
    [`${SANDBOX}/`, SANDBOX],
    ['http://localhost:8787', 'http://localhost:8787'],
    ['http://stvsandbox.example', null],
    [`${SANDBOX}/loader`, null],
    [`${SANDBOX}?x=1`, null],
    ['https://user:pw@stvsandbox.example', null],
    ['javascript:alert(1)', null],
    ['không phải url', null],
    ['https://studyvault.daongochuy.qzz.io', null],
    [undefined, null],
  ])('normalizeSandboxOrigin(%s) → %s', (input, expected) => {
    expect(normalizeSandboxOrigin(input, 'https://studyvault.daongochuy.qzz.io')).toBe(expected);
  });
});
