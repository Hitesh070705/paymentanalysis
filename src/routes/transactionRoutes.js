const express = require('express');
const router = express.Router();

const transactionController = require('../controllers/transactionController');
const { authenticate, isAdmin } = require('../middlewares/auth.js');
const validate = require('../middlewares/validate');
const {
  getUserTransactionsValidation,
  getTransactionDetailsValidation,
  refundValidation,
  getPendingTransactionsValidation,
  updateTransactionStatusValidation,
  getTransactionStatsValidation
} = require('../middlewares/transactionValidators');

/**
 * @route   GET /api/transactions/pending
 * @desc    Get pending transactions (admin only)
 * @access  Admin
 */
router.get(
  '/pending',
  authenticate,
  isAdmin,
  getPendingTransactionsValidation,
  validate,
  transactionController.getPendingTransactions
);

/**
 * @route   POST /api/transactions/refund
 * @desc    Process refund for a transaction
 * @access  Admin
 */
router.post(
  '/refund',
  authenticate,
  isAdmin,
  refundValidation,
  validate,
  transactionController.processRefund
);

/**
 * @route   GET /api/transactions/:userId
 * @desc    Get all transactions for a user
 * @access  Private
 */
router.get(
  '/:userId',
  authenticate,
  getUserTransactionsValidation,
  validate,
  transactionController.getUserTransactions
);

/**
 * @route   GET /api/transactions/:userId/stats
 * @desc    Get transaction statistics for a user
 * @access  Private
 */
router.get(
  '/:userId/stats',
  authenticate,
  getTransactionStatsValidation,
  validate,
  transactionController.getTransactionStats
);

/**
 * @route   GET /api/transactions/:transactionId/details
 * @desc    Get transaction details by ID
 * @access  Private
 */
router.get(
  '/:transactionId/details',
  authenticate,
  getTransactionDetailsValidation,
  validate,
  transactionController.getTransactionDetails
);

/**
 * @route   PATCH /api/transactions/:transactionId/status
 * @desc    Update transaction status (admin only)
 * @access  Admin
 */
router.patch(
  '/:transactionId/status',
  authenticate,
  isAdmin,
  updateTransactionStatusValidation,
  validate,
  transactionController.updateTransactionStatus
);

module.exports = router;