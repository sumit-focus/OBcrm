const ORIGINAL_ENV = process.env;

const buildBaseEnv = () => ({
  ...ORIGINAL_ENV,
  NODE_ENV: 'production',
  PORT: '5000',
  MONGO_URI: 'mongodb://127.0.0.1:27017/trust-education-crm-test',
  JWT_SECRET: '12345678901234567890',
  FRONTEND_URL: 'https://app.example.com',
  FRONTEND_URLS: '',
  ALLOW_MONGOLESS_STARTUP: 'false',
  EMAIL_DELIVERY_MODE: 'smtp',
  PLATFORM_NAME: 'Trust Education CRM',
  TENANT_ADMIN_INVITE_TTL_HOURS: '72',
});

describe('production email configuration validation', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
    jest.resetModules();
    jest.restoreAllMocks();
    jest.unmock('fs');
    jest.unmock('dotenv');
  });

  it('keeps startup env loading alive when required SMTP settings are missing in production', () => {
    process.env = {
      ...buildBaseEnv(),
      SMTP_HOST: '',
      SMTP_PORT: '587',
      SMTP_USER: '',
      SMTP_PASS: '',
      EMAIL_FROM: '',
    };

    jest.doMock('fs', () => ({
      existsSync: () => false,
    }));
    jest.doMock('dotenv', () => ({
      config: jest.fn(),
    }));

    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    let loadedEnv;
    jest.isolateModules(() => {
      const { loadEnv } = require('../src/config/loadEnv');
      loadedEnv = loadEnv();
    });

    expect(loadedEnv.EMAIL_DELIVERY_MODE).toBe('smtp');
    expect(loadedEnv.EMAIL_STARTUP_WARNINGS).toEqual(
      expect.arrayContaining([
        expect.stringContaining('SMTP delivery is not launch-ready'),
      ])
    );
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[env] Non-fatal email configuration issue(s)',
      expect.objectContaining({
        mode: 'smtp',
      })
    );
  });

  it('accepts a fully configured SMTP production environment', () => {
    process.env = {
      ...buildBaseEnv(),
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'mailer@example.com',
      SMTP_PASS: 'secret-password',
      EMAIL_FROM: 'Trust Education CRM <mailer@example.com>',
    };

    jest.doMock('fs', () => ({
      existsSync: () => false,
    }));
    jest.doMock('dotenv', () => ({
      config: jest.fn(),
    }));

    let loadedEnv;
    jest.isolateModules(() => {
      const { loadEnv } = require('../src/config/loadEnv');
      loadedEnv = loadEnv();
    });

    expect(loadedEnv.EMAIL_DELIVERY_MODE).toBe('smtp');
    expect(loadedEnv.SMTP_HOST).toBe('smtp.example.com');
    expect(loadedEnv.SMTP_PORT).toBe(587);
    expect(loadedEnv.EMAIL_FROM).toBe('Trust Education CRM <mailer@example.com>');
  });

  it('keeps startup env loading alive when EMAIL_FROM is invalid in production SMTP mode', () => {
    process.env = {
      ...buildBaseEnv(),
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'mailer@example.com',
      SMTP_PASS: 'secret-password',
      EMAIL_FROM: 'not-a-real-address',
    };

    jest.doMock('fs', () => ({
      existsSync: () => false,
    }));
    jest.doMock('dotenv', () => ({
      config: jest.fn(),
    }));

    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    let loadedEnv;
    jest.isolateModules(() => {
      const { loadEnv } = require('../src/config/loadEnv');
      loadedEnv = loadEnv();
    });

    expect(loadedEnv.EMAIL_STARTUP_WARNINGS).toEqual(
      expect.arrayContaining([
        expect.stringContaining('EMAIL_FROM must contain a valid sender email address'),
      ])
    );
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('still fails fast when a critical auth setting is missing', () => {
    process.env = {
      ...buildBaseEnv(),
      JWT_SECRET: '',
    };

    jest.doMock('fs', () => ({
      existsSync: () => false,
    }));
    jest.doMock('dotenv', () => ({
      config: jest.fn(),
    }));

    const exitSpy = jest.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`process.exit:${code}`);
    });

    expect(() => {
      jest.isolateModules(() => {
        const { loadEnv } = require('../src/config/loadEnv');
        loadEnv();
      });
    }).toThrow('process.exit:1');

    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});
