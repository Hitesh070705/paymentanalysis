const { body, param, query } = require('express-validator');
const { ACCOUNT_ROLES } = require('../config/constants');

/**
 * Validation for checking balance
 */
const checkBalanceValidation = [
  body('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  body('requiredAmount')
    .notEmpty()
    .withMessage('Required amount is required')
    .isFloat({ min: 0 })
    .withMessage('Required amount must be a non-negative number'),
  
  body('role')
    .optional()
    .isIn(Object.values(ACCOUNT_ROLES))
    .withMessage('Invalid role')
];

/**
 * Validation for holding balance
 */
const holdBalanceValidation = [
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
  
  body('sessionId')
    .notEmpty()
    .withMessage('Session ID is required')
    .isString()
    .withMessage('Session ID must be a string'),
  
  body('expiresIn')
    .optional()
    .isInt({ min: 60, max: 86400 })
    .withMessage('Expires in must be between 60 and 86400 seconds')
];

/**
 * Validation for releasing hold
 */
const releaseHoldValidation = [
  body('holdId')
    .notEmpty()
    .withMessage('Hold ID is required')
    .isString()
    .withMessage('Hold ID must be a string'),
  
  body('sessionId')
    .optional()
    .isString()
    .withMessage('Session ID must be a string')
];

/**
 * Validation for verifying account
 */
const verifyAccountValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  query('role')
    .optional()
    .isIn(Object.values(ACCOUNT_ROLES))
    .withMessage('Invalid role')
];

/**
 * Validation for getting hold details
 */
const getHoldDetailsValidation = [
  param('holdId')
    .notEmpty()
    .withMessage('Hold ID is required')
    .isString()
    .withMessage('Hold ID must be a string')
];

/**
 * Validation for getting user holds
 */
const getUserHoldsValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer')
];

module.exports = {
  checkBalanceValidation,
  holdBalanceValidation,
  releaseHoldValidation,
  verifyAccountValidation,
  getHoldDetailsValidation,
  getUserHoldsValidation
};