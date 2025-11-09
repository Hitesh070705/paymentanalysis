const { body, param, query } = require('express-validator');
const { TRANSACTION_STATUS, BUSINESS_CONFIG } = require('../config/constants');

/**
 * Validation for initiating recharge
 */
const initiateRechargeValidation = [
  body('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  body('amount')
    .notEmpty()
    .withMessage('Amount is required')
    .isFloat({ min: BUSINESS_CONFIG.MIN_RECHARGE_AMOUNT })
    .withMessage(`Amount must be at least ${BUSINESS_CONFIG.MIN_RECHARGE_AMOUNT}`),
  
  body('currency')
    .optional()
    .isString()
    .isLength({ min: 3, max: 3 })
    .withMessage('Currency must be a 3-letter code')
    .toUpperCase()
];

/**
 * Validation for verifying payment
 */
const verifyPaymentValidation = [
  body('orderId')
    .notEmpty()
    .withMessage('Order ID is required')
    .isString()
    .withMessage('Order ID must be a string'),
  
  body('paymentId')
    .notEmpty()
    .withMessage('Payment ID is required')
    .isString()
    .withMessage('Payment ID must be a string'),
  
  body('signature')
    .notEmpty()
    .withMessage('Signature is required')
    .isString()
    .withMessage('Signature must be a string'),
  
  body('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer')
];

/**
 * Validation for getting recharge history
 */
const getRechargeHistoryValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  
  query('status')
    .optional()
    .isIn(Object.values(TRANSACTION_STATUS))
    .withMessage('Invalid transaction status'),
  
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
  initiateRechargeValidation,
  verifyPaymentValidation,
  getRechargeHistoryValidation
};