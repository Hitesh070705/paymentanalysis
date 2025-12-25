const { body, param, query } = require('express-validator');
const { ACCOUNT_ROLES } = require('../config/constants');

/**
 * Validation for creating account
 */
const createAccountValidation = [
  body('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  body('role')
    .notEmpty()
    .withMessage('Role is required')
    .isIn(Object.values(ACCOUNT_ROLES))
    .withMessage('Invalid role. Must be USER, EXPERT, or LISTENER'),
  
  body('currency')
    .optional()
    .isString()
    .isLength({ min: 3, max: 3 })
    .withMessage('Currency must be a 3-letter code')
];

/**
 * Validation for getting account
 */
const getAccountValidation = [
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
 * Validation for updating account status
 */
const updateStatusValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isInt({ min: 1 })
    .withMessage('User ID must be a positive integer'),
  
  body('isActive')
    .notEmpty()
    .withMessage('isActive is required')
    .isBoolean()
    .withMessage('isActive must be a boolean'),
  
  body('reason')
    .optional()
    .isString()
    .withMessage('Reason must be a string')
];

module.exports = {
  createAccountValidation,
  getAccountValidation,
  updateStatusValidation
};