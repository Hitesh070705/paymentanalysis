const express = require('express');
const router = express.Router();

const accountController = require('../controllers/accountController');
const transactionController = require('../controllers/transactionController');
const { authenticate } = require('../middlewares/auth');
const { param } = require('express-validator');
const validate = require('../middlewares/validate');

/**
 * Validation for userId parameter
 */
const userIdValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer')
];

/**
 * @route   GET /api/wallet/:userId/balance
 * @desc    Get user's wallet balance
 * @access  Private
 */
router.get(
  '/:userId/balance',
  authenticate,
  userIdValidation,
  validate,
  accountController.getBalance
);

/**
 * @route   GET /api/wallet/:userId/transactions
 * @desc    Get user's transaction history
 * @access  Private
 */
router.get(
  '/:userId/transactions',
  authenticate,
  userIdValidation,
  validate,
  transactionController.getTransactionHistory
);

/**
 * @route   POST /api/wallet/low-balance/notify
 * @desc    Notify user about low balance (can be triggered by WebSocket or internal service)
 * @access  Internal or Authenticated
 */
router.post(
  '/low-balance/notify',
  authenticate,
  async (req, res) => {
    const { userId, currentBalance, threshold } = req.body;

    // This is a notification endpoint - in production, this would:
    // 1. Send push notification
    // 2. Send email
    // 3. Send SMS
    // 4. Emit WebSocket event

    try {
      const io = require('../index').io;
      
      // Emit low balance event via WebSocket
      io.to(`user_${userId}`).emit('wallet:low-balance', {
        userId,
        currentBalance,
        threshold,
        message: `Your wallet balance is low (₹${currentBalance}). Please recharge to continue using services.`,
        timestamp: new Date().toISOString()
      });

      res.json({
        success: true,
        message: 'Low balance notification sent',
        data: {
          userId,
          currentBalance,
          threshold,
          notificationSent: true
        }
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: {
          message: 'Failed to send notification',
          details: error.message
        }
      });
    }
  }
);

/**
 * @route   GET /api/wallet/health
 * @desc    Health check for wallet service
 * @access  Public
 */
router.get('/health', (req, res) => {
  res.json({ 
    success: true,
    message: 'Wallet service is running',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;