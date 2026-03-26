const VisaEmailLog = require('../models/VisaEmailLog');
const VisaApplication = require('../models/VisaApplication');
const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const EmailService = require('../utils/EmailService');

class VisaEmailService {
  /**
   * Analyze visa email content for signals
   * Returns safe analysis with confidence score
   */
  static analyzeVisaEmail(emailData) {
    const { subject, bodyText, from } = emailData;
    const text = (subject + ' ' + bodyText).toLowerCase();

    // High-confidence keyword patterns (rules-based AI)
    const patterns = {
      interview: [
        'interview scheduled', 'interview invitation', 'biometrics appointment',
        'visa interview', 'vfs appointment', 'vac appointment'
      ],
      additional_docs: [
        'additional documents', 'more information required', 'further documents',
        'document request', 'missing documents', 'upload additional'
      ],
      approval: [
        'visa approved', 'visa granted', 'congratulations', 'welcome letter',
        'passport ready for collection', 'visa sticker affixed'
      ],
      rejection: [
        'visa refused', 'application refused', 'not eligible', 'declined',
        'unable to grant', 'rejection letter'
      ],
      medical: ['medical examination', 'tb test', 'health certificate required'],
      decision_pending: ['decision pending', 'further review', 'processing'],
    };

    // Calculate confidence
    let classification = 'unclear';
    let confidence = 0;
    let evidence = [];
    let suggestedStage = null;

    for (const [category, keywords] of Object.entries(patterns)) {
      const matches = keywords.filter((kw) => text.includes(kw));
      if (matches.length > 0) {
        const score = matches.length * 0.3; // Multi-hit bonus
        if (score > confidence) {
          confidence = Math.min(1, score);
          classification = category.replace('_', '-');
          evidence = matches;
          
          // Map to stages
          const stageMap = {
            interview: 'interview_scheduled',
            additional_docs: 'additional_docs_requested',
            approval: 'approved',
            rejection: 'rejected',
            medical: 'medical_pending',
            decision_pending: 'decision_pending',
          };
          suggestedStage = stageMap[category];
        }
      }
    }

    // Confidence tiers
    const requiresHumanReview = confidence < 0.7;

    return {
      classification,
      confidence,
      suggestedVisaStage: suggestedStage,
      aiSummary: `AI detected ${classification} signal (confidence: ${(confidence * 100).toFixed(0)}%)`,
      evidence: evidence.slice(0, 5),
      requiresHumanReview,
      extractedSignals: evidence,
    };
  }

  /**
   * Safely apply email outcome to visa stage
   * Never auto-finalize low-confidence or risky changes
   */
  static async applyVisaEmailOutcome(visaId, companyId, emailLogId, userId, override = false) {
    const session = await mongoose.startSession();
    session.startTransaction();
    
    try {
      const [visa, emailLog] = await Promise.all([
        VisaApplication.findOne({ _id: visaId, companyId }).session(session),
        VisaEmailLog.findOne({ _id: emailLogId }).session(session),
      ]);

      if (!visa || !emailLog) {
        throw new Error('Visa or email log not found');
      }

      const analysis = this.analyzeVisaEmail({
        subject: emailLog.subject,
        bodyText: emailLog.bodyText,
        from: emailLog.from,
      });

      // Safety rules
      const canAutoApply = override || (
        analysis.confidence >= 0.8 &&
        !['approved', 'rejected'].includes(analysis.suggestedVisaStage) &&
        analysis.requiresHumanReview === false
      );

      if (!canAutoApply) {
        emailLog.requiresHumanReview = true;
        await emailLog.save({ session });
        
        // Log for review
        await AuditLog.logAction({
          companyId,
          userId,
          action: 'email_ai_review_needed',
          resource: 'visa_email',
          resourceId: emailLogId,
          metadata: { visaId, confidence: analysis.confidence },
        });
        
        throw new Error(`Human review required (confidence: ${analysis.confidence.toFixed(2)})`);
      }

      // Safe update
      const prevStage = visa.currentStage;
      visa.currentStage = analysis.suggestedVisaStage;
      visa.sourceOfUpdate = 'email_ai';
      visa.aiConfidenceScore = analysis.confidence;
      visa.aiSummary = analysis.aiSummary;
      visa.lastEmailSyncAt = new Date();
      visa.lastTrackedEmailId = emailLog.emailProviderMessageId;

      emailLog.processedByAI = true;
      emailLog.aiConfidence = analysis.confidence;
      emailLog.classification = analysis.classification;
      emailLog.aiSummary = analysis.aiSummary;
      emailLog.suggestedVisaStage = analysis.suggestedVisaStage;
      emailLog.finalAppliedStatus = visa.currentStage;
      emailLog.statusAppliedAt = new Date();
      emailLog.appliedBy = userId;

      await Promise.all([
        visa.save({ session }),
        emailLog.save({ session }),
      ]);

      // Audit trail
      await AuditLog.logAction({
        companyId,
        userId,
        action: 'visa_stage_updated_ai',
        resource: 'visa_application',
        resourceId: visaId,
        changes: { before: prevStage, after: visa.currentStage },
        metadata: {
          emailId: emailLog._id,
          confidence: analysis.confidence,
          classification: analysis.classification,
        },
      });

      await session.commitTransaction();
      return { visa, emailLog, analysis };

    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Link external email to visa case
   */
  static async linkEmailToVisa(visaId, companyId, emailData, userId) {
    const emailLog = new VisaEmailLog({
      companyId,
      visaApplicationId: visaId,
      ...emailData,
    });

    await emailLog.save();
    
    // Optional: Auto-analyze
    const analysis = this.analyzeVisaEmail(emailData);
    emailLog.aiSummary = analysis.aiSummary;
    emailLog.classification = analysis.classification;
    emailLog.aiConfidence = analysis.confidence;
    await emailLog.save();

    await AuditLog.logAction({
      companyId,
      userId,
      action: 'email_linked_to_visa',
      resource: 'visa_email',
      resourceId: emailLog._id,
      metadata: { visaId },
    });

    return emailLog;
  }

  /**
   * Get emails for visa case
   */
  static async getEmailsForVisa(visaId, companyId, options = {}) {
    return VisaEmailLog.find({
      visaApplicationId: visaId,
      companyId,
    })
      .sort({ receivedAt: -1 })
      .populate('appliedBy', 'name email')
      .lean();
  }
}

module.exports = VisaEmailService;

