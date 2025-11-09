const express = require('express');
const router = express.Router();

// TODO: Implement admin routes
// - GET /transactions
// - GET /revenue
// - POST /adjustment
// - GET /disputes
// - PATCH /transaction/:id/status

router.get('/health', (req, res) => {
  res.json({ message: 'Admin routes - coming soon' });
});

module.exports = router;