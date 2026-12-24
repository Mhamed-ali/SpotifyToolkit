const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');

// Spotify Auth Routes
router.get('/login', authController.login);
router.get('/callback', authController.callback);
router.post('/session', authController.createAccessToken);
router.post('/logout', authController.logout);

module.exports = router;
