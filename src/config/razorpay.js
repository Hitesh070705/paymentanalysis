const Razorpay = require('razorpay');
const logger = require('../utils/logger');

// Initialize Razorpay instance
const razorpayInstance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Validate Razorpay credentials
if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
  logger.error('Razorpay credentials are missing in environment variables');
  process.exit(1);
}

logger.info('Razorpay initialized successfully');

module.exports = razorpayInstance;