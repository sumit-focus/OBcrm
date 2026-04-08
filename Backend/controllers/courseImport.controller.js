const University = require('../models/University');
const Course = require('../models/Course');
const BulkImportLog = require('../models/BulkImportLog');
const AuditLog = require('../models/AuditLog');
const { scrapeUniversityCourses } = require('../services/scraper.service');
const { normalizeScrapedCourses } = require('../services/courseNormalizer.service');
const { sendSuccess, sendError } = require('../utils/responseHandler');

const normalizeString = (value) => String(value || '').trim();

const sanitizePreviewCourse = (course = {}, index = 0) => ({
  id: course.id || `preview-${index + 1}`,
  selected: course.selected !== false,
  duplicateAction: course.duplicateAction === 'update' ? 'update' : 'skip',
  ...course,
});

const loadExistingUniversities = async (companyId, universityNames = []) => {
  const names = Array.from(new Set(universityNames.map((name) => normalizeString(name)).filter(Boolean)));
  if (!names.length) {
    return new Map();
  }

  const universities = await University.find({
    companyId,
    name: { $in: names },
  })
    .select('_id name country city')
    .lean();

  return new Map(universities.map((item) => [normalizeString(item.name).toLowerCase(), item]));
};

const annotateDuplicates = async (companyId, courses = []) => {
  const universityLookup = await loadExistingUniversities(
    companyId,
    courses.map((course) => course.universityName)
  );

  const checks = await Promise.all(
    courses.map(async (course) => {
      const matchedUniversity = universityLookup.get(normalizeString(course.universityName).toLowerCase());
      if (!matchedUniversity) {
        return { isDuplicate: false, existingCourseId: null };
      }

      const existingCourse = await Course.findOne({
        companyId,
        universityId: matchedUniversity._id,
        name: normalizeString(course.name),
        level: normalizeString(course.level),
      })
        .select('_id')
        .lean();

      return {
        isDuplicate: Boolean(existingCourse),
        existingCourseId: existingCourse?._id || null,
      };
    })
  );

  return courses.map((course, index) => ({
    ...course,
    id: course.id || `preview-${index + 1}`,
    selected: course.selected !== false,
    duplicateAction: checks[index]?.isDuplicate ? 'skip' : 'create',
    isDuplicate: Boolean(checks[index]?.isDuplicate),
    existingCourseId: checks[index]?.existingCourseId || null,
  }));
};

const buildLogBase = (req, payload = {}) => ({
  companyId: req.companyId,
  branchId: req.user?.branchId?._id || req.user?.branchId || null,
  module: 'courses',
  executedBy: req.user?._id || null,
  metadata: {
    importType: 'website_url',
    sourceUrl: payload.sourceUrl || '',
  },
});

exports.previewImportFromUrl = async (req, res) => {
  try {
    const sourceUrl = normalizeString(req.body.url);
    if (!sourceUrl) {
      return sendError(res, 400, 'University website URL is required');
    }

    const scrapeResult = await scrapeUniversityCourses({
      url: sourceUrl,
    });
    const normalizedCourses = normalizeScrapedCourses({
      rawCourses: scrapeResult.candidates,
      universityName: normalizeString(req.body.universityName),
      sourceUrl,
    }).slice(0, 100);

    if (!normalizedCourses.length) {
      return sendError(
        res,
        400,
        'No course-like records could be extracted from this public page. Try a course listing or program page.'
      );
    }

    const previewCourses = await annotateDuplicates(req.companyId, normalizedCourses);
    const previewSummary = {
      totalRows: previewCourses.length,
      validRows: previewCourses.length,
      duplicateRows: previewCourses.filter((course) => course.isDuplicate).length,
      discoveredPages: scrapeResult.pageCount,
      crawledPages: scrapeResult.crawledPages,
      errors: [],
    };

    const log = await BulkImportLog.create({
      ...buildLogBase(req, { sourceUrl }),
      mode: 'preview',
      fileName: sourceUrl,
      status: 'completed',
      totalRows: previewSummary.totalRows,
      successCount: previewSummary.validRows,
      failedCount: 0,
      rowErrors: [],
      previewSummary,
    });

    return sendSuccess(res, 200, 'Website course preview generated successfully', {
      preview: previewSummary,
      log,
      courses: previewCourses,
      source: {
        url: sourceUrl,
        pageTitle: scrapeResult.pageTitle,
      },
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to preview courses from website URL', error.message);
  }
};

exports.executeImportFromUrl = async (req, res) => {
  try {
    const sourceUrl = normalizeString(req.body.url);
    const requestedCourses = Array.isArray(req.body.courses)
      ? req.body.courses.map(sanitizePreviewCourse).filter((course) => course.selected !== false)
      : [];

    if (!sourceUrl) {
      return sendError(res, 400, 'University website URL is required');
    }

    if (!requestedCourses.length) {
      return sendError(res, 400, 'Select at least one course to save');
    }

    const importLog = await BulkImportLog.create({
      ...buildLogBase(req, { sourceUrl }),
      mode: 'execute',
      fileName: sourceUrl,
      status: 'pending',
      totalRows: requestedCourses.length,
      successCount: 0,
      failedCount: 0,
      rowErrors: [],
      previewSummary: {
        totalRows: requestedCourses.length,
      },
    });

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const rowErrors = [];

    for (let index = 0; index < requestedCourses.length; index += 1) {
      const course = requestedCourses[index];

      try {
        const universityName = normalizeString(course.universityName);
        if (!course.name || !universityName) {
          skippedCount += 1;
          rowErrors.push({
            rowNumber: index + 1,
            message: 'Course name and university name are required',
            raw: course,
          });
          continue;
        }

        const university = await University.findOneAndUpdate(
          {
            companyId: req.companyId,
            name: universityName,
            country: normalizeString(course.country || 'Unknown'),
          },
          {
            $set: {
              city: normalizeString(course.campus),
              website: sourceUrl,
              intakeMonths: Array.isArray(course.intakeMonths) ? course.intakeMonths : [],
              englishRequirements: normalizeString(course.englishRequirement),
              metadata: {
                importSource: 'website_url',
                importUrl: sourceUrl,
              },
            },
            $setOnInsert: {
              companyId: req.companyId,
            },
          },
          { upsert: true, new: true, runValidators: true }
        );

        const courseFilter = {
          companyId: req.companyId,
          universityId: university._id,
          name: normalizeString(course.name),
          level: normalizeString(course.level),
        };

        const existing = await Course.findOne(courseFilter).select('_id').lean();
        if (existing && course.duplicateAction === 'skip') {
          skippedCount += 1;
          continue;
        }

        const coursePayload = {
          discipline: normalizeString(course.discipline),
          duration: normalizeString(course.duration),
          feeAmount: Number(course.feeAmount || 0),
          currency: normalizeString(course.currency || 'USD') || 'USD',
          intakeMonths: Array.isArray(course.intakeMonths) ? course.intakeMonths : [],
          englishRequirement: normalizeString(course.englishRequirement),
          country: normalizeString(course.country || university.country),
          campus: normalizeString(course.campus || university.city),
          keywords: Array.isArray(course.keywords) ? course.keywords : [],
          description: normalizeString(course.description),
          deadline: normalizeString(course.deadline),
          sourceUrl: normalizeString(course.sourceUrl || sourceUrl),
          entryRequirements: {
            academic: normalizeString(course.entryRequirements?.academic),
            gpa: normalizeString(course.entryRequirements?.gpa),
            ielts: normalizeString(course.entryRequirements?.ielts),
            pte: normalizeString(course.entryRequirements?.pte),
            toefl: normalizeString(course.entryRequirements?.toefl),
          },
          metadata: {
            importSource: 'website_url',
            confidence: Number(course.confidence || 0),
            importUrl: sourceUrl,
          },
          isActive: course.isActive !== false,
          lastImportedAt: new Date(),
        };

        await Course.findOneAndUpdate(
          courseFilter,
          {
            $set: coursePayload,
            $setOnInsert: {
              companyId: req.companyId,
              universityId: university._id,
              name: normalizeString(course.name),
              level: normalizeString(course.level),
            },
          },
          { upsert: true, new: true, runValidators: true }
        );

        if (existing) {
          updatedCount += 1;
        } else {
          createdCount += 1;
        }
      } catch (error) {
        rowErrors.push({
          rowNumber: index + 1,
          message: error.message,
          raw: course,
        });
      }
    }

    importLog.status = rowErrors.length && !createdCount && !updatedCount ? 'failed' : 'completed';
    importLog.successCount = createdCount + updatedCount;
    importLog.failedCount = rowErrors.length;
    importLog.rowErrors = rowErrors;
    importLog.previewSummary = {
      totalRows: requestedCourses.length,
      createdCount,
      updatedCount,
      skippedCount,
    };
    await importLog.save();

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: req.user?.branchId?._id || req.user?.branchId || null,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'course_url_import_executed',
      actionType: 'import',
      module: 'imports',
      resource: 'courses',
      resourceId: importLog._id,
      targetId: importLog._id,
      resourceName: sourceUrl,
      changes: {
        after: {
          sourceUrl,
          createdCount,
          updatedCount,
          skippedCount,
        },
      },
    });

    return sendSuccess(res, 200, 'Website courses imported successfully', {
      log: importLog,
      summary: {
        totalRows: requestedCourses.length,
        createdCount,
        updatedCount,
        skippedCount,
        failedCount: rowErrors.length,
      },
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to import courses from website URL', error.message);
  }
};
