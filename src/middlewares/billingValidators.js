const { body, param } = require('express-validator');
const { SESSION_TYPES } = require('../config/constants');

/**
 * Validation for starting session
 */
const startSessionValidation = [
  body('sessionId')
    .notEmpty()
    .withMessage('Session ID is required')
    .isString()
    .withMessage('Session ID must be a string'),
  
  body('sessionType')
    .notEmpty()
    .withMessage('Session type is required')
    .isIn(Object.values(SESSION_TYPES))
    .withMessage('Invalid session type. Must be CHAT or CALL'),
  
  body('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  body('expertId')
    .notEmpty()
    .withMessage('Expert ID is required')
    .isInt({ min: 1 })
    .withMessage('Expert ID must be a positive integer'),
  
  body('ratePerMinute')
    .notEmpty()
    .withMessage('Rate per minute is required')
    .isFloat({ min: 0.01 })
    .withMessage('Rate per minute must be a positive number')
];

/**
 * Validation for deducting amount
 */
const deductValidation = [
  body('sessionId')
    .notEmpty()
    .withMessage('Session ID is required')
    .isString()
    .withMessage('Session ID must be a string'),
  
  body('minutes')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Minutes must be a positive integer')
];

/**
 * Validation for crediting expert
 */
const creditExpertValidation = [
  body('billingRecordId')
    .notEmpty()
    .withMessage('Billing record ID is required')
    .isInt({ min: 1 })
    .withMessage('Billing record ID must be a positive integer'),
  
  body('commissionPercentage')
    .optional()
    .isFloat({ min: 0, max: 100 })
    .withMessage('Commission percentage must be between 0 and 100')
];

/**
 * Validation for ending session
 */
const endSessionValidation = [
  body('sessionId')
    .notEmpty()
    .withMessage('Session ID is required')
    .isString()
    .withMessage('Session ID must be a string'),
  
  body('commissionPercentage')
    .optional()
    .isFloat({ min: 0, max: 100 })
    .withMessage('Commission percentage must be between 0 and 100')
];

/**
 * Validation for getting session details
 */
const getSessionDetailsValidation = [
  param('sessionId')
    .notEmpty()
    .withMessage('Session ID is required')
    .isString()
    .withMessage('Session ID must be a string')
];

module.exports = {
  startSessionValidation,
  deductValidation,
  creditExpertValidation,
  endSessionValidation,
  getSessionDetailsValidation
};