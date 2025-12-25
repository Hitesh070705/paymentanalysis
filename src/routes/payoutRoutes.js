const express = require('express');
const router = express.Router();

const payoutController = require('../controllers/payoutController');
const { authenticate, isExpert } = require('../middlewares/auth.js');
const { webhookLimiter } = require('../middlewares/rateLimiter');
const validate = require('../middlewares/validate');
const {
  initiatePayoutValidation,
  getPayoutStatusValidation,
  getPayoutHistoryValidation,
  addBankAccountValidation,
  getEligibleAmountValidation
} = require('../middlewares/payoutValidators');

/**
 * @route   POST /api/payout/initiate
 * @desc    Initiate payout to expert/listener's bank account
 * @access  Private (Expert/Listener only)
 */
router.post(
  '/initiate',
  authenticate,
  initiatePayoutValidation,
  validate,
  payoutController.initiatePayout
);

/**
 * @route   GET /api/payout/status/:payoutId
 * @desc    Get payout status from Razorpay
 * @access  Private
 */
router.get(
  '/status/:payoutId',
  authenticate,
  getPayoutStatusValidation,
  validate,
  payoutController.getPayoutStatus
);

/**
 * @route   POST /api/payout/webhook
 * @desc    Handle Razorpay payout webhook events
 * @access  Public (verified via signature)
 */
router.post(
  '/webhook',
  webhookLimiter,
  payoutController.handleWebhook
);

/**
 * @route   GET /api/payout/history/:expertId
 * @desc    Get payout history for expert/listener
 * @access  Private (Expert/Listener only)
 */
router.get(
  '/history/:expertId',
  authenticate,
  getPayoutHistoryValidation,
  validate,
  payoutController.getPayoutHistory
);

/**
 * @route   POST /api/payout/bank-account
 * @desc    Add or update expert/listener's bank account details
 * @access  Private (Expert/Listener only)
 */
router.post(
  '/bank-account',
  authenticate,
  addBankAccountValidation,
  validate,
  payoutController.addBankAccount
);

/**
 * @route   GET /api/payout/eligible-amount/:expertId
 * @desc    Get eligible amount for payout
 * @access  Private (Expert only)
 */
router.get(
  '/eligible-amount/:expertId',
  authenticate,
  getEligibleAmountValidation,
  validate,
  payoutController.getEligibleAmount
);

module.exports = router;