const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/emailWebhook.controller');

// Provider webhook bodies are signed payloads — we capture the raw bytes so we
// can verify HMAC / ECDSA signatures without re-serializing.
const captureRawBody = express.json({
  limit: '5mb',
  verify: (req, res, buf) => {
    req.rawBody = buf?.toString('utf8') || '';
  },
});

router.post('/sendgrid', captureRawBody, ctrl.sendgridEvents);
router.post('/postmark', captureRawBody, ctrl.postmarkEvents);

module.exports = router;
