const mongoose = require('mongoose');
const Applicant = require('../models/Applicant');
const Student = require('../models/Student');
const AuditLog = require('../models/AuditLog');
const spreadsheet = require('../src/imports/spreadsheet');

const HEADER_ALIASES = {
  applicantId: ['applicantid', 'applicationid', 'recordid', 'id'],
  applicationNumber: ['applicationnumber', 'applicationno', 'appno', 'app_number', 'appnumber'],
  email: ['email', 'studentemail', 'clientemail'],
  phone: ['phone', 'mobile', 'contactnumber', 'phonenumber'],
  status: ['status', 'applicationstatus', 'application_stage_status'],
  stage: ['stage', 'workflowstage', 'pipeline', 'applicationstage'],
  universityName: ['university', 'universityname', 'institution'],
  country: ['country', 'destination', 'studycountry'],
  courseName: ['course', 'coursename', 'program', 'programme'],
  remarks: ['remarks', 'remark', 'notes', 'comment', 'comments'],
  accountStatus: ['accountstatus', 'feestatus', 'paymentstatus', 'invoice_status'],
};

const SAFE_PREFIXES = ['draft', 'assessment', 'review', 'document', 'pending', 'initial', 'intake'];

const normalizeKey = (value = '') =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const normalizeString = (value = '') => String(value || '').trim();

const normalizeStatus = (value = '') => normalizeString(value).toLowerCase().replace(/\s+/g, '_');

const requiresAccountClearance = (status) => {
  const normalizedStatus = normalizeStatus(status);
  if (!normalizedStatus) {
    return false;
  }
  return !SAFE_PREFIXES.some((prefix) => normalizedStatus.includes(prefix));
};

const parseSpreadsheetRows = async ({ buffer, filename }) => {
  // Routed through src/imports/spreadsheet which uses exceljs (.xlsx) and
  // papaparse (.csv). Legacy .xls / .ods raise a 415 with a clear message.
  const rows = await spreadsheet.readFirstSheetBuffer(buffer, {
    filename,
    defaultValue: '',
  });
  if (!rows.length) {
    throw new Error(`No rows found in ${filename || 'upload'}`);
  }
  return rows;
};

const inferMapping = (headers = []) => {
  const mapping = {};

  Object.entries(HEADER_ALIASES).forEach(([field, aliases]) => {
    const match = headers.find((header) => aliases.includes(normalizeKey(header)));
    if (match) {
      mapping[field] = match;
    }
  });

  return mapping;
};

const mapRow = (row, mapping) => ({
  applicantId: normalizeString(row[mapping.applicantId]),
  applicationNumber: normalizeString(row[mapping.applicationNumber]),
  email: normalizeString(row[mapping.email]).toLowerCase(),
  phone: normalizeString(row[mapping.phone]),
  status: normalizeStatus(row[mapping.status]),
  stage: normalizeStatus(row[mapping.stage]),
  universityName: normalizeString(row[mapping.universityName]),
  country: normalizeString(row[mapping.country]),
  courseName: normalizeString(row[mapping.courseName]),
  remarks: normalizeString(row[mapping.remarks]),
  accountStatus: normalizeStatus(row[mapping.accountStatus]),
});

const findApplicantForRow = async ({ companyId, rowData }) => {
  const companyObjectId = new mongoose.Types.ObjectId(companyId);

  if (mongoose.Types.ObjectId.isValid(rowData.applicantId)) {
    return Applicant.findOne({
      _id: rowData.applicantId,
      companyId: companyObjectId,
    });
  }

  if (rowData.applicationNumber) {
    const directMatch = await Applicant.findOne({
      companyId: companyObjectId,
      'metadata.applicationNumber': rowData.applicationNumber,
    });
    if (directMatch) {
      return directMatch;
    }
  }

  if (rowData.email || rowData.phone) {
    const student = await Student.findOne({
      companyId: companyObjectId,
      $or: [
        ...(rowData.email ? [{ email: rowData.email }] : []),
        ...(rowData.phone ? [{ phone: rowData.phone }, { mobile: rowData.phone }] : []),
      ],
    })
      .select('_id fullName email phone mobile')
      .lean();

    if (student?._id) {
      return Applicant.findOne({
        companyId: companyObjectId,
        studentId: student._id,
      }).sort({ updatedAt: -1 });
    }
  }

  return null;
};

const buildRowPreview = ({ applicant, rowData }) => {
  const proposedStatus = rowData.stage || rowData.status || '';
  const currentStatus = applicant.status || '';
  const nextAccountStatus =
    rowData.accountStatus === 'cleared' || rowData.accountStatus === 'paid'
      ? 'paid'
      : rowData.accountStatus === 'pending'
        ? 'pending'
        : applicant.applicationFee?.status || 'pending';

  return {
    currentStatus,
    nextStatus: proposedStatus || currentStatus,
    nextUniversityName: rowData.universityName || applicant.universityName,
    nextCountry: rowData.country || applicant.country,
    nextCourseName: rowData.courseName || applicant.courseName,
    nextAccountStatus,
    remarks: rowData.remarks || '',
  };
};

const applyRowChanges = async ({ applicant, rowData, actor, companyId }) => {
  const before = {
    status: applicant.status,
    stage: applicant.stage,
    universityName: applicant.universityName,
    country: applicant.country,
    courseName: applicant.courseName,
    applicationFeeStatus: applicant.applicationFee?.status || 'pending',
  };

  const nextStatus = rowData.stage || rowData.status;
  if (rowData.universityName) applicant.universityName = rowData.universityName;
  if (rowData.country) applicant.country = rowData.country;
  if (rowData.courseName) applicant.courseName = rowData.courseName;

  if (rowData.applicationNumber) {
    applicant.metadata = {
      ...(applicant.metadata || {}),
      applicationNumber: rowData.applicationNumber,
    };
  }

  if (rowData.accountStatus === 'cleared' || rowData.accountStatus === 'paid') {
    applicant.applicationFee = {
      ...(applicant.applicationFee || {}),
      status: 'paid',
    };
  } else if (rowData.accountStatus === 'pending') {
    applicant.applicationFee = {
      ...(applicant.applicationFee || {}),
      status: 'pending',
    };
  }

  if (nextStatus && nextStatus !== applicant.status) {
    applicant.status = nextStatus;
    applicant.stage = nextStatus;
    applicant.timeline = applicant.timeline || [];
    applicant.timeline.push({
      stage: nextStatus,
      label: nextStatus.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()),
      notes: rowData.remarks || 'Workflow import update',
      changedBy: actor.userId,
      changedAt: new Date(),
    });
  }

  if (rowData.remarks) {
    applicant.notes = applicant.notes || [];
    applicant.notes.push({
      content: rowData.remarks,
      createdBy: actor.userId,
      createdAt: new Date(),
    });
  }

  await applicant.save();

  await AuditLog.logAction({
    companyId,
    branchId: applicant.branchId || null,
    userId: actor.userId,
    userName: actor.userName,
    userEmail: actor.userEmail,
    userRole: actor.userRole,
    action: 'import_update',
    resource: 'application',
    resourceId: applicant._id,
    resourceName: applicant.universityName,
    changes: {
      before,
      after: {
        status: applicant.status,
        stage: applicant.stage,
        universityName: applicant.universityName,
        country: applicant.country,
        courseName: applicant.courseName,
        applicationFeeStatus: applicant.applicationFee?.status || 'pending',
      },
    },
  });
};

const processWorkflowImport = async ({
  companyId,
  actor,
  buffer,
  filename,
  applyChanges = false,
  manualMapping = null,
}) => {
  const rows = await parseSpreadsheetRows({ buffer, filename });
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const inferredMapping = inferMapping(headers);
  const mapping = manualMapping && Object.keys(manualMapping).length ? manualMapping : inferredMapping;
  const duplicateApplicantIds = new Set();
  const results = [];
  let appliedCount = 0;

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowData = mapRow(row, mapping);
    const errors = [];
    const warnings = [];

    if (!rowData.applicantId && !rowData.email && !rowData.phone && !rowData.applicationNumber) {
      errors.push('No applicant identifier, email, phone, or application number found.');
      results.push({
        rowNumber: index + 2,
        rowData,
        errors,
        warnings,
      });
      continue;
    }

    const applicant = await findApplicantForRow({ companyId, rowData });
    if (!applicant) {
      errors.push('No tenant-scoped applicant matched this row.');
      results.push({
        rowNumber: index + 2,
        rowData,
        errors,
        warnings,
      });
      continue;
    }

    if (duplicateApplicantIds.has(String(applicant._id))) {
      errors.push('Duplicate applicant update detected in the same import batch.');
    } else {
      duplicateApplicantIds.add(String(applicant._id));
    }

    const preview = buildRowPreview({ applicant, rowData });
    if (
      requiresAccountClearance(preview.nextStatus) &&
      preview.nextAccountStatus !== 'paid'
    ) {
      warnings.push('Stage change normally requires account clearance.');
    }

    if (applyChanges && !errors.length) {
      await applyRowChanges({ applicant, rowData, actor, companyId });
      appliedCount += 1;
    }

    results.push({
      rowNumber: index + 2,
      applicantId: applicant._id,
      studentId: applicant.studentId,
      rowData,
      preview,
      errors,
      warnings,
      applied: applyChanges && !errors.length,
    });
  }

  return {
    mapping,
    headers,
    totalRows: rows.length,
    appliedCount,
    errorCount: results.filter((result) => result.errors.length).length,
    warningCount: results.filter((result) => result.warnings.length).length,
    results,
  };
};

module.exports = {
  inferMapping,
  processWorkflowImport,
};
