const nodemailer = require('nodemailer');

/**
 * Email alert service for critical system events
 */
class EmailAlerts {
  constructor(config) {
    this.config = {
      smtp: {
        host: process.env.SMTP_HOST || 'localhost',
        port: process.env.SMTP_PORT || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER || '',
          pass: process.env.SMTP_PASS || ''
        }
      },
      from: process.env.ALERT_FROM_EMAIL || 'noreply@trusteducation.com',
      to: process.env.ALERT_TO_EMAIL || 'admin@trusteducation.com',
      enabled: process.env.EMAIL_ALERTS_ENABLED === 'true'
    };
    
    this.transporter = nodemailer.createTransporter(this.config.smtp);
  }

  /**
   * Initialize email service
   */
  async initialize() {
    try {
      // Verify SMTP configuration
      await this.transporter.verify();
      console.log('Email alert service initialized successfully');
    } catch (error) {
      console.error('Email alert service initialization failed:', error);
    }
  }

  /**
   * Send critical alert
   * @param {string} subject - Alert subject
   * @param {string} message - Alert message
   * @param {Object} details - Additional details
   */
  async sendCriticalAlert(subject, message, details = {}) {
    if (!this.config.enabled) {
      console.log('Email alerts disabled, skipping alert:', subject);
      return;
    }

    try {
      const mailOptions = {
        from: this.config.from,
        to: this.config.to,
        subject: `🚨 CRITICAL: ${subject}`,
        html: this.generateCriticalAlertEmail(subject, message, details),
        priority: 'high',
        headers: {
          'X-Priority': '1',
          'X-MSMail-Priority': 'High'
        }
      };

      await this.transporter.sendMail(mailOptions);
      console.log(`Critical alert sent: ${subject}`);
    } catch (error) {
      console.error('Failed to send critical alert:', error);
    }
  }

  /**
   * Send warning alert
   * @param {string} subject - Alert subject
   * @param {string} message - Alert message
   * @param {Object} details - Additional details
   */
  async sendWarningAlert(subject, message, details = {}) {
    if (!this.config.enabled) {
      console.log('Email alerts disabled, skipping alert:', subject);
      return;
    }

    try {
      const mailOptions = {
        from: this.config.from,
        to: this.config.to,
        subject: `⚠️ WARNING: ${subject}`,
        html: this.generateWarningAlertEmail(subject, message, details),
        priority: 'normal'
      };

      await this.transporter.sendMail(mailOptions);
      console.log(`Warning alert sent: ${subject}`);
    } catch (error) {
      console.error('Failed to send warning alert:', error);
    }
  }

  /**
   * Generate HTML for critical alerts
   */
  generateCriticalAlertEmail(subject, message, details) {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Critical Alert: ${subject}</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #f8d7da; padding: 20px; border-radius: 5px; margin-bottom: 20px; }
          .title { color: #721c24; font-size: 24px; font-weight: bold; margin: 0; }
          .content { background: #ffffff; padding: 20px; border-radius: 5px; border: 1px solid #ddd; }
          .detail { margin: 10px 0; padding: 10px; background: #f8f9fa; border-radius: 3px; }
          .footer { margin-top: 20px; padding: 20px; background: #f8f9fa; border-radius: 5px; font-size: 12px; color: #666; }
          .timestamp { color: #999; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="title">🚨 Critical System Alert</div>
            <div class="timestamp">${new Date().toLocaleString()}</div>
          </div>
          
          <div class="content">
            <h2>${subject}</h2>
            <p>${message}</p>
            
            ${Object.keys(details).length > 0 ? `
              <h3>Details:</h3>
              ${Object.entries(details).map(([key, value]) => `
                <div class="detail">
                  <strong>${key}:</strong> ${value}
                </div>
              `).join('')}
            ` : ''}
          </div>
          
          <div class="footer">
            This is an automated alert from the Trust Education CRM System.
            <br>Please investigate immediately.
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Generate HTML for warning alerts
   */
  generateWarningAlertEmail(subject, message, details) {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Warning: ${subject}</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #fff3cd; padding: 20px; border-radius: 5px; margin-bottom: 20px; }
          .title { color: #856404; font-size: 24px; font-weight: bold; margin: 0; }
          .content { background: #ffffff; padding: 20px; border-radius: 5px; border: 1px solid #ddd; }
          .detail { margin: 10px 0; padding: 10px; background: #fef2f2; border-radius: 3px; }
          .footer { margin-top: 20px; padding: 20px; background: #fef2f2; border-radius: 5px; font-size: 12px; color: #666; }
          .timestamp { color: #999; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="title">⚠️ System Warning</div>
            <div class="timestamp">${new Date().toLocaleString()}</div>
          </div>
          
          <div class="content">
            <h2>${subject}</h2>
            <p>${message}</p>
            
            ${Object.keys(details).length > 0 ? `
              <h3>Details:</h3>
              ${Object.entries(details).map(([key, value]) => `
                <div class="detail">
                  <strong>${key}:</strong> ${value}
                </div>
              `).join('')}
            ` : ''}
          </div>
          
          <div class="footer">
            This is an automated alert from the Trust Education CRM System.
            <br>Please review this warning.
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Test email configuration
   */
  async testConfiguration() {
    try {
      const testMailOptions = {
        from: this.config.from,
        to: this.config.to,
        subject: 'Test Email - Trust Education CRM',
        html: '<p>This is a test email to verify the email alert system is working correctly.</p>'
      };

      await this.transporter.sendMail(testMailOptions);
      return { success: true, message: 'Test email sent successfully' };
    } catch (error) {
      console.error('Email configuration test failed:', error);
      return { success: false, message: error.message };
    }
  }
}

module.exports = EmailAlerts;
