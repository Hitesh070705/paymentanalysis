const webhookService = require('../services/webhookService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');
const logger = require('../utils/logger');

class WebhookController {
  /**
   * Handle Razorpay payment webhooks
   * POST /webhooks/razorpay/payment
   */
  handleRazorpayPaymentWebhook = asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    const webhookBody = req.body;

    // Log webhook receipt
    logger.info(`Payment webhook received: ${webhookBody.event}`);

    // Validate payload structure
    webhookService.validatePayload(webhookBody);

    const event = webhookBody.event;
    const payload = webhookBody.payload;

    // Process webhook
    const result = await webhookService.handlePaymentWebhook(
      event,
      webhookBody,
      signature
    );

    // Log result
    webhookService.logWebhook(event, webhookBody, result);

    return ResponseHandler.success(res, result, 'Payment webhook processed successfully');
  });

  /**
   * Handle Razorpay payout webhooks
   * POST /webhooks/razorpay/payout
   */
  handleRazorpayPayoutWebhook = asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    const webhookBody = req.body;

    // Log webhook receipt
    logger.info(`Payout webhook received: ${webhookBody.event}`);

    // Validate payload structure
    webhookService.validatePayload(webhookBody);

    const event = webhookBody.event;
    const payload = webhookBody.payload;

    // Process webhook
    const result = await webhookService.handlePayoutWebhook(
      event,
      webhookBody,
      signature
    );

    // Log result
    webhookService.logWebhook(event, webhookBody, result);

    return ResponseHandler.success(res, result, 'Payout webhook processed successfully');
  });

  /**
   * Get webhook statistics
   * GET /webhooks/stats
   */
  getWebhookStats = asyncHandler(async (req, res) => {
    const stats = await webhookService.getWebhookStats();

    return ResponseHandler.success(res, stats, 'Webhook statistics fetched successfully');
  });

  /**
   * Test webhook endpoint (development only)
   * POST /webhooks/test
   */
  testWebhook = asyncHandler(async (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      return ResponseHandler.forbidden(res, 'Test endpoint not available in production');
    }

    const { event, payload } = req.body;

    logger.info(`Test webhook triggered: ${event}`);

    return ResponseHandler.success(res, {
      received: true,
      event,
      payload
    }, 'Test webhook received');
  });
}

module.exports = new WebhookController();