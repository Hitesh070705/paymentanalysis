const express = require('express');
const router = express.Router();

// TODO: Implement transaction routes
// - GET /:userId
// - GET /:transactionId/details
// - POST /refund
// - GET /pending

router.get('/health', (req, res) => {
  res.json({ message: 'Transaction routes - coming soon' });
});

module.exports = router;