const mongoose = require('mongoose');

const Lead = require('../models/Lead');
const Student = require('../models/Student');
const Course = require('../models/Course');
const StudentAcademicProfile = require('../models/StudentAcademicProfile');
const StudentTestScore = require('../models/StudentTestScore');
const CareerInterestProfile = require('../models/CareerInterestProfile');
const CourseRecommendation = require('../models/CourseRecommendation');
const { calculateMatchScore } = require('../utils/courseAi.util');
const {
  buildScopedClause,
  mergeFiltersWithAnd,
} = require('../services/accessControl.service');

const normalizeString = (value) => String(value || '').trim();

const parseNumericThreshold = (value) => {
  const match = normalizeString(value).match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
};

const normalizeDesiredLevel = (value) => {
  const normalized = normalizeString(value).toLowerCase();
  if (!normalized) return '';
  if (['bachelor', 'bachelors', 'undergraduate', 'undergrad'].includes(normalized)) {
    return 'Undergraduate';
  }
  if (['master', 'masters', 'postgraduate', 'postgrad', 'graduate'].includes(normalized)) {
    return 'Postgraduate';
  }
  if (normalized === 'phd') return 'PhD';
  if (normalized === 'diploma') return 'Diploma';
  if (normalized === 'certificate') return 'Certificate';
  return value;
};

const buildProfileQuery = (id, type) => (type === 'student' ? { studentId: id } : { leadId: id });

const loadCourseAiTarget = async ({ user, companyId, id, type }) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  // Apply the same per-role scope used for leads/students elsewhere so a counsellor cannot
  // pull recommendations for a lead or student they are not assigned to or do not have
  // branch access to.
  const moduleKey = type === 'student' ? 'students' : 'leads';
  const scopeClause = await buildScopedClause(user, moduleKey, {
    branchField: 'branchId',
    assigneeFields:
      type === 'student'
        ? ['assignedCounselor', 'assignedTo']
        : ['assignedCounsellor', 'assignedTo', 'primaryAssigneeId'],
    creatorFields: ['createdByUser'],
    ownerFields: type === 'lead' ? ['ownerUserId'] : [],
  });

  const filter = mergeFiltersWithAnd({ _id: id, companyId }, scopeClause);
  return type === 'student' ? Student.findOne(filter).lean() : Lead.findOne(filter).lean();
};

const buildCareerFallback = (target = {}) => ({
  preferredCountries: Array.isArray(target.preferredCountries)
    ? target.preferredCountries
    : Array.isArray(target.interestedCountries)
      ? target.interestedCountries
      : [],
  desiredLevel: normalizeDesiredLevel(target.preferredStudyLevel || target.courseLevel || ''),
  targetPrograms: [
    target.interestedCourse,
    ...(Array.isArray(target.interestedCourses) ? target.interestedCourses : []),
  ].filter(Boolean),
  budgetRange: target.budget ? `${target.budget}` : '',
});

const buildAcademicFallback = (target = {}) => {
  if (!target.education) {
    return null;
  }

  return {
    academicScore:
      Number(target.education.percentage || target.education.gpa || target.overallScore || 0) || 0,
    studyGap: 0,
    backlogCount: 0,
    stream: normalizeString(target.stream || target.interestedCourse || 'General'),
  };
};

const buildLanguageRequirements = (course = {}) => {
  const entryRequirements = course.entryRequirements || {};
  const englishRequirement = normalizeString(course.englishRequirement);

  return {
    minimumIelts: parseNumericThreshold(entryRequirements.ielts || englishRequirement),
    minimumPte: parseNumericThreshold(entryRequirements.pte),
    minimumToefl: parseNumericThreshold(entryRequirements.toefl),
    minimumDuolingo: 0,
  };
};

const buildEligibilityRules = (course = {}) => {
  const entryRequirements = course.entryRequirements || {};
  return {
    minimumGPA: parseNumericThreshold(entryRequirements.gpa),
    minimumPercentage: parseNumericThreshold(entryRequirements.academic),
    allowedBacklogs: 0,
    maximumGapYears: 5,
  };
};

const normalizeCourseForScoring = (course) => ({
  _id: course._id,
  country: normalizeString(course.country),
  level: normalizeDesiredLevel(course.level),
  field: normalizeString(course.discipline),
  tuition: Number(course.feeAmount || 0),
  eligibilityRules: buildEligibilityRules(course),
  languageRequirements: buildLanguageRequirements(course),
});

const loadTenantCourses = async ({ companyId, target }) => {
  const filter = {
    companyId,
    isActive: true,
  };

  const preferredCountries = Array.isArray(target?.preferredCountries)
    ? target.preferredCountries.filter(Boolean)
    : Array.isArray(target?.interestedCountries)
      ? target.interestedCountries.filter(Boolean)
      : [];

  if (preferredCountries.length) {
    filter.country = { $in: preferredCountries };
  }

  return Course.find(filter).populate('universityId', 'name country city').lean();
};

const attachRecommendationCourses = async (recommendations = []) => {
  const courseIds = recommendations
    .filter((item) => item.courseModel === 'Course' || !item.courseModel)
    .map((item) => item.courseId)
    .filter(Boolean);

  if (!courseIds.length) {
    return recommendations;
  }

  const courses = await Course.find({ _id: { $in: courseIds } })
    .populate('universityId', 'name country city')
    .lean();
  const courseMap = new Map(courses.map((course) => [String(course._id), course]));

  return recommendations.map((recommendation) => ({
    ...recommendation,
    courseId: courseMap.get(String(recommendation.courseId)) || recommendation.courseId,
  }));
};

const verifyRecommendationScope = async (recommendation, companyId) => {
  if (!recommendation) return false;

  if (recommendation.companyId) {
    return String(recommendation.companyId) === String(companyId);
  }

  if (recommendation.studentId) {
    const student = await Student.findOne({
      _id: recommendation.studentId,
      companyId,
    })
      .select('_id')
      .lean();
    return Boolean(student);
  }

  if (recommendation.leadId) {
    const lead = await Lead.findOne({
      _id: recommendation.leadId,
      companyId,
    })
      .select('_id')
      .lean();
    return Boolean(lead);
  }

  return false;
};

exports.generateRecommendations = async (req, res) => {
  try {
    const { id } = req.params;
    const type = req.query.type === 'student' ? 'student' : 'lead';
    const queryObj = buildProfileQuery(id, type);

    const target = await loadCourseAiTarget({
      user: req.user,
      companyId: req.companyId,
      id,
      type,
    });

    if (!target) {
      return res.status(404).json({ success: false, message: 'Lead or student not found' });
    }

    const [academic, tests, career, courses] = await Promise.all([
      StudentAcademicProfile.findOne(queryObj).lean(),
      StudentTestScore.find(queryObj).lean(),
      CareerInterestProfile.findOne(queryObj).lean(),
      loadTenantCourses({ companyId: req.companyId, target }),
    ]);

    if (!courses.length) {
      await CourseRecommendation.deleteMany({ companyId: req.companyId, ...queryObj });
      return res.status(200).json({
        success: true,
        data: [],
        message: 'No active tenant courses are configured for recommendations yet.',
      });
    }

    const resolvedCareer = career || buildCareerFallback(target);
    const resolvedAcademic = academic || buildAcademicFallback(target);

    const recommendationDocs = courses.map((course) => {
      const { score, recommendationType, eligibilityStatus, explanation } = calculateMatchScore(
        normalizeCourseForScoring(course),
        resolvedAcademic,
        tests,
        resolvedCareer
      );

      return {
        companyId: req.companyId,
        ...queryObj,
        courseId: course._id,
        courseModel: 'Course',
        matchScore: score,
        recommendationType,
        eligibilityStatus,
        explanation,
      };
    });

    await CourseRecommendation.deleteMany({ companyId: req.companyId, ...queryObj });
    await CourseRecommendation.insertMany(recommendationDocs);

    const recommendationRecords = await CourseRecommendation.find({
      companyId: req.companyId,
      ...queryObj,
    })
      .sort({ matchScore: -1 })
      .lean();

    const hydratedRecommendations = await attachRecommendationCourses(recommendationRecords);

    return res.status(200).json({ success: true, data: hydratedRecommendations });
  } catch (error) {
    console.error('Course AI Error:', error);
    return res
      .status(500)
      .json({ success: false, message: 'Server Error Generating Recommendations' });
  }
};

exports.toggleShortlist = async (req, res) => {
  try {
    const { id: recommendationId } = req.params;
    const { isShortlisted } = req.body;

    const recommendation = await CourseRecommendation.findById(recommendationId).lean();
    if (!(await verifyRecommendationScope(recommendation, req.companyId))) {
      return res.status(404).json({ success: false, message: 'Recommendation not found' });
    }

    await CourseRecommendation.updateOne(
      { _id: recommendationId },
      { $set: { isShortlisted: Boolean(isShortlisted), companyId: recommendation.companyId || req.companyId } }
    );

    const updatedRecommendation = await CourseRecommendation.findById(recommendationId).lean();
    const [hydratedRecommendation] = await attachRecommendationCourses([updatedRecommendation]);

    return res.status(200).json({ success: true, data: hydratedRecommendation });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server Error Shortlisting' });
  }
};

exports.getRecommendations = async (req, res) => {
  try {
    const { id } = req.params;
    const type = req.query.type === 'student' ? 'student' : 'lead';
    const queryObj = buildProfileQuery(id, type);

    const target = await loadCourseAiTarget({
      user: req.user,
      companyId: req.companyId,
      id,
      type,
    });

    if (!target) {
      return res.status(404).json({ success: false, message: 'Lead or student not found' });
    }

    const recommendations = await CourseRecommendation.find({
      companyId: req.companyId,
      ...queryObj,
    })
      .sort({ matchScore: -1 })
      .lean();

    const hydratedRecommendations = await attachRecommendationCourses(recommendations);

    return res.status(200).json({ success: true, data: hydratedRecommendations });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server Error Fetching Recommendations' });
  }
};
