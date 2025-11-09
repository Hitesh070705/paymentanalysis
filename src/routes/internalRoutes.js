const express = require('express');
const router = express.Router();
const { authenticateInternal } = require('../middlewares/auth');

// All internal routes require internal API key
router.use(authenticateInternal);

// TODO: Implement internal routes
// - POST /balance/check
// - POST /balance/hold
// - POST /balance/release
// - GET /account/verify/:userId

router.get('/health', (req, res) => {
  res.json({ message: 'Internal routes - coming soon' });
});

module.exports = router;