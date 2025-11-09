const express = require('express');
const router = express.Router();

// TODO: Implement billing routes
// - POST /session/start
// - POST /session/deduct
// - POST /session/credit-expert
// - POST /session/end
// - GET /session/:sessionId

router.get('/health', (req, res) => {
  res.json({ message: 'Billing routes - coming soon' });
});

module.exports = router;