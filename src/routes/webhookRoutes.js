const express = require('express');
const router = express.Router();

const webhookController = require('../controllers/webhookController');
const { webhookLimiter } = require('../middlewares/rateLimiter');
const { authenticate, isAdmin } = require('../middlewares/auth.js');

/**
 * @route   POST /webhooks/razorpay/payment
 * @desc    Handle Razorpay payment webhooks
 * @access  Public (verified via signature)
 */
router.post(
  '/razorpay/payment',
  webhookLimiter,
  webhookController.handleRazorpayPaymentWebhook
);

/**
 * @route   POST /webhooks/razorpay/payout
 * @desc    Handle Razorpay payout webhooks
 * @access  Public (verified via signature)
 */
router.post(
  '/razorpay/payout',
  webhookLimiter,
  webhookController.handleRazorpayPayoutWebhook
);

/**
 * @route   GET /webhooks/stats
 * @desc    Get webhook statistics
 * @access  Admin only
 */
router.get(
  '/stats',
  authenticate,
  isAdmin,
  webhookController.getWebhookStats
);

/**
 * @route   POST /webhooks/test
 * @desc    Test webhook endpoint (development only)
 * @access  Public (development only)
 */

router.post(
  '/test',
  webhookController.testWebhook
);

module.exports = router;