const jwt = require('jsonwebtoken');
const { UnauthorizedError } = require('../utils/errors');
const { asyncHandler } = require('./errorHandler');
const logger = require('../utils/logger');

/**
 * Verify JWT token and authenticate user
 */
const authenticate = asyncHandler(async (req, res, next) => {
  // Get token from header
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('No token provided');
  }

  const token = authHeader.split(' ')[1];

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Attach user to request
    req.user = {
      userId: decoded.userId,
      role: decoded.role,
      email: decoded.email
    };

    logger.debug(`User authenticated: ${decoded.userId}`);
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Token expired');
    }
    throw new UnauthorizedError('Invalid token');
  }
});

/**
 * Verify internal API key for microservice communication
 */
const authenticateInternal = asyncHandler(async (req, res, next) => {
  const apiKey = req.headers['x-internal-api-key'];

  if (!apiKey) {
    throw new UnauthorizedError('Internal API key required');
  }

  if (apiKey !== process.env.INTERNAL_API_KEY) {
    throw new UnauthorizedError('Invalid internal API key');
  }

  logger.debug('Internal service authenticated');
  next();
});

/**
 * Check if user is admin
 */
const isAdmin = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  if (req.user.role !== 'ADMIN') {
    throw new UnauthorizedError('Admin access required');
  }

  next();
});

/**
 * Check if user is expert or listener
 */
const isExpert = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  if (req.user.role !== 'EXPERT' && req.user.role !== 'LISTENER') {
    throw new UnauthorizedError('Expert or Listener access required');
  }

  next();
});

/**
 * Optional authentication - doesn't throw error if no token
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = {
        userId: decoded.userId,
        role: decoded.role,
        email: decoded.email
      };
    } catch (error) {
      // Continue without authentication
      logger.debug('Optional auth failed, continuing without user');
    }
  }

  next();
});

module.exports = {
  authenticate,
  authenticateInternal,
  isAdmin,
  isExpert,
  optionalAuth
};