const mongoose = require('mongoose');
const Company = require('../models/Company');
const Course = require('../models/Course');
const University = require('../models/University');
const { getEffectiveBranding } = require('../utils/branding');

const tokenize = (value = '') =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

const unique = (items = []) => Array.from(new Set(items.filter(Boolean)));

const extractBudget = (leadProfile = {}) => {
  const budget = Number(
    leadProfile.budget ||
      leadProfile.maxBudget ||
      leadProfile.feeBudget ||
      0
  );
  return Number.isFinite(budget) ? budget : 0;
};

const extractEnglishScore = (leadProfile = {}) => {
  const score = Number(
    leadProfile.ielts ||
      leadProfile.ieltsOverall ||
      leadProfile.englishScore ||
      0
  );
  return Number.isFinite(score) ? score : 0;
};

const buildQualification = ({ recommendations, leadProfile, messageTokens }) => {
  const preferredCountries = Array.isArray(leadProfile?.preferredCountries)
    ? leadProfile.preferredCountries.filter(Boolean)
    : [];
  const interestedCourse = String(
    leadProfile?.interestedCourse || leadProfile?.course || leadProfile?.discipline || ''
  ).trim();

  if (recommendations.length >= 2 && (preferredCountries.length || interestedCourse)) {
    return 'qualified';
  }

  if (preferredCountries.length || interestedCourse || messageTokens.includes('apply')) {
    return 'needs_follow_up';
  }

  return 'early_stage';
};

const buildAnswer = ({ branding, qualification, recommendations, message }) => {
  const opener = `${branding.companyName} assistant`;
  const summary =
    qualification === 'qualified'
      ? 'found strong matches based on the current profile.'
      : qualification === 'needs_follow_up'
        ? 'found a few possible directions, but a counsellor should confirm fit.'
        : 'needs a bit more profile detail before recommending a final path.';

  const recommendationLine = recommendations.length
    ? `Top matches: ${recommendations
      .map((item) => `${item.courseName} at ${item.universityName}`)
      .join(', ')}.`
    : 'No direct course match was found yet inside this tenant catalog.';

  const promptLine = /application|apply|offer|visa|document/.test(String(message || '').toLowerCase())
    ? 'Next step: collect documents, shortlist a university, and confirm fee clearance before application progression.'
    : 'Next step: confirm country preference, academic background, and budget so the counsellor can guide the lead forward.';

  return `${opener} ${summary} ${recommendationLine} ${promptLine}`;
};

const getTenantChatbotResponse = async ({ companyId, message, leadProfile = {} }) => {
  const normalizedCompanyId = mongoose.Types.ObjectId.isValid(String(companyId || ''))
    ? new mongoose.Types.ObjectId(String(companyId))
    : null;

  if (!normalizedCompanyId) {
    throw new Error('Valid companyId is required for tenant chatbot queries.');
  }

  const [company, universities, courses] = await Promise.all([
    Company.findOne({ _id: normalizedCompanyId, isActive: true }).lean(),
    University.find({ companyId: normalizedCompanyId, isActive: true })
      .select('name country city')
      .lean(),
    Course.find({ companyId: normalizedCompanyId, isActive: true })
      .select(
        'name discipline level feeAmount currency country intakeMonths englishRequirement universityId keywords'
      )
      .populate('universityId', 'name country')
      .limit(100)
      .lean(),
  ]);

  if (!company) {
    throw new Error('Tenant not found for chatbot query.');
  }

  const messageTokens = tokenize(message);
  const preferredCountries = unique([
    ...(Array.isArray(leadProfile?.preferredCountries) ? leadProfile.preferredCountries : []),
    ...universities
      .map((university) => university.country)
      .filter((country) => messageTokens.includes(String(country || '').toLowerCase())),
  ]);
  const interestedTokens = unique([
    ...tokenize(leadProfile?.interestedCourse || ''),
    ...tokenize(leadProfile?.stream || ''),
    ...tokenize(leadProfile?.discipline || ''),
    ...messageTokens,
  ]);
  const budget = extractBudget(leadProfile);
  const englishScore = extractEnglishScore(leadProfile);

  const scoredRecommendations = courses
    .map((course) => {
      let score = 0;
      const courseTokens = tokenize(
        [course.name, course.discipline, course.level, ...(course.keywords || [])].join(' ')
      );

      if (preferredCountries.length && preferredCountries.includes(course.country)) {
        score += 4;
      }

      if (!preferredCountries.length) {
        score += 1;
      }

      if (interestedTokens.some((token) => courseTokens.includes(token))) {
        score += 3;
      }

      if (budget > 0 && Number(course.feeAmount || 0) > 0 && Number(course.feeAmount) <= budget) {
        score += 2;
      }

      if (englishScore > 0) {
        const requirement = Number(String(course.englishRequirement || '').match(/\d+(\.\d+)?/)?.[0] || 0);
        if (!requirement || englishScore >= requirement) {
          score += 2;
        }
      }

      return {
        score,
        courseId: course._id,
        courseName: course.name,
        discipline: course.discipline || '',
        level: course.level || '',
        country: course.country || course.universityId?.country || '',
        intakeMonths: course.intakeMonths || [],
        universityName: course.universityId?.name || 'University',
      };
    })
    .filter((recommendation) => recommendation.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 3);

  const branding = getEffectiveBranding(company);
  const qualification = buildQualification({
    recommendations: scoredRecommendations,
    leadProfile,
    messageTokens,
  });

  return {
    branding,
    qualification,
    recommendations: scoredRecommendations,
    answer: buildAnswer({
      branding,
      qualification,
      recommendations: scoredRecommendations,
      message,
    }),
  };
};

module.exports = {
  getTenantChatbotResponse,
};
