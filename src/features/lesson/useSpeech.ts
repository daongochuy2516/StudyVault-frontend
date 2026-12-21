import { useCallback, useEffect, useRef, useState } from 'react';
import { pickVoice } from './speech';

/*
  Đọc to bằng Web Speech API (speechSynthesis). Đọc lần lượt từng câu (một utterance mỗi câu):
  tô được câu đang đọc, đổi tốc độ giữa chừng, tránh lỗi Chrome dừng ngang utterance dài.
  Dừng hẳn khi rời trang (unmount) hoặc khi tab bị ẩn (visibilitychange), vì một số trình duyệt
  đọc tiếp trong nền mà người dùng không dừng được. Dừng giữa chừng (dừng tay, ẩn tab, lỗi máy
  đọc) nhớ câu đang đọc ở `stoppedAt` để giao diện cho "Đọc tiếp" từ đó (start lại hàng đợi:
  sau cancel() không còn gì để resume()).
*/

export type SpeechStatus = 'idle' | 'playing' | 'paused';

/** Trình duyệt có Web Speech API (đọc to) không. Không có thì ẩn nút. */
export function speechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export interface UseSpeechResult {
  supported: boolean;
  status: SpeechStatus;
  /** Câu đang đọc (chỉ số trong hàng đợi), -1 khi không đọc. */
  index: number;
  /** Máy không có giọng tiếng Việt: vẫn đọc bằng giọng mặc định, giao diện báo cho biết. */
  noVietnameseVoice: boolean;
  /** Đã đọc hết hàng đợi (không phải do dừng tay). */
  ended: boolean;
  /** Câu đang đọc lúc bị dừng giữa chừng (dừng tay, ẩn tab, lỗi); -1 nếu không. */
  stoppedAt: number;
  start: (texts: readonly string[], from?: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

export function useSpeech(rate: number): UseSpeechResult {
  const supported = speechSupported();
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [index, setIndex] = useState(-1);
  const [ended, setEnded] = useState(false);
  const [stoppedAt, setStoppedAt] = useState(-1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    supported ? window.speechSynthesis.getVoices() : [],
  );
  const queue = useRef<readonly string[]>([]);
  const indexRef = useRef(-1);
  // Mỗi lần bắt đầu / dừng / đổi tốc độ tăng token: sự kiện của utterance cũ bị bỏ qua.
  const token = useRef(0);
  const rateRef = useRef(rate);
  const statusRef = useRef<SpeechStatus>('idle');
  // Đổi tốc độ lúc đang tạm dừng: chỉ ghi nhận, đọc lại câu hiện tại khi bấm đọc tiếp.
  const rateDirty = useRef(false);
  const setStatusNow = useCallback((next: SpeechStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);
  const voicesRef = useRef(voices);
  useEffect(() => {
    voicesRef.current = voices;
  }, [voices]);

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const update = () => setVoices(synth.getVoices());
    synth.addEventListener?.('voiceschanged', update);
    return () => synth.removeEventListener?.('voiceschanged', update);
  }, [supported]);

  const speakAt = useCallback(
    function speak(i: number) {
      if (!supported) return;
      const synth = window.speechSynthesis;
      const text = queue.current[i];
      if (text === undefined) {
        token.current++;
        indexRef.current = -1;
        rateDirty.current = false;
        setIndex(-1);
        setStoppedAt(-1);
        setStatusNow('idle');
        setEnded(true);
        return;
      }
      const my = token.current;
      const u = new window.SpeechSynthesisUtterance(text);
      u.lang = 'vi-VN';
      const voice = pickVoice(voicesRef.current);
      if (voice) u.voice = voice;
      u.rate = rateRef.current;
      u.onend = () => {
        if (token.current === my) speak(i + 1);
      };
      u.onerror = (e: SpeechSynthesisErrorEvent) => {
        if (token.current !== my) return;
        // interrupted / canceled: do chính ta gọi cancel(); lỗi khác thì dừng hẳn.
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        token.current++;
        indexRef.current = -1;
        rateDirty.current = false;
        setIndex(-1);
        setStoppedAt(i);
        setStatusNow('idle');
      };
      indexRef.current = i;
      setIndex(i);
      setStatusNow('playing');
      synth.speak(u);
    },
    [supported, setStatusNow],
  );

  const stop = useCallback(() => {
    if (!supported) return;
    token.current++;
    window.speechSynthesis.cancel();
    const at = indexRef.current;
    indexRef.current = -1;
    rateDirty.current = false;
    setIndex(-1);
    if (at >= 0) setStoppedAt(at);
    setStatusNow('idle');
    setEnded(false);
  }, [supported, setStatusNow]);

  const start = useCallback(
    (texts: readonly string[], from = 0) => {
      if (!supported) return;
      token.current++;
      window.speechSynthesis.cancel();
      // Chrome giữ trạng thái tạm dừng qua cancel(): utterance mới sẽ không phát nếu không resume.
      window.speechSynthesis.resume();
      queue.current = texts;
      rateDirty.current = false;
      setEnded(false);
      setStoppedAt(-1);
      speakAt(Math.max(0, Math.min(from, texts.length)));
    },
    [supported, speakAt],
  );

  const pause = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.pause();
    if (statusRef.current === 'playing') setStatusNow('paused');
  }, [supported, setStatusNow]);

  const resume = useCallback(() => {
    if (!supported || statusRef.current !== 'paused') return;
    const synth = window.speechSynthesis;
    if (rateDirty.current && indexRef.current >= 0) {
      // Tốc độ đã đổi lúc tạm dừng: đọc lại câu hiện tại với tốc độ mới.
      rateDirty.current = false;
      token.current++;
      synth.cancel();
      synth.resume();
      speakAt(indexRef.current);
      return;
    }
    synth.resume();
    setStatusNow('playing');
  }, [supported, speakAt, setStatusNow]);

  // Đổi tốc độ khi đang đọc: đọc lại câu hiện tại với tốc độ mới. Đang tạm dừng thì chưa đọc
  // (cancel + speak sẽ báo 'playing' trong khi Chrome vẫn giữ tạm dừng: nút Pause mà không có
  // tiếng); áp tốc độ mới lúc đọc tiếp.
  useEffect(() => {
    if (rateRef.current === rate) return;
    rateRef.current = rate;
    if (!supported || indexRef.current < 0) return;
    if (statusRef.current === 'paused') {
      rateDirty.current = true;
      return;
    }
    token.current++;
    window.speechSynthesis.cancel();
    speakAt(indexRef.current);
  }, [rate, supported, speakAt]);

  // Ẩn tab → dừng; rời trang → dừng.
  useEffect(() => {
    if (!supported) return;
    const tokens = token;
    const synth = window.speechSynthesis;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && indexRef.current >= 0) stop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      tokens.current++;
      synth.cancel();
    };
  }, [supported, stop]);

  return {
    supported,
    status,
    index,
    noVietnameseVoice: supported && voices.length > 0 && pickVoice(voices) === null,
    ended,
    stoppedAt,
    start,
    pause,
    resume,
    stop,
  };
}
