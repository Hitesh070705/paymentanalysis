const { body, param, query } = require('express-validator');
const { TRANSACTION_TYPES, TRANSACTION_STATUS, TRANSACTION_DIRECTIONS } = require('../config/constants');

/**
 * Validation for getting user transactions
 */
const getUserTransactionsValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  query('type')
    .optional()
    .isIn(Object.values(TRANSACTION_TYPES))
    .withMessage('Invalid transaction type'),
  
  query('status')
    .optional()
    .isIn(Object.values(TRANSACTION_STATUS))
    .withMessage('Invalid transaction status'),
  
  query('direction')
    .optional()
    .isIn(Object.values(TRANSACTION_DIRECTIONS))
    .withMessage('Invalid transaction direction'),
  
  query('fromDate')
    .optional()
    .isISO8601()
    .withMessage('From date must be a valid ISO date'),
  
  query('toDate')
    .optional()
    .isISO8601()
    .withMessage('To date must be a valid ISO date'),
  
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
];

/**
 * Validation for getting transaction details
 */
const getTransactionDetailsValidation = [
  param('transactionId')
    .notEmpty()
    .withMessage('Transaction ID is required')
    .isInt({ min: 1 })
    .withMessage('Transaction ID must be a positive integer')
];

/**
 * Validation for processing refund
 */
const refundValidation = [
  body('transactionId')
    .notEmpty()
    .withMessage('Transaction ID is required')
    .isInt({ min: 1 })
    .withMessage('Transaction ID must be a positive integer'),
  
  body('amount')
    .notEmpty()
    .withMessage('Refund amount is required')
    .isFloat({ min: 0.01 })
    .withMessage('Refund amount must be a positive number'),
  
  body('reason')
    .notEmpty()
    .withMessage('Refund reason is required')
    .isString()
    .withMessage('Refund reason must be a string')
    .isLength({ min: 10, max: 500 })
    .withMessage('Refund reason must be between 10 and 500 characters'),
  
  body('refundToSource')
    .optional()
    .isBoolean()
    .withMessage('refundToSource must be a boolean')
];

/**
 * Validation for getting pending transactions
 */
const getPendingTransactionsValidation = [
  query('olderThan')
    .optional()
    .isInt({ min: 1 })
    .withMessage('olderThan must be a positive integer (minutes)'),
  
  query('type')
    .optional()
    .isIn(Object.values(TRANSACTION_TYPES))
    .withMessage('Invalid transaction type')
];

/**
 * Validation for updating transaction status
 */
const updateTransactionStatusValidation = [
  param('transactionId')
    .notEmpty()
    .withMessage('Transaction ID is required')
    .isInt({ min: 1 })
    .withMessage('Transaction ID must be a positive integer'),
  
  body('status')
    .notEmpty()
    .withMessage('Status is required')
    .isIn(Object.values(TRANSACTION_STATUS))
    .withMessage('Invalid transaction status'),
  
  body('metadata')
    .optional()
    .isObject()
    .withMessage('Metadata must be an object')
];

/**
 * Validation for getting transaction stats
 */
const getTransactionStatsValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  query('fromDate')
    .optional()
    .isISO8601()
    .withMessage('From date must be a valid ISO date'),
  
  query('toDate')
    .optional()
    .isISO8601()
    .withMessage('To date must be a valid ISO date')
];

module.exports = {
  getUserTransactionsValidation,
  getTransactionDetailsValidation,
  refundValidation,
  getPendingTransactionsValidation,
  updateTransactionStatusValidation,
  getTransactionStatsValidation
};