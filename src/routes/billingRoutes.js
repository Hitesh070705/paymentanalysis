const express = require('express');
const router = express.Router();

const billingController = require('../controllers/billingController');
const { authenticate } = require('../middlewares/auth.js');
const validate = require('../middlewares/validate');
const {
  startSessionValidation,
  deductValidation,
  creditExpertValidation,
  endSessionValidation,
  getSessionDetailsValidation
} = require('../middlewares/billingValidators');

/**
 * @route   POST /api/billing/session/start
 * @desc    Start a billing session for chat/call
 * @access  Private
 */
router.post(
  '/session/start',
  authenticate,
  startSessionValidation,
  validate,
  billingController.startSession
);

/**
 * @route   POST /api/billing/session/deduct
 * @desc    Deduct amount per minute
 * @access  Private
 */
router.post(
  '/session/deduct',
  authenticate,
  deductValidation,
  validate,
  billingController.deductPerMinute
);

/**
 * @route   POST /api/billing/session/credit-expert
 * @desc    Credit expert/listener with earnings
 * @access  Private
 */
router.post(
  '/session/credit-expert',
  authenticate,
  creditExpertValidation,
  validate,
  billingController.creditExpert
);

/**
 * @route   POST /api/billing/session/end
 * @desc    End billing session
 * @access  Private
 */
router.post(
  '/session/end',
  authenticate,
  endSessionValidation,
  validate,
  billingController.endSession
);

/**
 * @route   GET /api/billing/session/:sessionId
 * @desc    Get billing session details
 * @access  Private
 */
router.get(
  '/session/:sessionId',
  authenticate,
  getSessionDetailsValidation,
  validate,
  billingController.getSessionDetails
);

module.exports = router;