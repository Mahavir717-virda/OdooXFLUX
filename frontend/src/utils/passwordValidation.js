export const PASSWORD_RULES = [
  {
    id: 'length',
    label: 'At least 8 characters',
    test: (pw) => pw.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'At least one uppercase letter (A-Z)',
    test: (pw) => /[A-Z]/.test(pw),
  },
  {
    id: 'lowercase',
    label: 'At least one lowercase letter (a-z)',
    test: (pw) => /[a-z]/.test(pw),
  },
  {
    id: 'number',
    label: 'At least one number (0-9)',
    test: (pw) => /[0-9]/.test(pw),
  },
  {
    id: 'special',
    label: 'At least one special character (!@#$%^&*)',
    test: (pw) => /[!@#$%^&*]/.test(pw),
  },
];

export function evaluatePassword(password = '') {
  const results = PASSWORD_RULES.map((rule) => ({
    ...rule,
    passed: rule.test(password),
  }));
  const score = results.filter((rule) => rule.passed).length;

  let label = 'Very Weak';
  let color = '#c0392b';

  if (score === 2) {
    label = 'Weak';
    color = '#d97706';
  } else if (score === 3) {
    label = 'Medium';
    color = '#ca8a04';
  } else if (score === 4) {
    label = 'Strong';
    color = '#1b7a46';
  } else if (score === 5) {
    label = 'Very Strong';
    color = '#115e34';
  }

  return {
    results,
    score,
    label,
    color,
    isStrongEnough: score === 5,
  };
}
