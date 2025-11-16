const logger = require('../utils/logger');
const ResponseHandler = require('../utils/responseHandler');
const { AppError } = require('../utils/errors');

/**
 * Error handling middleware
 */
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error
  logger.error('Error:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });

  // Prisma errors
  if (err.code === 'P2002') {
    return ResponseHandler.conflict(
      res,
      'A record with this information already exists',
      'DUPLICATE_RECORD'
    );
  }

  if (err.code === 'P2025') {
    return ResponseHandler.notFound(res, 'Record not found');
  }

  // Mongoose/Prisma validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => e.message);
    return ResponseHandler.validationError(res, errors);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return ResponseHandler.unauthorized(res, 'Invalid token');
  }

  if (err.name === 'TokenExpiredError') {
    return ResponseHandler.unauthorized(res, 'Token expired');
  }

  // Application errors (custom errors)
  if (err.isOperational) {
    return ResponseHandler.error(
      res,
      err.message,
      err.statusCode || 500,
      err.errorCode,
      err.details
    );
  }

  // Default error
  return ResponseHandler.error(
    res,
    process.env.NODE_ENV === 'production' 
      ? 'Something went wrong' 
      : err.message,
    500,
    'INTERNAL_ERROR'
  );
};

/**
 * 404 Not Found handler
 */
const notFoundHandler = (req, res, next) => {
  ResponseHandler.notFound(res, `Route ${req.originalUrl} not found`);
};

/**
 * Async handler wrapper to catch errors in async routes
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = {
  errorHandler,
  notFoundHandler,
  asyncHandler
};