const express = require('express');
const router = express.Router();

// TODO: Implement recharge routes
// - POST /initiate
// - POST /verify
// - POST /webhook
// - GET /history/:userId

router.get('/health', (req, res) => {
  res.json({ message: 'Recharge routes - coming soon' });
});

module.exports = router;