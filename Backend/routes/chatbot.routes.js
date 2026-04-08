const express = require('express');
const chatbotController = require('../controllers/chatbot.controller');

const router = express.Router();

router.post('/query', chatbotController.queryTenantChatbot);

module.exports = router;
