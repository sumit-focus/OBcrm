const backendPackage = require('../../package.json');

const resolveCommitSha = () =>
  process.env.RELEASE_COMMIT_SHA ||
  process.env.RENDER_GIT_COMMIT ||
  process.env.GITHUB_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  null;

const getRuntimeMetadata = () => ({
  service: 'backend',
  version: process.env.RELEASE_VERSION || backendPackage.version,
  commitSha: resolveCommitSha(),
  environment:
    process.env.RENDER_ENVIRONMENT ||
    process.env.VERCEL_TARGET_ENV ||
    process.env.NODE_ENV ||
    'development',
  renderServiceId: process.env.RENDER_SERVICE_ID || null,
  renderServiceName: process.env.RENDER_SERVICE_NAME || null,
});

module.exports = {
  getRuntimeMetadata,
};
