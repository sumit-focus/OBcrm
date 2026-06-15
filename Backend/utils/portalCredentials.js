// Utilities for generating portal usernames and one-time passwords for the
// student / agent portal. Username is derived from the subject's name and is
// collision-resolved against existing PortalCredential records (scoped by
// companyId + subjectType). Password is a strong, human-readable random string
// that omits visually ambiguous characters (0/O/1/l/I/o) so admins can read the
// generated credentials aloud over the phone if email delivery fails.

const crypto = require('crypto');

// Lowercase + strip diacritics + remove anything that is not a letter or digit
// (dots are preserved separately as separators).
const slugifyPart = (value) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20);

const buildBaseUsername = (fullName = '') => {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .map(slugifyPart)
    .filter(Boolean);

  if (parts.length === 0) {
    return 'student';
  }

  if (parts.length === 1) {
    return parts[0];
  }

  return `${parts[0]}.${parts[parts.length - 1]}`;
};

// Resolves an unused username inside the (companyId, subjectType) scope.
// `existsFn(candidate)` should return a Promise<boolean>. We try the base
// username first, then append `.2`, `.3`, ... and finally a 4-digit suffix
// after 50 attempts so we never spin forever even if the directory is large.
const generateUniqueUsername = async ({ fullName, existsFn }) => {
  const base = buildBaseUsername(fullName);
  let candidate = base;
  let suffix = 1;

  while (await existsFn(candidate)) {
    suffix += 1;
    candidate = suffix <= 50 ? `${base}.${suffix}` : `${base}.${crypto.randomInt(1000, 10000)}`;
    if (suffix > 1000) {
      throw new Error('Could not allocate a unique portal username after 1000 attempts');
    }
  }

  return candidate;
};

// Alphabet excludes 0/O/o, 1/l/I and avoids the visually noisy characters that
// users misread. Symbols are limited to the safe set that survives shells and
// email clients without escaping.
const PASSWORD_ALPHABET = {
  upper: 'ABCDEFGHJKMNPQRSTUVWXYZ',
  lower: 'abcdefghjkmnpqrstuvwxyz',
  digit: '23456789',
  symbol: '!@#$%&*?',
};

const pickFrom = (alphabet) => alphabet[crypto.randomInt(0, alphabet.length)];

const generatePassword = (length = 12) => {
  const minLength = Math.max(length, 10);
  const required = [
    pickFrom(PASSWORD_ALPHABET.upper),
    pickFrom(PASSWORD_ALPHABET.lower),
    pickFrom(PASSWORD_ALPHABET.digit),
    pickFrom(PASSWORD_ALPHABET.symbol),
  ];

  const pool =
    PASSWORD_ALPHABET.upper +
    PASSWORD_ALPHABET.lower +
    PASSWORD_ALPHABET.digit +
    PASSWORD_ALPHABET.symbol;

  const remaining = Array.from({ length: minLength - required.length }, () => pickFrom(pool));
  const chars = [...required, ...remaining];

  // Fisher-Yates shuffle using crypto.randomInt so the required-class characters
  // are not always in the same prefix positions.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
};

module.exports = {
  buildBaseUsername,
  generateUniqueUsername,
  generatePassword,
};
