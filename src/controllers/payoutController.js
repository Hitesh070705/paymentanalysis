const payoutService = require('../services/payoutService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');
const { parsePaginationParams } = require('../utils/helpers');

class PayoutController {
  /**
   * Initiate payout
   * POST /api/payout/initiate
   */
  initiatePayout = asyncHandler(async (req, res) => {
    const { expertId, amount, bankAccount } = req.body;

    const result = await payoutService.initiatePayout(
      parseInt(expertId),
      parseFloat(amount),
      bankAccount
    );

    return ResponseHandler.success(res, result, 'Payout initiated successfully');
  });

  /**
   * Get payout status
   * GET /api/payout/status/:payoutId
   */
  getPayoutStatus = asyncHandler(async (req, res) => {
    const { payoutId } = req.params;

    const result = await payoutService.getPayoutStatus(payoutId);

    return ResponseHandler.success(res, result, 'Payout status fetched successfully');
  });

  /**
   * Get payout history
   * GET /api/payout/history/:expertId
   */
  getPayoutHistory = asyncHandler(async (req, res) => {
    const { expertId } = req.params;
    const { status, fromDate, toDate } = req.query;
    
    const pagination = parsePaginationParams(req.query);
    
    const filters = {};
    if (status) filters.status = status;
    if (fromDate) filters.fromDate = fromDate;
    if (toDate) filters.toDate = toDate;

    const result = await payoutService.getPayoutHistory(
      parseInt(expertId),
      filters,
      pagination
    );

    return ResponseHandler.paginated(
      res,
      result.payouts,
      {
        total: result.total,
        page: pagination.page,
        limit: pagination.limit
      },
      'Payout history fetched successfully'
    );
  });

  /**
   * Add bank account
   * POST /api/payout/bank-account
   */
  addBankAccount = asyncHandler(async (req, res) => {
    const { expertId, accountHolderName, accountNumber, ifsc, accountType, phone } = req.body;

    const result = await payoutService.addBankAccount(
      parseInt(expertId),
      {
        accountHolderName,
        accountNumber,
        ifsc,
        accountType,
        phone
      }
    );

    return ResponseHandler.created(res, result, 'Bank account added successfully');
  });

  /**
   * Get eligible amount
   * GET /api/payout/eligible-amount/:expertId
   */
  getEligibleAmount = asyncHandler(async (req, res) => {
    const { expertId } = req.params;

    const result = await payoutService.getEligibleAmount(parseInt(expertId));

    return ResponseHandler.success(res, result, 'Eligible amount fetched successfully');
  });

  /**
   * Handle payout webhook
   * POST /api/payout/webhook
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

    const result = await payoutService.handlePayoutWebhook(event, payload);

    return ResponseHandler.success(res, result, 'Webhook processed successfully');
  });
}

module.exports = new PayoutController();