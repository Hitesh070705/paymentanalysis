const crypto = require('crypto');

/**
 * Generate unique transaction reference ID
 */
const generateTransactionRef = () => {
  return `TXN_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
};

/**
 * Calculate commission amount
 */
const calculateCommission = (amount, commissionPercentage) => {
  return parseFloat((amount * (commissionPercentage / 100)).toFixed(2));
};

/**
 * Calculate net amount after commission
 */
const calculateNetAmount = (amount, commissionPercentage) => {
  const commission = calculateCommission(amount, commissionPercentage);
  return parseFloat((amount - commission).toFixed(2));
};

/**
 * Verify Razorpay signature
 */
const verifyRazorpaySignature = (orderId, paymentId, signature, secret) => {
  const body = orderId + '|' + paymentId;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(body.toString())
    .digest('hex');
  
  return expectedSignature === signature;
};

/**
 * Verify Razorpay webhook signature
 */
const verifyWebhookSignature = (payload, signature, secret) => {
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(payload))
    .digest('hex');
  
  return expectedSignature === signature;
};

/**
 * Format amount to 2 decimal places
 */
const formatAmount = (amount) => {
  return parseFloat(parseFloat(amount).toFixed(2));
};

/**
 * Convert amount to paise (Razorpay uses paise)
 */
const toPaise = (amount) => {
  return Math.round(amount * 100);
};

/**
 * Convert paise to rupees
 */
const toRupees = (paise) => {
  return parseFloat((paise / 100).toFixed(2));
};

/**
 * Calculate estimated minutes based on balance and rate
 */
const calculateEstimatedMinutes = (balance, ratePerMinute) => {
  if (ratePerMinute === 0) return 0;
  return Math.floor(balance / ratePerMinute);
};

/**
 * Parse pagination parameters
 */
const parsePaginationParams = (query) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 20;
  const skip = (page - 1) * limit;

  return { page, limit, skip };
};

/**
 * Build date range filter for Prisma
 */
const buildDateRangeFilter = (fromDate, toDate) => {
  const filter = {};

  if (fromDate) {
    filter.gte = new Date(fromDate);
  }

  if (toDate) {
    filter.lte = new Date(toDate);
  }

  return Object.keys(filter).length > 0 ? filter : undefined;
};

/**
 * Mask sensitive data (bank account, card number, etc.)
 */
const maskSensitiveData = (data, visibleChars = 4) => {
  if (!data || data.length <= visibleChars) return data;
  const masked = '*'.repeat(data.length - visibleChars);
  return masked + data.slice(-visibleChars);
};

/**
 * Generate idempotency key
 */
const generateIdempotencyKey = (userId, action, timestamp = Date.now()) => {
  return crypto
    .createHash('sha256')
    .update(`${userId}_${action}_${timestamp}`)
    .digest('hex');
};

/**
 * Sleep/delay function for async operations
 */
const sleep = (ms) => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

/**
 * Sanitize metadata (remove sensitive information)
 */
const sanitizeMetadata = (metadata) => {
  if (!metadata) return null;

  const sanitized = { ...metadata };
  const sensitiveKeys = ['password', 'secret', 'token', 'key', 'cardNumber', 'cvv'];

  sensitiveKeys.forEach(key => {
    if (sanitized[key]) {
      delete sanitized[key];
    }
  });

  return sanitized;
};

/**
 * Validate Indian mobile number
 */
const isValidIndianMobile = (mobile) => {
  const mobileRegex = /^[6-9]\d{9}$/;
  return mobileRegex.test(mobile);
};

/**
 * Validate email
 */
const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validate IFSC code
 */
const isValidIFSC = (ifsc) => {
  const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
  return ifscRegex.test(ifsc);
};

module.exports = {
  generateTransactionRef,
  calculateCommission,
  calculateNetAmount,
  verifyRazorpaySignature,
  verifyWebhookSignature,
  formatAmount,
  toPaise,
  toRupees,
  calculateEstimatedMinutes,
  parsePaginationParams,
  buildDateRangeFilter,
  maskSensitiveData,
  generateIdempotencyKey,
  sleep,
  sanitizeMetadata,
  isValidIndianMobile,
  isValidEmail,
  isValidIFSC
};