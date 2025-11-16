const express = require('express');
const router = express.Router();

const rechargeController = require('../controllers/rechargeController');
const { authenticate } = require('../middlewares/auth.js');
const { paymentLimiter, webhookLimiter } = require('../middlewares/rateLimiter');
const validate = require('../middlewares/validate');
const {
  initiateRechargeValidation,
  verifyPaymentValidation,
  getRechargeHistoryValidation
} = require('../middlewares/rechargeValidators');

/**
 * @route   POST /api/recharge/initiate
 * @desc    Initiate recharge order (create Razorpay order)
 * @access  Private
 */
router.post(
  '/initiate',
  authenticate,
  paymentLimiter,
  initiateRechargeValidation,
  validate,
  rechargeController.initiateRecharge
);

/**
 * @route   POST /api/recharge/verify
 * @desc    Verify payment signature and update balance
 * @access  Private
 */
router.post(
  '/verify',
  authenticate,
  paymentLimiter,
  verifyPaymentValidation,
  validate,
  rechargeController.verifyPayment
);

/**
 * @route   GET /api/recharge/history/:userId
 * @desc    Get recharge history for a user
 * @access  Private
 */
router.get(
  '/history/:userId',
  authenticate,
  getRechargeHistoryValidation,
  validate,
  rechargeController.getRechargeHistory
);

/**
 * @route   POST /api/recharge/webhook
 * @desc    Handle Razorpay webhook events
 * @access  Public (verified via signature)
 */
router.post(
  '/webhook',
  webhookLimiter,
  rechargeController.handleWebhook
);

module.exports = router;