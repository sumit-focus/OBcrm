const Notification = require('../models/Notification');

const createNotification = async ({
  companyId,
  branchId = null,
  userId = null,
  type = 'system',
  title,
  message,
  entityType = '',
  entityId = null,
  link = '',
  metadata = {},
  dedupeWindowMs = 5 * 60 * 1000,
}) => {
  if (!companyId || !title || !message) {
    return null;
  }

  try {
    const eventKey = metadata?.eventKey ? String(metadata.eventKey) : '';
    if (eventKey) {
      const existingNotification = await Notification.findOne({
        companyId,
        user: userId,
        entityType,
        entityId,
        title,
        'metadata.eventKey': eventKey,
        createdAt: { $gte: new Date(Date.now() - dedupeWindowMs) },
      })
        .select('_id')
        .lean();

      if (existingNotification?._id) {
        return existingNotification;
      }
    }

    return await Notification.create({
      companyId,
      branchId,
      user: userId,
      type,
      title,
      message,
      entityType,
      entityId,
      link,
      metadata,
    });
  } catch (error) {
    console.error('Notification create failed:', error.message);
    return null;
  }
};

module.exports = {
  createNotification,
};
