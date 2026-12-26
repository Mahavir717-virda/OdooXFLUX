import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

function CustomSelect({
  id,
  name,
  options = [],
  placeholder = '',
  value,
  onChange,
  disabled = false,
  hasError = false,
  required = false,
  'aria-label': ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 180, ready: false });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const normalized = useMemo(() => {
    const list = [];
    if (placeholder) {
      list.push({ value: '', label: placeholder, isPlaceholder: true });
    }
    for (const opt of options) {
      if (typeof opt === 'string') {
        list.push({ value: opt, label: opt });
      } else if (opt && typeof opt === 'object') {
        list.push({
          value: opt.value ?? '',
          label: opt.label ?? String(opt.value ?? ''),
          disabled: Boolean(opt.disabled),
        });
      }
    }
    return list;
  }, [options, placeholder]);

  const currentValue = value === undefined || value === null ? '' : String(value);
  const selected = normalized.find((o) => String(o.value) === currentValue);
  const displayLabel = selected ? selected.label : placeholder || 'Select...';
  const isMuted = !selected || selected.isPlaceholder || currentValue === '';

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuRect = menuRef.current.getBoundingClientRect();
    const gap = 6;
    const pad = 8;

    let top = rect.bottom + gap;
    if (top + menuRect.height > window.innerHeight - pad && rect.top - gap - menuRect.height > pad) {
      top = rect.top - gap - menuRect.height;
    }

    const width = Math.max(rect.width, 160);
    let left = rect.left;
    if (left + width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - width - pad);
    }

    setCoords({ top, left, width, ready: true });
  }, [open, normalized.length]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const handleScroll = (e) => {
      // Allow scrolling inside the dropdown list itself
      if (menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const handleResize = () => setOpen(false);

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

  const selectOption = (opt) => {
    if (opt.disabled) return;
    setOpen(false);
    if (onChange) {
      onChange({ target: { name, id, value: String(opt.value) } });
    }
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        const idx = normalized.findIndex((o) => String(o.value) === currentValue);
        setActiveIndex(idx >= 0 ? idx : 0);
        setCoords((p) => ({ ...p, ready: false }));
        setOpen(true);
      } else {
        setActiveIndex((prev) => Math.min(normalized.length - 1, prev + 1));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) {
        setActiveIndex((prev) => Math.max(0, prev - 1));
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      if (!open) {
        e.preventDefault();
        const idx = normalized.findIndex((o) => String(o.value) === currentValue);
        setActiveIndex(idx >= 0 ? idx : 0);
        setCoords((p) => ({ ...p, ready: false }));
        setOpen(true);
      } else if (e.key === 'Enter' && normalized[activeIndex]) {
        e.preventDefault();
        selectOption(normalized[activeIndex]);
        triggerRef.current?.focus();
      }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-required={required}
        aria-label={ariaLabel}
        className={`custom-select-trigger${open ? ' is-open' : ''}${hasError ? ' has-error' : ''}${isMuted ? ' is-placeholder' : ''}`}
        onClick={() => {
          if (disabled) return;
          if (!open) {
            const idx = normalized.findIndex((o) => String(o.value) === currentValue);
            setActiveIndex(idx >= 0 ? idx : 0);
            setCoords((p) => ({ ...p, ready: false }));
          }
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="custom-select-value">{displayLabel}</span>
        <ChevronDown size={16} className={`custom-select-chevron${open ? ' is-open' : ''}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className="custom-select-menu"
            style={{
              top: coords.top,
              left: coords.left,
              width: coords.width,
              visibility: coords.ready ? 'visible' : 'hidden',
            }}
          >
            {normalized.length === 0 ? (
              <div className="custom-select-empty">No options available</div>
            ) : (
              normalized.map((opt, idx) => {
                const isSelected = String(opt.value) === currentValue;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    className={`custom-select-option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}${opt.isPlaceholder ? ' is-placeholder' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectOption(opt)}
                  >
                    <span className="custom-select-option-label">{opt.label}</span>
                    {isSelected && <Check size={15} className="custom-select-check" />}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </>
  );
}

export default function InputField({
  label,
  id,
  name,
  type = 'text',
  as = 'input',
  options = [],
  placeholder = '',
  helperText,
  error,
  required = false,
  fullWidth = false,
  className = '',
  ...props
}) {
  const fieldId = id || name;
  const controlClasses = [
    as === 'textarea' ? 'form-textarea' : 'form-input',
    error ? 'has-error' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={`form-field ${fullWidth ? 'form-field-full' : ''} ${className}`}
    >
      {label && (
        <label className="form-label" htmlFor={fieldId}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}

      {as === 'select' ? (
        <CustomSelect
          id={fieldId}
          name={name}
          options={options}
          placeholder={placeholder}
          value={props.value}
          onChange={props.onChange}
          disabled={props.disabled}
          hasError={Boolean(error)}
          required={required}
          aria-label={props['aria-label'] || label}
        />
      ) : as === 'textarea' ? (
        <textarea
          id={fieldId}
          name={name}
          className={controlClasses}
          placeholder={placeholder}
          required={required}
          {...props}
        />
      ) : (
        <input
          id={fieldId}
          name={name}
          type={type}
          className={controlClasses}
          placeholder={placeholder}
          required={required}
          {...props}
        />
      )}

      {error ? (
        <span className="form-error">{error}</span>
      ) : (
        helperText && <span className="form-helper">{helperText}</span>
      )}
    </div>
  );
}
