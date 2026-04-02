const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser'); // ✅ ADDED
const connectDB = require('./config/db'); // Assuming db connection file

// Connect to Database
connectDB();

const app = express();

// --- Middlewares ---
app.use(helmet());

// ✅ FIX: Implement a robust, multi-origin CORS policy
const allowedOrigins = (process.env.FRONTEND_URLS || process.env.FRONTEND_URL || '')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);

if (allowedOrigins.length === 0 && process.env.NODE_ENV === 'production') {
  console.error('CRITICAL: No FRONTEND_URL or FRONTEND_URLS configured for CORS. Requests will be blocked.');
}

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, Postman, or curl) and in development
    if (!origin || process.env.NODE_ENV === 'development') return callback(null, true);
    if (allowedOrigins.indexOf(origin) === -1) {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true,
}));

app.use(express.json());
app.use(cookieParser()); // ✅ ADDED: To parse cookies
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// --- Define Routes ---
// app.use('/api/auth', require('./routes/auth'));
// ... other routes

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server started on port ${PORT}`));
