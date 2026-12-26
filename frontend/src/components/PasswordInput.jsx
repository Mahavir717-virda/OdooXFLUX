import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordInput({
  label,
  id,
  name,
  value,
  onChange,
  placeholder = 'Enter password',
  error,
  required = false,
  disabled = false,
  autoComplete = 'current-password',
}) {
  const [visible, setVisible] = useState(false);
  const inputId = id || name;

  return (
    <div className="form-field">
      {label && (
        <label className="form-label" htmlFor={inputId}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <div className="password-input-wrap">
        <input
          id={inputId}
          name={name}
          type={visible ? 'text' : 'password'}
          className={`form-input ${error ? 'has-error' : ''}`}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="password-toggle-btn"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          tabIndex={-1}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}
