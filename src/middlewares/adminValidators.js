const { body, param, query } = require('express-validator');
const { TRANSACTION_TYPES, TRANSACTION_STATUS, TRANSACTION_DIRECTIONS } = require('../config/constants');

/**
 * Validation for adjusting balance
 */
const adjustBalanceValidation = [
  body('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  body('amount')
    .notEmpty()
    .withMessage('Amount is required')
    .isFloat({ min: 0.01 })
    .withMessage('Amount must be a positive number'),
  
  body('direction')
    .notEmpty()
    .withMessage('Direction is required')
    .isIn(Object.values(TRANSACTION_DIRECTIONS))
    .withMessage('Invalid direction. Must be CREDIT or DEBIT'),
  
  body('reason')
    .notEmpty()
    .withMessage('Reason is required')
    .isString()
    .withMessage('Reason must be a string')
    .isLength({ min: 10, max: 500 })
    .withMessage('Reason must be between 10 and 500 characters')
];

/**
 * Validation for updating transaction status
 */
const updateTransactionStatusValidation = [
  param('id')
    .notEmpty()
    .withMessage('Transaction ID is required')
    .isInt({ min: 1 })
    .withMessage('Transaction ID must be a positive integer'),
  
  body('status')
    .notEmpty()
    .withMessage('Status is required')
    .isIn(Object.values(TRANSACTION_STATUS))
    .withMessage('Invalid status'),
  
  body('reason')
    .notEmpty()
    .withMessage('Reason is required')
    .isString()
    .withMessage('Reason must be a string')
    .isLength({ min: 5, max: 500 })
    .withMessage('Reason must be between 5 and 500 characters')
];

module.exports = {
  adjustBalanceValidation,
  updateTransactionStatusValidation
};