import { Check, ChevronDown } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../i18n/t';
import { cx } from './cx';
import { Modal } from './Modal';
import { DESKTOP_QUERY, useMediaQuery } from './useMediaQuery';
import { ScrollArea } from './ScrollArea';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string> {
  options: readonly SelectOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  /** Tên của ô khi không nằm trong Field; cũng là tiêu đề bottom sheet trên mobile. */
  label?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  required?: boolean;
  className?: string;
}

const MENU_MAX_HEIGHT = 288;
const OPTION_ESTIMATE = 44;
const GAP = 4;
const VIEWPORT_MARGIN = 8;
const TYPEAHEAD_RESET_MS = 500;

interface PopoverPosition {
  style: CSSProperties;
  side: 'top' | 'bottom';
}

/** Bỏ dấu để gõ "d" tìm được "Đề cương", gõ "o" tìm được "Ôn tập". */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function computePosition(trigger: DOMRect, optionCount: number): PopoverPosition {
  const below = window.innerHeight - trigger.bottom - GAP - VIEWPORT_MARGIN;
  const above = trigger.top - GAP - VIEWPORT_MARGIN;
  const wanted = Math.min(MENU_MAX_HEIGHT, optionCount * OPTION_ESTIMATE + 8);
  // Chỉ lật lên trên khi bên dưới không đủ chỗ VÀ bên trên rộng hơn; không thì giữ hướng quen.
  const side = wanted > below && above > below ? 'top' : 'bottom';
  const maxHeight = Math.max(120, Math.min(MENU_MAX_HEIGHT, side === 'bottom' ? below : above));
  const base: CSSProperties = { left: trigger.left, width: trigger.width, maxHeight };
  return side === 'bottom'
    ? { side, style: { ...base, top: trigger.bottom + GAP } }
    : { side, style: { ...base, bottom: window.innerHeight - trigger.top + GAP } };
}

/**
 * Ô chọn tự vẽ theo mẫu "select-only combobox" của WAI-ARIA APG: focus luôn nằm ở ô combobox,
 * mục đang trỏ báo bằng aria-activedescendant. Trên mobile mở thành bottom sheet (Modal) cho dễ
 * chạm; khi đó focus chuyển vào listbox trong sheet.
 */
export function Select<T extends string>({
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  id,
  label,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  required,
  className,
}: SelectProps<T>) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const listId = `${triggerId}-listbox`;
  const optionId = (index: number) => `${listId}-${index}`;

  const isDesktop = useMediaQuery(DESKTOP_QUERY, true);
  const sheet = !isDesktop;

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typeahead = useRef({ buffer: '', timer: 0 });

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = options[selectedIndex];

  const enabledIndexes = options.flatMap((option, index) => (option.disabled ? [] : [index]));
  const firstEnabled = enabledIndexes[0] ?? -1;
  const lastEnabled = enabledIndexes[enabledIndexes.length - 1] ?? -1;

  function step(from: number, direction: 1 | -1): number {
    for (let i = from + direction; i >= 0 && i < options.length; i += direction) {
      if (!options[i]?.disabled) return i;
    }
    return from;
  }

  function openList(initial: 'selected' | 'first' | 'last') {
    if (disabled) return;
    let index = initial === 'first' ? firstEnabled : initial === 'last' ? lastEnabled : -1;
    if (initial === 'selected') {
      index =
        selectedIndex >= 0 && !options[selectedIndex]?.disabled ? selectedIndex : firstEnabled;
    }
    setActive(index);
    setOpen(true);
  }

  function close() {
    setOpen(false);
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    if (option.value !== value) onChange(option.value);
    close();
  }

  function findByTypeahead(char: string): number {
    const state = typeahead.current;
    window.clearTimeout(state.timer);
    state.buffer += fold(char);
    state.timer = window.setTimeout(() => {
      state.buffer = '';
    }, TYPEAHEAD_RESET_MS);

    // Gõ lặp một chữ ("a", "a", "a") thì xoay vòng các mục cùng chữ đầu, như select gốc.
    const buffer = state.buffer;
    const repeated = buffer.split('').every((c) => c === buffer[0]);
    const needle = repeated ? buffer.slice(0, 1) : buffer;
    const from = repeated || buffer.length === 1 ? active + 1 : Math.max(active, 0);
    for (let offset = 0; offset < options.length; offset++) {
      const index = (from + offset) % options.length;
      const option = options[index];
      if (option && !option.disabled && fold(option.label).startsWith(needle)) return index;
    }
    return -1;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (disabled) return;
    const { key } = event;
    const printable = key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
    const typing = typeahead.current.buffer !== '';

    if (!open) {
      if (key === 'ArrowDown' || key === 'Enter' || key === ' ') {
        event.preventDefault();
        openList('selected');
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        openList(selectedIndex >= 0 ? 'selected' : 'last');
      } else if (key === 'Home' || key === 'End') {
        event.preventDefault();
        openList(key === 'Home' ? 'first' : 'last');
      } else if (printable) {
        const match = findByTypeahead(key);
        openList('selected');
        if (match >= 0) setActive(match);
      }
      return;
    }

    switch (key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive((current) => (current < 0 ? firstEnabled : step(current, 1)));
        return;
      case 'ArrowUp':
        event.preventDefault();
        setActive((current) => (current < 0 ? lastEnabled : step(current, -1)));
        return;
      case 'Home':
        event.preventDefault();
        setActive(firstEnabled);
        return;
      case 'End':
        event.preventDefault();
        setActive(lastEnabled);
        return;
      case 'Enter':
        event.preventDefault();
        choose(active);
        return;
      case 'Escape':
        event.preventDefault();
        // Chặn lan lên document để Modal chứa ô chọn này không đóng theo.
        event.stopPropagation();
        close();
        return;
      case 'Tab':
        close();
        return;
      default:
        break;
    }

    if (key === ' ' && !typing) {
      event.preventDefault();
      choose(active);
    } else if (printable) {
      event.preventDefault();
      const match = findByTypeahead(key);
      if (match >= 0) setActive(match);
    }
  }

  // Đặt popover theo ô combobox; tính lại khi cuộn / đổi cỡ để không trôi khỏi ô.
  useLayoutEffect(() => {
    if (!open || sheet) return;
    const update = () => {
      const trigger = triggerRef.current;
      if (trigger) setPosition(computePosition(trigger.getBoundingClientRect(), options.length));
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, sheet, options.length]);

  // Bấm ra ngoài thì đóng. Dùng pointerdown để đóng trước khi phần tử khác kịp nhận click.
  useEffect(() => {
    if (!open || sheet) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, sheet]);

  useEffect(() => {
    if (!open || active < 0) return;
    // scrollIntoView không có trong jsdom nên gọi tuỳ chọn.
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, listId]);

  useEffect(() => () => window.clearTimeout(typeahead.current.timer), []);

  const listbox = (
    <div
      ref={listRef}
      id={listId}
      role="listbox"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      tabIndex={sheet ? 0 : undefined}
      aria-activedescendant={sheet && active >= 0 ? optionId(active) : undefined}
      onKeyDown={sheet ? handleKeyDown : undefined}
      // Giữ focus ở ô combobox khi bấm vào danh sách (popover nằm ngoài cây DOM của ô).
      onMouseDown={sheet ? undefined : (event) => event.preventDefault()}
      className={cx('flex flex-col gap-0.5 outline-none', sheet ? null : 'p-1')}
    >
      {options.length === 0 && (
        <div className="px-3 py-2 text-sm text-muted">{t('ui.select.empty')}</div>
      )}
      {options.map((option, index) => {
        const isSelected = index === selectedIndex;
        const isActive = index === active;
        return (
          // Bàn phím xử lý ở combobox / listbox theo mẫu APG, mục con chỉ cần chuột.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <div
            key={option.value}
            id={optionId(index)}
            role="option"
            tabIndex={-1}
            aria-selected={isSelected}
            aria-disabled={option.disabled || undefined}
            onPointerMove={() => {
              if (!option.disabled && !isActive) setActive(index);
            }}
            onClick={() => choose(index)}
            className={cx(
              'flex min-h-11 cursor-pointer items-start gap-2 rounded-lg px-3 py-2.5 text-base sm:min-h-9 sm:py-2 sm:text-sm',
              isActive ? 'bg-surface-2' : null,
              option.disabled ? 'cursor-not-allowed opacity-50' : null,
            )}
          >
            <span className="min-w-0 flex-1">
              <span className={cx('block', isSelected ? 'font-medium text-text' : 'text-text')}>
                {option.label}
              </span>
              {option.description && (
                <span className="block text-xs text-muted">{option.description}</span>
              )}
            </span>
            <Check
              className={cx('mt-0.5 size-4 shrink-0 text-accent', isSelected ? null : 'invisible')}
              aria-hidden="true"
            />
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <div
        ref={triggerRef}
        id={triggerId}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={!sheet && open && active >= 0 ? optionId(active) : undefined}
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        aria-disabled={disabled || undefined}
        onClick={() => (open ? close() : openList('selected'))}
        onKeyDown={sheet && open ? undefined : handleKeyDown}
        className={cx(
          'flex h-11 w-full cursor-pointer select-none items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 text-left text-base transition-colors hover:border-muted aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-danger sm:h-(--control-h) sm:text-sm',
          className,
        )}
      >
        <span className={cx('truncate', selected ? 'text-text' : 'text-muted')}>
          {selected?.label ?? placeholder ?? t('ui.select.placeholder')}
        </span>
        <ChevronDown
          className={cx(
            'size-4 shrink-0 text-muted transition-transform',
            open ? 'rotate-180' : null,
          )}
          aria-hidden="true"
        />
      </div>

      {sheet ? (
        <Modal
          open={open}
          onClose={close}
          title={label ?? placeholder ?? t('ui.select.placeholder')}
          size="sm"
          initialFocusRef={listRef}
        >
          {listbox}
        </Modal>
      ) : (
        open &&
        position &&
        createPortal(
          <div
            data-side={position.side}
            style={position.style}
            className="sv-popover fixed z-[60] flex flex-col overflow-hidden rounded-xl border border-border bg-surface text-text shadow-lg"
          >
            <ScrollArea
              rootClassName="flex min-h-0 flex-1 flex-col"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
            >
              {listbox}
            </ScrollArea>
          </div>,
          document.body,
        )
      )}
    </>
  );
}
