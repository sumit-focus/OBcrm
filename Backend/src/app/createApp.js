const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const { buildOriginList, isOriginAllowed } = require('../../utils/origins');
const { registerRoutes } = require('./registerRoutes');

function createApp({ nodeEnv = process.env.NODE_ENV || 'development' } = {}) {
  const app = express();
  const isProduction = nodeEnv === 'production';
  const allowedOrigins = buildOriginList();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security Middlewares
  app.use(helmet());
  app.use(mongoSanitize());
  app.use(compression());

  // Global Rate Limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 300, // Limit each IP to 300 requests per windowMs
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests from this IP. Please try again later.',
    },
    skip: (req) => {
      // Optional: skip rate limiting for internal/specific paths if needed
      return req.path === '/health' || req.path === '/';
    },
  });

  if (isProduction) {
    app.use('/api', limiter);
  }

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }

        if (isOriginAllowed(origin, allowedOrigins)) {
          return callback(null, true);
        }

        if (!nodeEnv.includes('prod')) {
          return callback(null, true);
        }

        return callback(new Error(`CORS: Origin ${origin} not allowed`), false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Tenant-Id'],
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(require('cookie-parser')());
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(morgan(isProduction ? 'combined' : 'dev'));

  app.get('/', (req, res) => {
    res.status(200).json({
      status: 'success',
      message: 'Trust Education CRM API Running',
      environment: nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/health', (req, res) => {
    const mongoose = require('mongoose');
    const isMongoConnected = mongoose.connection.readyState === 1;
    const isMongoConfigured = Boolean(process.env.MONGO_URI);

    const statusCode = !isMongoConfigured ? 200 : isMongoConnected ? 200 : 503;

    res.status(statusCode).json({
      status: !isMongoConfigured ? 'warning' : isMongoConnected ? 'healthy' : 'degraded',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      mongo: !isMongoConfigured ? 'not_configured' : isMongoConnected ? 'connected' : 'disconnected',
    });
  });

  // Mirror health check under /api/health for platform probes that expect it
  app.get('/api/health', (req, res) => {
    const mongoose = require('mongoose');
    const isMongoConnected = mongoose.connection.readyState === 1;
    const isMongoConfigured = Boolean(process.env.MONGO_URI);

    const statusCode = !isMongoConfigured ? 200 : isMongoConnected ? 200 : 503;

    res.status(statusCode).json({
      status: !isMongoConfigured ? 'warning' : isMongoConnected ? 'healthy' : 'degraded',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      mongo: !isMongoConfigured ? 'not_configured' : isMongoConnected ? 'connected' : 'disconnected',
    });
  });

  // Test endpoint
  app.get('/test', (req, res) => {
    console.log('TEST ENDPOINT HIT');
    res.json({ message: 'Test endpoint working', timestamp: new Date().toISOString() });
  });

  const { setupSwagger } = require('../config/swagger');
  setupSwagger(app);

  registerRoutes(app);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: `Endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error('SERVER ERROR:', err);
    const statusCode = err.statusCode || err.status || 500;
    res.status(statusCode).json({
      success: false,
      message: err.message || 'Internal Server Error',
      error: isProduction ? undefined : err.stack,
    });
  });

  return {
    app,
    allowedOrigins,
  };
}

module.exports = {
  createApp,
};
