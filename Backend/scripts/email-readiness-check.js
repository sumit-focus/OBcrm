const { loadEnv } = require('../src/config/loadEnv');
const EmailService = require('../utils/EmailService');

const run = async () => {
  loadEnv();

  const readiness = await EmailService.reportStartupStatus({
    failOnError: true,
    verifySmtp: String(process.env.EMAIL_DELIVERY_MODE || '').trim().toLowerCase() === 'smtp',
  });

  console.log('[email] Preflight completed', {
    emailMode: readiness.emailMode,
    smtpConfigured: readiness.smtpConfigured,
    smtpVerificationPassed: readiness.smtpVerificationPassed,
    fromAddressConfigured: readiness.fromAddressConfigured,
    fromAddressValid: readiness.fromAddressValid,
    productionReady: readiness.productionReady,
  });
};

run().catch((error) => {
  console.error('[email] Preflight failed', error.message);
  process.exit(1);
});
