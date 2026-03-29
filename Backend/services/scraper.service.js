const cheerio = require('cheerio');

const DEFAULT_TIMEOUT_MS = 12000;
const MAX_DISCOVERY_PAGES = 12;
const MAX_COURSE_PAGES = 30;
const USER_AGENT =
  'TrustEducationCatalogImporter/1.0 (+https://trusteducationcrm.local/public-course-import)';

const COURSE_HINT_REGEX =
  /(course|program|programme|study|degree|bachelor|master|mba|phd|diploma|undergraduate|postgraduate|graduate)/i;
const PAGINATION_HINT_REGEX = /(next|more|page|programmes|programs|courses)/i;
const GENERIC_PAGE_HINT_REGEX =
  /^(courses?|course search results|teaching|study|home|postgraduate taught courses|undergraduate|postgraduate|top-up)$/i;

const normalizeWhitespace = (value = '') =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withTimeout = async (url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timeout);
  }
};

const toAbsoluteUrl = (baseUrl, candidate) => {
  try {
    return new URL(candidate, baseUrl).toString();
  } catch (error) {
    return '';
  }
};

const stripHash = (value = '') => String(value || '').split('#')[0];

const isSameOrigin = (baseUrl, candidateUrl) => {
  try {
    return new URL(baseUrl).origin === new URL(candidateUrl).origin;
  } catch (error) {
    return false;
  }
};

const isAllowedScheme = (url) => /^https?:\/\//i.test(String(url || '').trim());
const DIRECT_COURSE_PATH_REGEX =
  /\/((course|courses|program|programs|programme|programmes|degree|degrees)\/.+|(msc|mba|ma|mph|llm|bsc|ba|bba|beng|phd|doctorate|diploma|certificate)(\/|$))/i;

const extractRobotsRules = (content = '') => {
  const lines = String(content || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const disallowed = [];
  let appliesToWildcard = false;

  for (const line of lines) {
    const [rawKey, ...rest] = line.split(':');
    const key = String(rawKey || '').trim().toLowerCase();
    const value = normalizeWhitespace(rest.join(':'));

    if (key === 'user-agent') {
      appliesToWildcard = value === '*' || value.toLowerCase() === USER_AGENT.toLowerCase();
    }

    if (key === 'disallow' && appliesToWildcard && value) {
      disallowed.push(value);
    }
  }

  return disallowed;
};

const isPathBlockedByRobots = (pathName = '', disallowed = []) =>
  disallowed.some((entry) => {
    if (!entry || entry === '/') {
      return true;
    }
    return pathName.startsWith(entry);
  });

const verifyRobotsAccess = async (targetUrl) => {
  try {
    const target = new URL(targetUrl);
    const robotsUrl = `${target.origin}/robots.txt`;
    const response = await withTimeout(robotsUrl, {}, 6000);
    if (!response.ok) {
      return { allowed: true, checked: false };
    }

    const rules = extractRobotsRules(await response.text());
    return {
      allowed: !isPathBlockedByRobots(target.pathname, rules),
      checked: true,
      rules,
    };
  } catch (error) {
    return { allowed: true, checked: false };
  }
};

const extractJsonLdCandidates = ($, pageUrl) => {
  const candidates = [];

  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).contents().text();
    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      entries.forEach((entry) => {
        const queue = [entry];
        while (queue.length) {
          const current = queue.shift();
          if (!current || typeof current !== 'object') {
            continue;
          }

          if (
            ['Course', 'EducationalOccupationalProgram'].includes(current['@type']) &&
            normalizeWhitespace(current.name)
          ) {
            candidates.push({
              sourceUrl: pageUrl,
              sourceType: 'jsonld',
              name: normalizeWhitespace(current.name),
              description: normalizeWhitespace(current.description || ''),
              rawText: normalizeWhitespace(
                [
                  current.description,
                  current.provider?.name,
                  current.educationalCredentialAwarded,
                  current.timeToComplete,
                ].join(' ')
              ),
              metadata: current,
            });
          }

          Object.values(current).forEach((value) => {
            if (Array.isArray(value)) {
              value.forEach((item) => queue.push(item));
            } else if (value && typeof value === 'object') {
              queue.push(value);
            }
          });
        }
      });
    } catch (error) {
      // Ignore invalid JSON-LD blocks from external sites.
    }
  });

  return candidates;
};

const extractTextCandidates = ($, pageUrl) => {
  const pageTitle = normalizeWhitespace($('title').first().text());
  const heading = normalizeWhitespace($('h1').first().text());
  const description =
    normalizeWhitespace($('meta[name="description"]').attr('content')) ||
    normalizeWhitespace($('meta[property="og:description"]').attr('content'));
  const bodyText = normalizeWhitespace($('main').text() || $('body').text());
  const textWindow = normalizeWhitespace(bodyText.slice(0, 6000));
  const candidateName = heading || pageTitle;

  if (
    !candidateName ||
    GENERIC_PAGE_HINT_REGEX.test(candidateName) ||
    !COURSE_HINT_REGEX.test(`${candidateName} ${textWindow}`)
  ) {
    return [];
  }

  return [
    {
      sourceUrl: pageUrl,
      sourceType: 'page',
      name: candidateName,
      description,
      rawText: textWindow,
      metadata: {
        pageTitle,
      },
    },
  ];
};

const scoreLink = (baseUrl, href, label = '') => {
  const absoluteUrl = stripHash(toAbsoluteUrl(baseUrl, href));
  if (!absoluteUrl || !isSameOrigin(baseUrl, absoluteUrl)) {
    return -100;
  }

  const normalized = absoluteUrl.toLowerCase();
  if (
    normalized.endsWith('.pdf') ||
    normalized.endsWith('.jpg') ||
    normalized.endsWith('.png') ||
    normalized.endsWith('.doc') ||
    normalized.endsWith('.docx')
  ) {
    return -100;
  }

  const parsedUrl = new URL(absoluteUrl);
  const normalizedLabel = normalizeWhitespace(label);
  const combinedText = `${absoluteUrl} ${normalizedLabel}`;
  const pathDepth = parsedUrl.pathname.split('/').filter(Boolean).length;
  let score = 0;

  if (COURSE_HINT_REGEX.test(combinedText)) {
    score += 4;
  }

  if (/(msc|mba|ma|mph|llm|bsc|ba|bba|beng|phd|diploma|certificate)/i.test(normalizedLabel)) {
    score += 5;
  }

  if (normalizedLabel.length >= 18) {
    score += 2;
  }

  if (pathDepth >= 4) {
    score += 3;
  } else if (pathDepth >= 3) {
    score += 1;
  }

  if (
    GENERIC_PAGE_HINT_REGEX.test(normalizedLabel) ||
    /\/(study|teaching|facilities|home|courses\/?$)/i.test(parsedUrl.pathname)
  ) {
    score -= 5;
  }

  if (PAGINATION_HINT_REGEX.test(normalizedLabel) && pathDepth <= 2) {
    score -= 2;
  }

  return score;
};

const extractLinks = ($, pageUrl) => {
  const links = [];

  $('a[href]').each((_, anchor) => {
    const href = $(anchor).attr('href');
    const label = normalizeWhitespace($(anchor).text());
    const absoluteUrl = stripHash(toAbsoluteUrl(pageUrl, href));
    const score = scoreLink(pageUrl, href, label);
    if (!absoluteUrl || score <= 0) {
      return;
    }

    links.push({
      url: absoluteUrl,
      score,
    });
  });

  return Array.from(
    new Map(
      links
        .sort((left, right) => right.score - left.score)
        .map((item) => [item.url, item])
    ).values()
  )
    .slice(0, 30)
    .map((item) => item.url);
};

const fetchHtmlPage = async (pageUrl) => {
  const response = await withTimeout(pageUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${pageUrl} (${response.status})`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    throw new Error(`Unsupported content type at ${pageUrl}: ${contentType}`);
  }

  const html = await response.text();
  return {
    pageUrl,
    html,
    $: cheerio.load(html),
  };
};

const isLikelyDirectCoursePage = (page) => {
  if (!page?.pageUrl || !page?.$) {
    return false;
  }

  const title = normalizeWhitespace(page.$('title').first().text());
  const heading = normalizeWhitespace(page.$('h1').first().text());
  const pathDepth = new URL(page.pageUrl).pathname.split('/').filter(Boolean).length;
  const pageSignals = `${page.pageUrl} ${title} ${heading}`;

  return (
    pathDepth >= 3 &&
    DIRECT_COURSE_PATH_REGEX.test(page.pageUrl) &&
    COURSE_HINT_REGEX.test(pageSignals) &&
    !GENERIC_PAGE_HINT_REGEX.test(heading || title)
  );
};

const crawlCandidatePages = async (startUrl) => {
  const discoveredPages = [];
  const coursePages = [];
  const queue = [stripHash(startUrl)];
  const visited = new Set();

  while (queue.length && discoveredPages.length < MAX_DISCOVERY_PAGES) {
    const currentUrl = queue.shift();
    if (!currentUrl || visited.has(currentUrl)) {
      continue;
    }

    visited.add(currentUrl);
    const page = await fetchHtmlPage(currentUrl);
    discoveredPages.push(page);

    const links = extractLinks(page.$, currentUrl);
    links.forEach((link) => {
      if (!visited.has(link) && queue.length < MAX_DISCOVERY_PAGES * 3) {
        queue.push(link);
      }
    });

    if (
      COURSE_HINT_REGEX.test(`${page.pageUrl} ${page.$('title').first().text()} ${page.$('h1').first().text()}`)
    ) {
      coursePages.push(page);
    }

    await sleep(150);
  }

  return {
    discoveredPages,
    coursePages: coursePages.slice(0, MAX_COURSE_PAGES),
  };
};

const scrapeUniversityCourses = async ({
  url,
}) => {
  const normalizedUrl = String(url || '').trim();
  if (!isAllowedScheme(normalizedUrl)) {
    throw new Error('Only public http/https URLs are supported.');
  }

  const robots = await verifyRobotsAccess(normalizedUrl);
  if (!robots.allowed) {
    throw new Error('Import blocked by robots.txt for the requested page.');
  }

  const initialPage = await fetchHtmlPage(normalizedUrl);
  const initialCandidates = [
    ...extractJsonLdCandidates(initialPage.$, initialPage.pageUrl),
    ...extractTextCandidates(initialPage.$, initialPage.pageUrl),
  ];

  if (initialCandidates.length && isLikelyDirectCoursePage(initialPage)) {
    return {
      url: normalizedUrl,
      pageCount: 1,
      crawledPages: [initialPage.pageUrl],
      pageTitle: normalizeWhitespace(initialPage.$('title').first().text()) || '',
      candidates: initialCandidates,
    };
  }

  const { discoveredPages, coursePages } = await crawlCandidatePages(normalizedUrl);
  const pagePool = coursePages.length ? coursePages : discoveredPages;
  const candidates = [];

  pagePool.forEach((page) => {
    candidates.push(...extractJsonLdCandidates(page.$, page.pageUrl));
    candidates.push(...extractTextCandidates(page.$, page.pageUrl));
  });

  return {
    url: normalizedUrl,
    pageCount: discoveredPages.length,
    crawledPages: discoveredPages.map((page) => page.pageUrl),
    pageTitle:
      normalizeWhitespace(discoveredPages[0]?.$('title').first().text()) ||
      '',
    candidates,
  };
};

module.exports = {
  scrapeUniversityCourses,
};
