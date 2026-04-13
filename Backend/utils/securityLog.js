const maskEmail = (value = '') => {
  const normalizedValue = String(value || '').trim().toLowerCase();
  if (!normalizedValue || !normalizedValue.includes('@')) {
    return '';
  }

  const [localPart, domain] = normalizedValue.split('@');
  if (!localPart || !domain) {
    return '';
  }

  if (localPart.length <= 2) {
    return `${localPart[0] || '*'}***@${domain}`;
  }

  return `${localPart.slice(0, 2)}***@${domain}`;
};

const sanitizeDetails = (details = {}) => {
  const normalizedDetails = { ...details };

  if (normalizedDetails.email) {
    normalizedDetails.email = maskEmail(normalizedDetails.email);
  }

  if (normalizedDetails.userEmail) {
    normalizedDetails.userEmail = maskEmail(normalizedDetails.userEmail);
  }

  if (normalizedDetails.password) {
    delete normalizedDetails.password;
  }

  if (normalizedDetails.token) {
    delete normalizedDetails.token;
  }

  return normalizedDetails;
};

const logSecurityEvent = (event, details = {}) => {
  const normalizedEvent = String(event || 'security_event').trim() || 'security_event';
  const safeDetails = sanitizeDetails(details);

  console.warn(`[security] ${normalizedEvent}`, safeDetails);
};

module.exports = {
  logSecurityEvent,
  maskEmail,
};
