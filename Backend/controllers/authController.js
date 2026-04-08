const User = require('../models/User'); // Assuming User model
const jwt = require('jsonwebtoken');

// @desc    Login user & get token
// @route   POST /api/auth/login
const loginUser = async (req, res) => {
  const { email, password } = req.body;

  // ... (Find user and validate password logic)
  const user = await User.findOne({ email });
  if (user && (await user.matchPassword(password))) {
    const payload = {
      id: user._id,
      companyId: user.companyId, // Ensure companyId is in the payload
      role: user.role,
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: '1d',
    });

    // ✅ FIX: Set token in an HttpOnly cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production', // Use secure cookies in production
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    // ❌ REMOVED: Do not send token in the response body
    res.status(200).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    });
  } else {
    res.status(401).json({ message: 'Invalid email or password' });
  }
};

// @desc    Logout user
// @route   POST /api/auth/logout
const logoutUser = (req, res) => {
  // ✅ FIX: Clear the HttpOnly cookie
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0),
  });
  res.status(200).json({ message: 'Logged out successfully' });
};

module.exports = { loginUser, logoutUser };