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
    as === 'select'
      ? 'form-select'
      : as === 'textarea'
      ? 'form-textarea'
      : 'form-input',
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
        <select
          id={fieldId}
          name={name}
          className={controlClasses}
          required={required}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => {
            const value = typeof opt === 'string' ? opt : opt.value;
            const optLabel = typeof opt === 'string' ? opt : opt.label;
            return (
              <option key={value} value={value}>
                {optLabel}
              </option>
            );
          })}
        </select>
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
