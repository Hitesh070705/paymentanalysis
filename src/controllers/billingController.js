const billingService = require('../services/billingService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');

class BillingController {
  /**
   * Start billing session
   * POST /api/billing/session/start
   */
  startSession = asyncHandler(async (req, res) => {
    const { sessionId, sessionType, userId, expertId, ratePerMinute } = req.body;

    const result = await billingService.startBillingSession({
      sessionId,
      sessionType,
      userId: parseInt(userId),
      expertId: parseInt(expertId),
      ratePerMinute: parseFloat(ratePerMinute)
    });

    return ResponseHandler.success(res, result, 'Billing session started successfully');
  });

  /**
   * Deduct per minute
   * POST /api/billing/session/deduct
   */
  deductPerMinute = asyncHandler(async (req, res) => {
    const { sessionId, minutes } = req.body;

    const result = await billingService.deductPerMinute(
      sessionId,
      parseInt(minutes) || 1
    );

    if (!result.canContinue) {
      return ResponseHandler.paymentRequired(
        res,
        result.reason === 'insufficient_balance' 
          ? 'Insufficient balance to continue session'
          : 'Cannot continue session',
        {
          currentBalance: result.currentBalance,
          requiredAmount: result.requiredAmount
        }
      );
    }

    return ResponseHandler.success(res, result, 'Amount deducted successfully');
  });

  /**
   * Credit expert account
   * POST /api/billing/session/credit-expert
   */
  creditExpert = asyncHandler(async (req, res) => {
    const { billingRecordId, commissionPercentage } = req.body;

    const result = await billingService.creditExpert(
      parseInt(billingRecordId),
      commissionPercentage ? parseFloat(commissionPercentage) : undefined
    );

    return ResponseHandler.success(res, result, 'Expert credited successfully');
  });

  /**
   * End billing session
   * POST /api/billing/session/end
   */
  endSession = asyncHandler(async (req, res) => {
    const { sessionId, commissionPercentage } = req.body;

    const result = await billingService.endBillingSession(
      sessionId,
      commissionPercentage ? parseFloat(commissionPercentage) : undefined
    );

    return ResponseHandler.success(res, result, 'Billing session ended successfully');
  });

  /**
   * Get session details
   * GET /api/billing/session/:sessionId
   */
  getSessionDetails = asyncHandler(async (req, res) => {
    const { sessionId } = req.params;

    const result = await billingService.getSessionDetails(sessionId);

    return ResponseHandler.success(res, result, 'Session details fetched successfully');
  });
}

module.exports = new BillingController();