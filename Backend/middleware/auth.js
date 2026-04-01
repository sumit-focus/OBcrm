/**
 * @deprecated This file is a compatibility shim. Use the middleware from 'AuthMiddleware.js' directly.
 *
 * CRITICAL SECURITY FIX:
 * This file now re-exports the robust `protect` middleware from `AuthMiddleware.js`.
 * The original simple implementation in this file lacked essential multi-tenancy,
 * subscription, and advanced security checks, posing a critical risk.
 * This change ensures all routes using this file are automatically secured
 * with the correct, enterprise-grade authentication and authorization logic.
 */
module.exports = require('./AuthMiddleware');