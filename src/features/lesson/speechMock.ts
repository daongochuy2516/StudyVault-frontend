import { vi, type Mock } from 'vitest';

/*
  speechSynthesis giả cho test (jsdom không có Web Speech API). install() gắn vào window, trả về
  bộ điều khiển: danh sách utterance đã speak, finish() bắn onend của câu đang đọc, fail() bắn
  onerror. uninstall() gỡ ra.
*/

export interface FakeUtterance {
  text: string;
  lang: string;
  rate: number;
  voice: SpeechSynthesisVoice | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

export interface FakeSpeech {
  spoken: FakeUtterance[];
  voices: SpeechSynthesisVoice[];
  synth: {
    speak: Mock<(u: FakeUtterance) => void>;
    cancel: Mock<() => void>;
    pause: Mock<() => void>;
    resume: Mock<() => void>;
    getVoices: () => SpeechSynthesisVoice[];
    addEventListener: (type: string, cb: () => void) => void;
    removeEventListener: (type: string, cb: () => void) => void;
  };
  /** Câu đang đọc (utterance cuối cùng đã speak). */
  last: () => FakeUtterance | undefined;
  finish: () => void;
  fail: (error: string) => void;
  setVoices: (voices: SpeechSynthesisVoice[]) => void;
}

export function makeVoice(lang: string, name = lang): SpeechSynthesisVoice {
  return { lang, name, localService: true, default: false, voiceURI: name } as SpeechSynthesisVoice;
}

export function installFakeSpeech(
  voices: SpeechSynthesisVoice[] = [makeVoice('vi-VN')],
): FakeSpeech {
  const spoken: FakeUtterance[] = [];
  const listeners = new Set<() => void>();
  const state = { voices };
  class Utterance implements FakeUtterance {
    text: string;
    lang = '';
    rate = 1;
    voice: SpeechSynthesisVoice | null = null;
    onend: (() => void) | null = null;
    onerror: ((e: { error: string }) => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  const synth = {
    speak: vi.fn<(u: FakeUtterance) => void>((u) => {
      spoken.push(u);
    }),
    cancel: vi.fn<() => void>(),
    pause: vi.fn<() => void>(),
    resume: vi.fn<() => void>(),
    getVoices: () => state.voices,
    addEventListener: (_type: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_type: string, cb: () => void) => listeners.delete(cb),
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    value: Utterance,
    configurable: true,
    writable: true,
  });
  return {
    spoken,
    voices,
    synth,
    last: () => spoken[spoken.length - 1],
    finish: () => spoken[spoken.length - 1]?.onend?.(),
    fail: (error) => spoken[spoken.length - 1]?.onerror?.({ error }),
    setVoices: (next) => {
      state.voices = next;
      for (const l of listeners) l();
    },
  };
}

export function uninstallFakeSpeech() {
  delete (window as { speechSynthesis?: unknown }).speechSynthesis;
  delete (window as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
}
