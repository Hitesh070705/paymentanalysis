const internalService = require('../services/internalService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');

class InternalController {
  /**
   * Check balance
   * POST /internal/balance/check
   */
  checkBalance = asyncHandler(async (req, res) => {
    const { userId, requiredAmount, role } = req.body;

    const result = await internalService.checkBalance(
      parseInt(userId),
      parseFloat(requiredAmount),
      role
    );

    return ResponseHandler.success(res, result);
  });

  /**
   * Hold balance
   * POST /internal/balance/hold
   */
  holdBalance = asyncHandler(async (req, res) => {
    const { userId, amount, sessionId, expiresIn } = req.body;

    const result = await internalService.holdBalance(
      parseInt(userId),
      parseFloat(amount),
      sessionId,
      expiresIn ? parseInt(expiresIn) : undefined
    );

    return ResponseHandler.success(res, result, 'Balance held successfully');
  });

  /**
   * Release hold
   * POST /internal/balance/release
   */
  releaseHold = asyncHandler(async (req, res) => {
    const { holdId, sessionId } = req.body;

    const result = await internalService.releaseHold(holdId, sessionId);

    return ResponseHandler.success(res, result, 'Balance hold released successfully');
  });

  /**
   * Verify account
   * GET /internal/account/verify/:userId
   */
  verifyAccount = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { role } = req.query;

    const result = await internalService.verifyAccount(
      parseInt(userId),
      role
    );

    return ResponseHandler.success(res, result);
  });

  /**
   * Get hold details
   * GET /internal/balance/hold/:holdId
   */
  getHoldDetails = asyncHandler(async (req, res) => {
    const { holdId } = req.params;

    const result = await internalService.getHoldDetails(holdId);

    return ResponseHandler.success(res, result);
  });

  /**
   * Get user holds
   * GET /internal/balance/holds/:userId
   */
  getUserHolds = asyncHandler(async (req, res) => {
    const { userId } = req.params;

    const holds = internalService.getUserHolds(parseInt(userId));

    return ResponseHandler.success(res, { holds, count: holds.length });
  });
}

module.exports = new InternalController();