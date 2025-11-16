const express = require('express');
const router = express.Router();

const adminController = require('../controllers/adminController');
const { authenticate, isAdmin } = require('../middlewares/auth.js');
const validate = require('../middlewares/validate');
const {
  adjustBalanceValidation,
  updateTransactionStatusValidation
} = require('../middlewares/adminValidators');

// All admin routes require authentication and admin role
router.use(authenticate);
router.use(isAdmin);

/**
 * @route   GET /api/admin/transactions
 * @desc    Get all transactions with filters
 * @access  Admin only
 */
router.get('/transactions', adminController.getAllTransactions);

/**
 * @route   GET /api/admin/revenue
 * @desc    Get revenue statistics
 * @access  Admin only
 */
router.get('/revenue', adminController.getRevenue);

/**
 * @route   POST /api/admin/adjustment
 * @desc    Manually adjust user balance
 * @access  Admin only
 */
router.post(
  '/adjustment',
  adjustBalanceValidation,
  validate,
  adminController.adjustBalance
);

/**
 * @route   GET /api/admin/disputes
 * @desc    Get disputed transactions
 * @access  Admin only
 */
router.get('/disputes', adminController.getDisputedTransactions);

/**
 * @route   PATCH /api/admin/transaction/:id/status
 * @desc    Update transaction status
 * @access  Admin only
 */
router.patch(
  '/transaction/:id/status',
  updateTransactionStatusValidation,
  validate,
  adminController.updateTransactionStatus
);

/**
 * @route   GET /api/admin/stats
 * @desc    Get platform statistics
 * @access  Admin only
 */
router.get('/stats', adminController.getPlatformStats);

module.exports = router;