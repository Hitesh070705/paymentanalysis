const { HTTP_STATUS } = require('../config/constants');

/**
 * Base Application Error
 */
class AppError extends Error {
  constructor(message, statusCode, errorCode = null, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Bad Request Error (400)
 */
class BadRequestError extends AppError {
  constructor(message = 'Bad Request', errorCode = 'BAD_REQUEST', details = null) {
    super(message, HTTP_STATUS.BAD_REQUEST, errorCode, details);
  }
}

/**
 * Unauthorized Error (401)
 */
class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized', errorCode = 'UNAUTHORIZED') {
    super(message, HTTP_STATUS.UNAUTHORIZED, errorCode);
  }
}

/**
 * Payment Required Error (402)
 */
class PaymentRequiredError extends AppError {
  constructor(message = 'Insufficient balance', details = null) {
    super(message, HTTP_STATUS.PAYMENT_REQUIRED, 'INSUFFICIENT_BALANCE', details);
  }
}

/**
 * Forbidden Error (403)
 */
class ForbiddenError extends AppError {
  constructor(message = 'Forbidden', errorCode = 'FORBIDDEN') {
    super(message, HTTP_STATUS.FORBIDDEN, errorCode);
  }
}

/**
 * Not Found Error (404)
 */
class NotFoundError extends AppError {
  constructor(message = 'Resource not found', errorCode = 'NOT_FOUND') {
    super(message, HTTP_STATUS.NOT_FOUND, errorCode);
  }
}

/**
 * Conflict Error (409)
 */
class ConflictError extends AppError {
  constructor(message = 'Resource already exists', errorCode = 'CONFLICT') {
    super(message, HTTP_STATUS.CONFLICT, errorCode);
  }
}

/**
 * Validation Error (422)
 */
class ValidationError extends AppError {
  constructor(message = 'Validation failed', details = null) {
    super(message, HTTP_STATUS.UNPROCESSABLE_ENTITY, 'VALIDATION_ERROR', details);
  }
}

/**
 * Internal Server Error (500)
 */
class InternalServerError extends AppError {
  constructor(message = 'Internal server error', errorCode = 'INTERNAL_ERROR') {
    super(message, HTTP_STATUS.INTERNAL_SERVER_ERROR, errorCode);
  }
}

/**
 * Payment Gateway Error (502)
 */
class PaymentGatewayError extends AppError {
  constructor(message = 'Payment gateway error', details = null) {
    super(message, HTTP_STATUS.BAD_GATEWAY, 'PAYMENT_GATEWAY_ERROR', details);
  }
}

module.exports = {
  AppError,
  BadRequestError,
  UnauthorizedError,
  PaymentRequiredError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  InternalServerError,
  PaymentGatewayError
};