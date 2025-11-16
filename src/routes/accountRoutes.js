const express = require('express');
const router = express.Router();

const accountController = require('../controllers/accountController');
const { authenticate, isAdmin } = require('../middlewares/auth.js');
const validate = require('../middlewares/validate');
const {
  createAccountValidation,
  getAccountValidation,
  updateStatusValidation
} = require('../middlewares/accountValidators');

/**
 * @route   POST /api/accounts/create
 * @desc    Create a new payment account
 * @access  Public (should be called from user service on registration)
 */
router.post(
  '/create',
  createAccountValidation,
  validate,
  accountController.createAccount
);

/**
 * @route   GET /api/accounts/:userId
 * @desc    Get account details by userId
 * @access  Private
 */
router.get(
  '/:userId',
  authenticate,
  getAccountValidation,
  validate,
  accountController.getAccount
);

/**
 * @route   GET /api/accounts/:userId/balance
 * @desc    Get account balance
 * @access  Private
 */
router.get(
  '/:userId/balance',
  authenticate,
  getAccountValidation,
  validate,
  accountController.getBalance
);

/**
 * @route   GET /api/accounts/:userId/stats
 * @desc    Get account with statistics
 * @access  Private
 */
router.get(
  '/:userId/stats',
  authenticate,
  getAccountValidation,
  validate,
  accountController.getAccountStats
);

/**
 * @route   PATCH /api/accounts/:userId/status
 * @desc    Update account status (activate/deactivate)
 * @access  Admin only
 */
router.patch(
  '/:userId/status',
  authenticate,
  isAdmin,
  updateStatusValidation,
  validate,
  accountController.updateStatus
);

/**
 * @route   GET /api/accounts
 * @desc    Get all accounts (with filters)
 * @access  Admin only
 */
router.get(
  '/',
  authenticate,
  isAdmin,
  accountController.getAllAccounts
);

module.exports = router;