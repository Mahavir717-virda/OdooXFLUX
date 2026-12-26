import { evaluatePassword } from '../utils/passwordValidation';

export default function PasswordStrength({ password = '' }) {
  const { score, label, color } = evaluatePassword(password);

  return (
    <div className="pw-strength" aria-live="polite">
      <div className="pw-strength-header" style={{ marginBottom: 7 }}>
        <span>Password Strength</span>
        <span
          className="pw-strength-label"
          style={{ color: password ? color : '#708076' }}
        >
          {password ? label : 'Very Weak'}
        </span>
      </div>

      <div className="pw-bars" style={{ marginBottom: 0 }} aria-hidden="true">
        {[1, 2, 3, 4, 5].map((level) => (
          <div
            key={level}
            className="pw-bar"
            style={{
              backgroundColor: password && level <= score ? color : '#dce4de',
            }}
          />
        ))}
      </div>
    </div>
  );
}
