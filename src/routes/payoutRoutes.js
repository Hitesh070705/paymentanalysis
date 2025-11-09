const express = require('express');
const router = express.Router();

// TODO: Implement payout routes
// - POST /initiate
// - GET /status/:payoutId
// - POST /webhook
// - GET /history/:expertId
// - POST /bank-account
// - GET /eligible-amount/:expertId

router.get('/health', (req, res) => {
  res.json({ message: 'Payout routes - coming soon' });
});

module.exports = router;