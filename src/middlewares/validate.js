const { validationResult } = require('express-validator');
const ResponseHandler = require('../utils/responseHandler');

/**
 * Validate request based on validation chain
 */
const  validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const extractedErrors = errors.array().map(err => ({
      field: err.path || err.param,
      message: err.msg,
      value: err.value
    }));

    return ResponseHandler.validationError(res, extractedErrors);
  }

  next();
};

module.exports = validate;