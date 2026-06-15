const jwt = require('jsonwebtoken');
const { sendError } = require('../utils/responseHandler');
const { getPortalTokenFromRequest } = require('../src/modules/auth/auth.cookie');
const PortalCredential = require('../models/PortalCredential');

const JWT_SECRET = process.env.JWT_SECRET;

const protectPortal =
  (expectedSubjectType = null) =>
    async (req, res, next) => {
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

        // Re-validate the credential lifecycle on every request:
        //   • Token version must match — bumped on password rotate / disable.
        //   • disabledAt must be null — admin disable kicks live sessions.
        //   • isActive must be true.
        // This DB hit is cheap (single _id lookup on an indexed field) and is
        // the price of not running a token denylist.
        const credential = await PortalCredential.findById(decoded.credentialId)
          .select('tokenVersion disabledAt isActive subjectType subjectId companyId')
          .lean();

        if (!credential) {
          return sendError(res, 401, 'Portal credential no longer exists');
        }

        if (credential.disabledAt || credential.isActive === false) {
          return sendError(res, 403, 'Portal access has been disabled');
        }

        const expectedVersion = Number(credential.tokenVersion || 0);
        const presentedVersion = Number(decoded.tv || 0);
        if (expectedVersion !== presentedVersion) {
          return sendError(res, 401, 'Session is no longer valid. Please sign in again.');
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
