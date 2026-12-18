import React, { useEffect, useRef, useState } from 'react';
import { IconButton, InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import {
  DATE_INPUT_PLACEHOLDER,
  formatIsoToDmy,
  parseDmyToIso,
} from '../../utils/dateInputFormat';

export type DmyTextFieldProps = Omit<
  TextFieldProps,
  'type' | 'value' | 'onChange' | 'variant'
> & {
  /** ISO `YYYY-MM-DD` or empty string */
  value?: string;
  /** Called with a synthetic event whose `target.value` is ISO `YYYY-MM-DD` (or `''`). */
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** ISO lower bound (inclusive) */
  min?: string;
  /** ISO upper bound (inclusive) */
  max?: string;
  variant?: TextFieldProps['variant'];
  /** Underlying MUI field component (e.g. a `styled(TextField)`). Defaults to `TextField`. */
  Component?: React.ElementType;
  /** Hide the calendar button (text-only). Default false. */
  hideCalendar?: boolean;
};

function CalendarGlyph() {
  return (
    <svg
      width="18"
      height="18"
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
    // unsupported / blocked
  }
  el.focus();
  el.click();
}

/**
 * MUI text field that shows/accepts D/M/Y, with a native calendar picker button,
 * while emitting ISO `YYYY-MM-DD`.
 */
export const DmyTextField: React.FC<DmyTextFieldProps> = ({
  value = '',
  onChange,
  onBlur,
  min,
  max,
  placeholder,
  id,
  name,
  inputProps,
  InputProps,
  Component = TextField,
  hideCalendar = false,
  disabled,
  ...rest
}) => {
  const pickerRef = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState(() => formatIsoToDmy(value));

  useEffect(() => {
    setText((prev) => ((parseDmyToIso(prev) ?? '') === value ? prev : formatIsoToDmy(value)));
  }, [value]);

  const emit = (iso: string) => {
    if (!onChange) return;
    const target = { id, name, value: iso } as unknown as HTMLInputElement;
    onChange({ target, currentTarget: target } as React.ChangeEvent<HTMLInputElement>);
  };

  const clamp = (iso: string): string => {
    if (min && iso < min) return min;
    if (max && iso > max) return max;
    return iso;
  };

  const applyIso = (iso: string) => {
    const clamped = iso ? clamp(iso) : '';
    setText(clamped ? formatIsoToDmy(clamped) : '');
    emit(clamped);
  };

  const showPickerButton = !hideCalendar && !disabled;

  return (
    <>
      <Component
        {...rest}
        id={id}
        name={name}
        type="text"
        value={text}
        disabled={disabled}
        placeholder={placeholder ?? DATE_INPUT_PLACEHOLDER}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const next = e.target.value;
          setText(next);
          if (!next.trim()) {
            emit('');
            return;
          }
          const iso = parseDmyToIso(next);
          if (iso) emit(clamp(iso));
        }}
        onBlur={(e: React.FocusEvent<HTMLInputElement>) => {
          const trimmed = text.trim();
          if (!trimmed) {
            setText('');
            emit('');
          } else {
            const iso = parseDmyToIso(trimmed);
            if (iso) {
              const clamped = clamp(iso);
              setText(formatIsoToDmy(clamped));
              if (clamped !== value) emit(clamped);
            } else {
              emit('');
            }
          }
          onBlur?.(e as React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>);
        }}
        inputProps={{
          inputMode: 'numeric',
          autoComplete: 'off',
          ...inputProps,
        }}
        InputProps={{
          ...InputProps,
          endAdornment: showPickerButton ? (
            <InputAdornment position="end">
              {InputProps?.endAdornment}
              <IconButton
                type="button"
                edge="end"
                size="small"
                aria-label="Open calendar"
                disabled={disabled}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => openNativePicker(pickerRef.current)}
              >
                <CalendarGlyph />
              </IconButton>
            </InputAdornment>
          ) : (
            InputProps?.endAdornment
          ),
        }}
      />

      <input
        ref={pickerRef}
        type="date"
        value={value || ''}
        min={min}
        max={max}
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
    </>
  );
};

export default DmyTextField;
