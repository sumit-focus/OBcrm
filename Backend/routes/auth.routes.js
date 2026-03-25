const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');

// Public authentication routes
/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Authentication and Register management
 */

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new enterprise user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, name]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *               name: { type: string }
 *     responses:
 *       201:
 *         description: Registered successful
 */
router.post('/register', authController.register);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Login user into the platform
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200:
 *         description: Login active
 */
router.post('/login', authController.login);

module.exports = router;
