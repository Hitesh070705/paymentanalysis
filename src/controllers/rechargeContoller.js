const rechargeService = require('../services/rechargeService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');
const { parsePaginationParams } = require('../utils/helpers');

class RechargeController {
  /**
   * Initiate recharge
   * POST /api/recharge/initiate
   */
  initiateRecharge = asyncHandler(async (req, res) => {
    const { userId, amount, currency } = req.body;

    const result = await rechargeService.initiateRecharge(
      parseInt(userId),
      parseFloat(amount),
      currency || 'INR'
    );

    return ResponseHandler.success(
      res,
      result,
      'Recharge order created successfully'
    );
  });

  /**
   * Verify payment
   * POST /api/recharge/verify
   */
  verifyPayment = asyncHandler(async (req, res) => {
    const { orderId, paymentId, signature, userId } = req.body;

    const result = await rechargeService.verifyPayment(
      orderId,
      paymentId,
      signature,
      parseInt(userId)
    );

    return ResponseHandler.success(
      res,
      result,
      'Payment verified and balance updated successfully'
    );
  });

  /**
   * Get recharge history
   * GET /api/recharge/history/:userId
   */
  getRechargeHistory = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { page, limit, status, fromDate, toDate } = req.query;

    const pagination = parsePaginationParams(req.query);

    const filters = {};
    if (status) filters.status = status;
    if (fromDate) filters.fromDate = fromDate;
    if (toDate) filters.toDate = toDate;

    const result = await rechargeService.getRechargeHistory(
      parseInt(userId),
      filters,
      pagination
    );

    return ResponseHandler.paginated(
      res,
      result.transactions,
      {
        total: result.total,
        page: pagination.page,
        limit: pagination.limit
      },
      'Recharge history fetched successfully'
    );
  });

  /**
   * Handle Razorpay webhook
   * POST /api/recharge/webhook
   */
  handleWebhook = asyncHandler(async (req, res) => {
    const webhookSignature = req.headers['x-razorpay-signature'];
    const webhookBody = req.body;

    // Verify webhook signature
    const { verifyWebhookSignature } = require('../utils/helpers');
    const isValid = verifyWebhookSignature(
      webhookBody,
      webhookSignature,
      process.env.RAZORPAY_WEBHOOK_SECRET
    );

    if (!isValid) {
      return ResponseHandler.unauthorized(res, 'Invalid webhook signature');
    }

    const event = webhookBody.event;
    const payload = webhookBody.payload;

    const result = await rechargeService.handleWebhook(event, payload);

    return ResponseHandler.success(res, result, 'Webhook processed successfully');
  });
}

module.exports = new RechargeController();