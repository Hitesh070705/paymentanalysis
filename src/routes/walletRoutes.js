const express = require('express');
const router = express.Router();

// TODO: Implement wallet routes
// - GET /:userId/balance
// - GET /:userId/transactions
// - POST /low-balance/notify

router.get('/health', (req, res) => {
  res.json({ message: 'Wallet routes - coming soon' });
});

module.exports = router;