import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { Badge } from './ui';
import styles from './SelectDropdown.module.css';

export interface DropdownOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  badgeTone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}

interface SelectDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
  compact?: boolean;
  minWidth?: number | string;
  maxMenuWidth?: number;
  width?: number | string;
  style?: React.CSSProperties;
}

export const SelectDropdown: React.FC<SelectDropdownProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select an option…',
  ariaLabel,
  id,
  disabled = false,
  compact = false,
  minWidth,
  maxMenuWidth = 420,
  width,
  style,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 240,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => o.value === value);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const desiredWidth = Math.min(Math.max(rect.width, 220), maxMenuWidth, window.innerWidth - 24);
    const estHeight = Math.min(options.length * 48 + 16, 300);

    let left = rect.left;
    if (left + desiredWidth > window.innerWidth - 12) {
      left = Math.max(12, rect.right - desiredWidth);
    }

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top = spaceBelow < estHeight && rect.top > estHeight
      ? Math.max(12, rect.top - estHeight - 6)
      : rect.bottom + 6;

    setMenuPos({ top, left, width: desiredWidth });
  };

  useLayoutEffect(() => {
    if (open) {
      updatePosition();
      const idx = options.findIndex((o) => o.value === value);
      setHighlightedIdx(idx >= 0 ? idx : 0);
    }
  }, [open, value, options.length]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % Math.max(1, options.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev - 1 + Math.max(1, options.length)) % Math.max(1, options.length));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const chosen = options[highlightedIdx];
      if (chosen) {
        onChange(chosen.value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
  };

  return (
    <div className={styles.wrapper} style={{ width: width ?? '100%', minWidth, ...style }}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`${styles.trigger} ${compact ? styles.triggerCompact : ''} ${open ? styles.triggerOpen : ''}`}
      >
        <span className={styles.triggerContent}>
          {selectedOption ? (
            <>
              <span className={styles.triggerLabel} title={selectedOption.label}>
                {selectedOption.label}
              </span>
              {selectedOption.badge && !compact && (
                <Badge tone={selectedOption.badgeTone ?? 'neutral'}>{selectedOption.badge}</Badge>
              )}
            </>
          ) : (
            <span className={`${styles.triggerLabel} ${styles.placeholder}`}>{placeholder}</span>
          )}
        </span>
        <ChevronDown size={compact ? 14 : 16} className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className={styles.menu}
            style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width }}
          >
            {options.length === 0 ? (
              <div className={styles.empty}>No options available</div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`${styles.option} ${isHighlighted ? styles.optionHighlighted : ''} ${isSelected ? styles.optionSelected : ''}`}
                  >
                    <div className={styles.optionText}>
                      <span className={styles.optionLabel} title={opt.label}>
                        {opt.label}
                      </span>
                      {opt.description && <span className={styles.optionDesc}>{opt.description}</span>}
                    </div>
                    <div className={styles.optionRight}>
                      {opt.badge && <Badge tone={opt.badgeTone ?? 'neutral'}>{opt.badge}</Badge>}
                      {isSelected && <Check size={15} className={styles.checkIcon} />}
                    </div>
                  </button>
                );
              })
            )}
          </div>,
          document.body,
        )}
    </div>
  );
};

export const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onChange}
    className={`${styles.switch} ${checked ? styles.switchOn : ''}`}
  >
    <span className={styles.switchThumb} />
  </button>
);
