import React, { useEffect, useRef, useState } from 'react';
import {
  DATE_INPUT_PLACEHOLDER,
  formatIsoToDmy,
  parseDmyToIso,
} from '../../utils/dateInputFormat';

export type DateInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> & {
  /** ISO `YYYY-MM-DD` or empty string */
  value?: string;
  /**
   * Fires with a synthetic event whose `target.value` is ISO `YYYY-MM-DD`
   * (or `''`), so existing `type="date"` handlers keep working.
   */
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Hide the calendar button (text-only). Default false. */
  hideCalendar?: boolean;
};

function makeSyntheticChange(
  el: HTMLInputElement,
  iso: string,
): React.ChangeEvent<HTMLInputElement> {
  return {
    target: { ...el, value: iso },
    currentTarget: { ...el, value: iso },
  } as React.ChangeEvent<HTMLInputElement>;
}

function CalendarIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function openNativePicker(el: HTMLInputElement | null) {
  if (!el) return;
  try {
    if (typeof el.showPicker === 'function') {
      el.showPicker();
      return;
    }
  } catch {
    // showPicker can throw if not triggered by a user gesture or unsupported
  }
  el.focus();
  el.click();
}

/**
 * Date field: users type/see D/M/Y, and can open a native calendar picker.
 * Emits ISO YYYY-MM-DD for storage/API compatibility.
 */
export const DateInput = React.forwardRef<HTMLInputElement, DateInputProps>(
  function DateInput(
    {
      value = '',
      onChange,
      onBlur,
      min,
      max,
      placeholder,
      className,
      style,
      disabled,
      readOnly,
      hideCalendar = false,
      ...rest
    },
    ref,
  ) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const pickerRef = useRef<HTMLInputElement | null>(null);
    const [text, setText] = useState(() => formatIsoToDmy(value));

    // Sync display from the ISO value, but don't clobber text the user is still fixing.
    useEffect(() => {
      setText((prev) => ((parseDmyToIso(prev) ?? '') === value ? prev : formatIsoToDmy(value)));
    }, [value]);

    const setRefs = (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };

    const emit = (iso: string) => {
      const el = inputRef.current;
      if (!onChange || !el) return;
      onChange(makeSyntheticChange(el, iso));
    };

    const clampToMinMax = (iso: string): string => {
      if (min && typeof min === 'string' && iso < min) return min;
      if (max && typeof max === 'string' && iso > max) return max;
      return iso;
    };

    const applyIso = (iso: string) => {
      const clamped = iso ? clampToMinMax(iso) : '';
      setText(clamped ? formatIsoToDmy(clamped) : '');
      emit(clamped);
    };

    const showPickerButton = !hideCalendar && !disabled && !readOnly;

    return (
      <div
        style={{ position: 'relative', display: 'block', width: '100%' }}
        className="proptii-date-input"
      >
        <input
          {...rest}
          ref={setRefs}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          readOnly={readOnly}
          placeholder={placeholder ?? DATE_INPUT_PLACEHOLDER}
          value={text}
          className={className}
          style={{
            ...style,
            ...(showPickerButton
              ? { paddingRight: '2.25rem', boxSizing: 'border-box', width: '100%' }
              : { width: '100%', boxSizing: 'border-box' }),
          }}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            if (!next.trim()) {
              emit('');
              return;
            }
            const iso = parseDmyToIso(next);
            if (iso) emit(clampToMinMax(iso));
          }}
          onBlur={(e) => {
            const trimmed = text.trim();
            if (!trimmed) {
              setText('');
              emit('');
            } else {
              const iso = parseDmyToIso(trimmed);
              if (iso) {
                const clamped = clampToMinMax(iso);
                setText(formatIsoToDmy(clamped));
                if (clamped !== value) emit(clamped);
              } else {
                emit('');
              }
            }
            onBlur?.(e);
          }}
        />

        {showPickerButton && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Open calendar"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => openNativePicker(pickerRef.current)}
            style={{
              position: 'absolute',
              right: 6,
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              padding: 0,
              border: 'none',
              borderRadius: 6,
              background: 'transparent',
              color: '#64748b',
              cursor: 'pointer',
            }}
          >
            <CalendarIcon />
          </button>
        )}

        {/* Native calendar — visually hidden, opened via showPicker() */}
        <input
          ref={pickerRef}
          type="date"
          value={value || ''}
          min={typeof min === 'string' ? min : undefined}
          max={typeof max === 'string' ? max : undefined}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => applyIso(e.target.value)}
          style={{
            position: 'absolute',
            opacity: 0,
            width: 1,
            height: 1,
            padding: 0,
            margin: 0,
            border: 0,
            overflow: 'hidden',
            clip: 'rect(0 0 0 0)',
            pointerEvents: 'none',
          }}
        />
      </div>
    );
  },
);

export default DateInput;
