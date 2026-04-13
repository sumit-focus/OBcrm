const jwt = require('jsonwebtoken');
const { sendError } = require('../utils/responseHandler');
const { getPortalTokenFromRequest } = require('../src/modules/auth/auth.cookie');

const JWT_SECRET = process.env.JWT_SECRET;

const protectPortal =
  (expectedSubjectType = null) =>
    (req, res, next) => {
      try {
        const token = getPortalTokenFromRequest(req, expectedSubjectType);
        if (!token) {
          return sendError(res, 401, 'Portal authorization token missing');
        }

        const decoded = jwt.verify(token, JWT_SECRET);
        if (!decoded?.portal || !decoded?.subjectType || !decoded?.subjectId || !decoded?.companyId) {
          return sendError(res, 401, 'Invalid portal token');
        }

        if (expectedSubjectType && decoded.subjectType !== expectedSubjectType) {
          return sendError(res, 403, 'Portal subject mismatch');
        }

        req.portalAuth = decoded;
        req.companyId = decoded.companyId;
        next();
      } catch (error) {
        return sendError(res, 401, 'Invalid or expired portal token', error.message);
      }
    };

module.exports = {
  protectPortal,
};
