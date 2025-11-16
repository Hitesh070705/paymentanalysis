const express = require('express');
const router = express.Router();

const internalController = require('../controllers/internalController');
const { authenticateInternal } = require('../middlewares/auth.js');
const validate = require('../middlewares/validate');
const {
  checkBalanceValidation,
  holdBalanceValidation,
  releaseHoldValidation,
  verifyAccountValidation,
  getHoldDetailsValidation,
  getUserHoldsValidation
} = require('../middlewares/internalValidators');

// All internal routes require internal API key
router.use(authenticateInternal);

/**
 * @route   POST /internal/balance/check
 * @desc    Check if user has sufficient balance
 * @access  Internal services only
 */
router.post(
  '/balance/check',
  checkBalanceValidation,
  validate,
  internalController.checkBalance
);

/**
 * @route   POST /internal/balance/hold
 * @desc    Hold balance for a session
 * @access  Internal services only
 */
router.post(
  '/balance/hold',
  holdBalanceValidation,
  validate,
  internalController.holdBalance
);

/**
 * @route   POST /internal/balance/release
 * @desc    Release a balance hold
 * @access  Internal services only
 */
router.post(
  '/balance/release',
  releaseHoldValidation,
  validate,
  internalController.releaseHold
);

/**
 * @route   GET /internal/balance/hold/:holdId
 * @desc    Get hold details
 * @access  Internal services only
 */
router.get(
  '/balance/hold/:holdId',
  getHoldDetailsValidation,
  validate,
  internalController.getHoldDetails
);

/**
 * @route   GET /internal/balance/holds/:userId
 * @desc    Get all holds for a user
 * @access  Internal services only
 */
router.get(
  '/balance/holds/:userId',
  getUserHoldsValidation,
  validate,
  internalController.getUserHolds
);

/**
 * @route   GET /internal/account/verify/:userId
 * @desc    Verify if account exists and is active
 * @access  Internal services only
 */
router.get(
  '/account/verify/:userId',
  verifyAccountValidation,
  validate,
  internalController.verifyAccount
);

module.exports = router;