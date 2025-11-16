const { HTTP_STATUS } = require('../config/constants');

class ResponseHandler {
  /**
   * Send success response
   */
  static success(res, data, message = 'Success', statusCode = HTTP_STATUS.OK) {
    return res.status(statusCode).json({
      success: true,
      message,
      data
    });
  }

  /**
   * Send created response
   */
  static created(res, data, message = 'Resource created successfully') {
    return res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message,
      data
    });
  }

  /**
   * Send error response
   */
  static error(res, message = 'Internal Server Error', statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR, errorCode = null, details = null) {
    const response = {
      success: false,
      error: {
        message,
        ...(errorCode && { code: errorCode }),
        ...(details && { details })
      }
    };

    return res.status(statusCode).json(response);
  }

  /**
   * Send bad request response
   */
  static badRequest(res, message = 'Bad Request', details = null) {
    return this.error(res, message, HTTP_STATUS.BAD_REQUEST, 'BAD_REQUEST', details);
  }

  /**
   * Send unauthorized response
   */
  static unauthorized(res, message = 'Unauthorized') {
    return this.error(res, message, HTTP_STATUS.UNAUTHORIZED, 'UNAUTHORIZED');
  }

  /**
   * Send forbidden response
   */
  static forbidden(res, message = 'Forbidden') {
    return this.error(res, message, HTTP_STATUS.FORBIDDEN, 'FORBIDDEN');
  }

  /**
   * Send not found response
   */
  static notFound(res, message = 'Resource not found') {
    return this.error(res, message, HTTP_STATUS.NOT_FOUND, 'NOT_FOUND');
  }

  /**
   * Send payment required response
   */
  static paymentRequired(res, message = 'Insufficient balance', details = null) {
    return this.error(res, message, HTTP_STATUS.PAYMENT_REQUIRED, 'INSUFFICIENT_BALANCE', details);
  }

  /**
   * Send conflict response
   */
  static conflict(res, message = 'Resource already exists', errorCode = 'CONFLICT') {
    return this.error(res, message, HTTP_STATUS.CONFLICT, errorCode);
  }

  /**
   * Send validation error response
   */
  static validationError(res, errors) {
    return res.status(HTTP_STATUS.UNPROCESSABLE_ENTITY).json({
      success: false,
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors
      }
    });
  }

  /**
   * Send paginated response
   */
  static paginated(res, data, pagination, message = 'Success') {
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message,
      data,
      pagination: {
        total: pagination.total,
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(pagination.total / pagination.limit)
      }
    });
  }
}

module.exports = ResponseHandler;