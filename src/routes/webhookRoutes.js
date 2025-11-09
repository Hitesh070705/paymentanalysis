const express = require('express');
const router = express.Router();

// Note: Webhooks should not have authentication middleware
// They verify using signature

// TODO: Implement webhook routes
// - POST /razorpay/payment
// - POST /razorpay/payout

router.get('/health', (req, res) => {
  res.json({ message: 'Webhook routes - coming soon' });
});

module.exports = router;