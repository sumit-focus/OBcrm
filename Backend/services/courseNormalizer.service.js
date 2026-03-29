const { URL } = require('url');

const normalizeWhitespace = (value = '') =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

const unique = (items = []) => Array.from(new Set(items.filter(Boolean)));
const GENERIC_COURSE_NAME_REGEX =
  /\b(about|funding|loan|scholarship|corporate|partnership|global partnerships|hear from us|why choose us|why choose|certificates|transcripts|student info|entry requirements|undergraduate courses?|postgraduate courses?|research degrees?|international students?|fees and funding|study with us|how to apply|application guide)\b/i;
const COURSE_NAME_HINT_REGEX =
  /\b(course|program|programme|degree|bachelor|master|msc|mba|ma|mph|llm|bsc|ba|bba|beng|phd|doctorate|diploma|certificate|foundation|honours|hons)\b/i;
const GENERIC_SOURCE_URL_REGEX =
  /\/(entry-requirements?|research-degrees?|global-partnerships?|international|how-to-apply|fees?|funding|scholarships?|about|why-choose|study(?:-with-us)?|courses\/?(undergraduate|postgraduate)?\/?$)/i;

const LEVEL_PATTERNS = [
  { key: 'phd', label: 'PhD', regex: /\b(phd|doctorate|doctoral)\b/i },
  { key: 'masters', label: 'Masters', regex: /\b(master|msc|ma|mba|meng|mph)\b/i },
  { key: 'bachelor', label: 'Bachelor', regex: /\b(bachelor|bsc|ba|beng|undergraduate)\b/i },
  { key: 'diploma', label: 'Diploma', regex: /\b(diploma|graduate diploma|advanced diploma|certificate)\b/i },
];

const parseUniversityNameFromDomain = (rawUrl = '') => {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./i, '');
    return host
      .split('.')
      .slice(0, -1)
      .join(' ')
      .replace(/[-_]/g, ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  } catch (error) {
    return '';
  }
};

const extractLevel = (name = '', rawText = '') => {
  const source = `${name} ${rawText}`;
  const match = LEVEL_PATTERNS.find((item) => item.regex.test(source));
  return match?.label || '';
};

const extractDuration = (rawText = '') => {
  const match = rawText.match(
    /\b(\d+(?:\.\d+)?)\s*(year|years|month|months|semester|semesters|week|weeks)\b/i
  );
  if (!match) {
    return '';
  }

  const value = Number(match[1]);
  const unit = String(match[2] || '').toLowerCase();

  if (
    !Number.isFinite(value) ||
    ((unit === 'year' || unit === 'years') && value > 8) ||
    ((unit === 'month' || unit === 'months') && value > 96) ||
    ((unit === 'semester' || unit === 'semesters') && value > 16) ||
    ((unit === 'week' || unit === 'weeks') && value > 260)
  ) {
    return '';
  }

  return normalizeWhitespace(match[0]);
};

const extractFees = (rawText = '') => {
  const feeMatch = rawText.match(
    /\b(?:tuition|fees?|cost)\b[^.\n:]{0,80}?((USD|AUD|CAD|GBP|EUR|NZD|INR|Rs\.?|€|£|\$)\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(USD|AUD|CAD|GBP|EUR|NZD|INR))/i
  );

  if (!feeMatch) {
    return { feeAmount: 0, currency: 'USD', rawFee: '' };
  }

  const rawFee = normalizeWhitespace(feeMatch[1] || feeMatch[0]);
  const currencyMatch = rawFee.match(/USD|AUD|CAD|GBP|EUR|NZD|INR|Rs\.?|€|£|\$/i);
  const amountMatch = rawFee.match(/\d[\d,]*(?:\.\d+)?/);

  const currencyLookup = {
    '€': 'EUR',
    '£': 'GBP',
    '$': 'USD',
    'RS.': 'INR',
    RS: 'INR',
  };

  const rawCurrency = String(currencyMatch?.[0] || 'USD').toUpperCase();
  const currency = currencyLookup[rawCurrency] || rawCurrency;
  const feeAmount = amountMatch ? Number(amountMatch[0].replace(/,/g, '')) : 0;

  return {
    feeAmount,
    currency,
    rawFee,
  };
};

const extractIntakes = (rawText = '') => {
  const monthMatches = rawText.match(
    /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/gi
  );
  return unique((monthMatches || []).map((month) => normalizeWhitespace(month)));
};

const extractDeadline = (rawText = '') => {
  const deadlineMatch = rawText.match(
    /\b(deadline|apply by|application deadline|closing date)\b[^.\n:]{0,80}?([A-Z][a-z]+\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Z][a-z]+\s+\d{4})/i
  );
  return normalizeWhitespace(deadlineMatch?.[2] || '');
};

const SCORE_RANGES = {
  ielts: [4, 9],
  pte: [30, 90],
  toefl: [30, 120],
};

const extractScore = (rawText = '', label = '') => {
  const regex = new RegExp(`${label}[^\\d]{0,20}(\\d+(?:\\.\\d+)?)`, 'i');
  const match = rawText.match(regex);
  const numeric = Number(match?.[1] || 0);
  const [minimum, maximum] = SCORE_RANGES[label.toLowerCase()] || [0, Number.MAX_SAFE_INTEGER];

  if (!Number.isFinite(numeric) || numeric < minimum || numeric > maximum) {
    return '';
  }

  return normalizeWhitespace(match?.[1] || '');
};

const extractGpa = (rawText = '') => {
  const match = rawText.match(/\b(?:gpa|cgpa|grade point average)[^.\n:]{0,20}(\d(?:\.\d+)?)\b/i);
  return normalizeWhitespace(match?.[1] || '');
};

const extractDescription = (rawText = '', fallback = '') => {
  const cleaned = normalizeWhitespace(rawText);
  if (!cleaned) {
    return normalizeWhitespace(fallback);
  }

  return cleaned.slice(0, 480);
};

const deriveDiscipline = (name = '') => {
  const parts = String(name || '')
    .split(/[-:|]/)
    .map((item) => normalizeWhitespace(item))
    .filter(Boolean);
  return parts[0] || '';
};

const deriveCountry = (rawText = '', sourceUrl = '') => {
  const countryMatch = rawText.match(
    /\b(australia|canada|uk|united kingdom|usa|united states|new zealand|ireland|sweden|finland|denmark|germany|france|malta|netherlands)\b/i
  );
  if (countryMatch) {
    return normalizeWhitespace(countryMatch[0]);
  }

  try {
    return new URL(sourceUrl).hostname.split('.').slice(-1)[0].toUpperCase();
  } catch (error) {
    return '';
  }
};

const buildKeywords = (course = {}) =>
  unique([
    course.level,
    course.discipline,
    course.country,
    ...(course.intakeMonths || []),
    ...(course.eligibilityTags || []),
  ]);

const normalizeRawCourse = (rawCourse = {}, options = {}) => {
  const name = normalizeWhitespace(rawCourse.name || rawCourse.title || '');
  const rawText = normalizeWhitespace(
    [rawCourse.description, rawCourse.rawText].join(' ')
  );
  const sourceUrl = normalizeWhitespace(rawCourse.sourceUrl || options.sourceUrl || '');
  const level = normalizeWhitespace(rawCourse.level || extractLevel(name, rawText));
  const universityName = normalizeWhitespace(
    options.universityName || rawCourse.universityName || parseUniversityNameFromDomain(sourceUrl)
  );
  const { feeAmount, currency, rawFee } = extractFees(rawText);
  const intakeMonths = unique([
    ...(Array.isArray(rawCourse.intakeMonths) ? rawCourse.intakeMonths : []),
    ...extractIntakes(rawText),
  ]);
  const gpa = extractGpa(rawText);
  const ielts = extractScore(rawText, 'ielts');
  const pte = extractScore(rawText, 'pte');
  const toefl = extractScore(rawText, 'toefl');

  return {
    name,
    level,
    universityName,
    duration: normalizeWhitespace(rawCourse.duration || extractDuration(rawText)),
    feeAmount,
    currency,
    rawFee,
    intakeMonths,
    country: normalizeWhitespace(rawCourse.country || deriveCountry(rawText, sourceUrl)),
    campus: normalizeWhitespace(rawCourse.campus || rawCourse.location || ''),
    englishRequirement: normalizeWhitespace(
      rawCourse.englishRequirement ||
        [ielts ? `IELTS ${ielts}` : '', pte ? `PTE ${pte}` : '', toefl ? `TOEFL ${toefl}` : '']
          .filter(Boolean)
          .join(', ')
    ),
    description: extractDescription(rawText, rawCourse.description),
    deadline: normalizeWhitespace(rawCourse.deadline || extractDeadline(rawText)),
    sourceUrl,
    discipline: normalizeWhitespace(rawCourse.discipline || deriveDiscipline(name)),
    entryRequirements: {
      academic: normalizeWhitespace(rawCourse.academicRequirement || ''),
      gpa,
      ielts,
      pte,
      toefl,
    },
    eligibilityTags: unique([
      gpa ? 'gpa' : '',
      ielts ? 'ielts' : '',
      pte ? 'pte' : '',
      toefl ? 'toefl' : '',
    ]),
  };
};

const scoreNormalizedCourse = (course = {}) => {
  let score = 0;

  if (course.name) score += 50;
  if (course.universityName) score += 15;
  if (course.level) score += 10;
  if (course.duration) score += 5;
  if (course.feeAmount) score += 5;
  if (course.intakeMonths?.length) score += 5;
  if (course.sourceUrl) score += 5;
  if (course.entryRequirements?.ielts || course.entryRequirements?.gpa) score += 5;
  if (GENERIC_COURSE_NAME_REGEX.test(course.name || '')) {
    score -= 40;
  }
  if (GENERIC_COURSE_NAME_REGEX.test(course.sourceUrl || '')) {
    score -= 30;
  }
  if (GENERIC_SOURCE_URL_REGEX.test(course.sourceUrl || '')) {
    score -= 30;
  }
  if (
    !COURSE_NAME_HINT_REGEX.test(course.name || '') &&
    !course.feeAmount &&
    !course.duration &&
    !(course.intakeMonths?.length) &&
    !course.entryRequirements?.ielts &&
    !course.entryRequirements?.pte &&
    !course.entryRequirements?.toefl &&
    !course.entryRequirements?.gpa
  ) {
    score -= 35;
  }

  return score;
};

const normalizeScrapedCourses = ({ rawCourses = [], universityName = '', sourceUrl = '' }) => {
  const dedupe = new Set();
  const normalized = [];

  rawCourses.forEach((rawCourse) => {
    const course = normalizeRawCourse(rawCourse, {
      universityName,
      sourceUrl,
    });

    if (!course.name || !course.universityName) {
      return;
    }

    course.keywords = buildKeywords(course);
    course.confidence = scoreNormalizedCourse(course);

    const dedupeKey = `${course.universityName}::${course.name}::${course.level}`.toLowerCase();
    if (dedupe.has(dedupeKey)) {
      return;
    }

    dedupe.add(dedupeKey);
    normalized.push(course);
  });

  return normalized
    .filter((course) => course.confidence >= 55)
    .sort((left, right) => right.confidence - left.confidence);
};

module.exports = {
  normalizeScrapedCourses,
};
