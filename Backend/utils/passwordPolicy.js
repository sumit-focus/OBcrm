// Shared password validation for portal user-chosen passwords (change-password
// and reset-password flows). The admin-generated temporary passwords come from
// utils/portalCredentials.generatePassword which already satisfies this policy.

const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

const PASSWORD_RULES = [
  { test: (value) => value.length >= MIN_LENGTH, message: `at least ${MIN_LENGTH} characters` },
  { test: (value) => value.length <= MAX_LENGTH, message: `no more than ${MAX_LENGTH} characters` },
  { test: (value) => /[A-Za-z]/.test(value), message: 'at least one letter' },
  { test: (value) => /\d/.test(value), message: 'at least one digit' },
];

const validatePortalPassword = (password) => {
  const value = String(password || '');
  const failures = PASSWORD_RULES.filter((rule) => !rule.test(value)).map((rule) => rule.message);

  if (!failures.length) {
    return { valid: true, message: null };
  }

  return {
    valid: false,
    message: `Password must contain ${failures.join(', ')}.`,
  };
};

module.exports = {
  MIN_LENGTH,
  MAX_LENGTH,
  validatePortalPassword,
};
