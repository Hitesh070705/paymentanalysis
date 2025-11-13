const { body, param, query } = require('express-validator');
const { TRANSACTION_STATUS, BUSINESS_CONFIG } = require('../config/constants');

/**
 * Validation for initiating payout
 */
const initiatePayoutValidation = [
  body('expertId')
    .notEmpty()
    .withMessage('Expert ID is required')
    .isInt({ min: 1 })
    .withMessage('Expert ID must be a positive integer'),
  
  body('amount')
    .notEmpty()
    .withMessage('Amount is required')
    .isFloat({ min: BUSINESS_CONFIG.MIN_PAYOUT_AMOUNT })
    .withMessage(`Amount must be at least ${BUSINESS_CONFIG.MIN_PAYOUT_AMOUNT}`),
  
  body('bankAccount')
    .notEmpty()
    .withMessage('Bank account details are required')
    .isObject()
    .withMessage('Bank account must be an object'),
  
  body('bankAccount.accountHolderName')
    .notEmpty()
    .withMessage('Account holder name is required')
    .isString()
    .withMessage('Account holder name must be a string')
    .isLength({ min: 3, max: 100 })
    .withMessage('Account holder name must be between 3 and 100 characters'),
  
  body('bankAccount.accountNumber')
    .notEmpty()
    .withMessage('Account number is required')
    .isString()
    .withMessage('Account number must be a string')
    .isLength({ min: 9, max: 18 })
    .withMessage('Account number must be between 9 and 18 digits'),
  
  body('bankAccount.ifsc')
    .notEmpty()
    .withMessage('IFSC code is required')
    .isString()
    .withMessage('IFSC code must be a string')
    .isLength({ min: 11, max: 11 })
    .withMessage('IFSC code must be exactly 11 characters')
    .matches(/^[A-Z]{4}0[A-Z0-9]{6}$/)
    .withMessage('Invalid IFSC code format'),
  
  body('bankAccount.phone')
    .optional()
    .isString()
    .withMessage('Phone must be a string')
    .matches(/^[6-9]\d{9}$/)
    .withMessage('Invalid phone number format')
];

/**
 * Validation for getting payout status
 */
const getPayoutStatusValidation = [
  param('payoutId')
    .notEmpty()
    .withMessage('Payout ID is required')
    .isString()
    .withMessage('Payout ID must be a string')
];

/**
 * Validation for getting payout history
 */
const getPayoutHistoryValidation = [
  param('expertId')
    .notEmpty()
    .withMessage('Expert ID is required')
    .isInt({ min: 1 })
    .withMessage('Expert ID must be a positive integer'),
  
  query('status')
    .optional()
    .isIn(Object.values(TRANSACTION_STATUS))
    .withMessage('Invalid status'),
  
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
 * Validation for adding bank account
 */
const addBankAccountValidation = [
  body('expertId')
    .notEmpty()
    .withMessage('Expert ID is required')
    .isInt({ min: 1 })
    .withMessage('Expert ID must be a positive integer'),
  
  body('accountHolderName')
    .notEmpty()
    .withMessage('Account holder name is required')
    .isString()
    .withMessage('Account holder name must be a string')
    .isLength({ min: 3, max: 100 })
    .withMessage('Account holder name must be between 3 and 100 characters'),
  
  body('accountNumber')
    .notEmpty()
    .withMessage('Account number is required')
    .isString()
    .withMessage('Account number must be a string')
    .isLength({ min: 9, max: 18 })
    .withMessage('Account number must be between 9 and 18 digits')
    .matches(/^\d+$/)
    .withMessage('Account number must contain only digits'),
  
  body('ifsc')
    .notEmpty()
    .withMessage('IFSC code is required')
    .isString()
    .withMessage('IFSC code must be a string')
    .isLength({ min: 11, max: 11 })
    .withMessage('IFSC code must be exactly 11 characters')
    .matches(/^[A-Z]{4}0[A-Z0-9]{6}$/)
    .withMessage('Invalid IFSC code format'),
  
  body('accountType')
    .optional()
    .isIn(['savings', 'current'])
    .withMessage('Account type must be savings or current'),
  
  body('phone')
    .optional()
    .isString()
    .withMessage('Phone must be a string')
    .matches(/^[6-9]\d{9}$/)
    .withMessage('Invalid phone number format')
];

/**
 * Validation for getting eligible amount
 */
const getEligibleAmountValidation = [
  param('expertId')
    .notEmpty()
    .withMessage('Expert ID is required')
    .isInt({ min: 1 })
    .withMessage('Expert ID must be a positive integer')
];

module.exports = {
  initiatePayoutValidation,
  getPayoutStatusValidation,
  getPayoutHistoryValidation,
  addBankAccountValidation,
  getEligibleAmountValidation
};