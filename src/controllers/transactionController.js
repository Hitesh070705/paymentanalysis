const transactionService = require('../services/transactionService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');
const { parsePaginationParams } = require('../utils/helpers');

class TransactionController {
  /**
   * Get user transactions
   * GET /api/transactions/:userId
   */
  getUserTransactions = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { type, status, direction, fromDate, toDate, role } = req.query;
    
    const pagination = parsePaginationParams(req.query);
    
    const filters = {};
    if (type) filters.type = type;
    if (status) filters.status = status;
    if (direction) filters.direction = direction;
    if (fromDate) filters.fromDate = fromDate;
    if (toDate) filters.toDate = toDate;
    if (role) filters.role = role;

    const result = await transactionService.getUserTransactions(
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
      'Transactions fetched successfully'
    );
  });

  /**
   * Get transaction details
   * GET /api/transactions/:transactionId/details
   */
  getTransactionDetails = asyncHandler(async (req, res) => {
    const { transactionId } = req.params;

    const result = await transactionService.getTransactionDetails(
      parseInt(transactionId)
    );

    return ResponseHandler.success(res, result, 'Transaction details fetched successfully');
  });

  /**
   * Process refund
   * POST /api/transactions/refund
   */
  processRefund = asyncHandler(async (req, res) => {
    const { transactionId, amount, reason, refundToSource } = req.body;

    const result = await transactionService.processRefund(
      parseInt(transactionId),
      parseFloat(amount),
      reason,
      refundToSource !== false // Default to true
    );

    return ResponseHandler.success(res, result, 'Refund processed successfully');
  });

  /**
   * Get pending transactions (admin)
   * GET /api/transactions/pending
   */
  getPendingTransactions = asyncHandler(async (req, res) => {
    const { olderThan, type } = req.query;

    const filters = {};
    if (olderThan) filters.olderThan = parseInt(olderThan);
    if (type) filters.type = type;

    const result = await transactionService.getPendingTransactions(filters);

    return ResponseHandler.success(
      res,
      result,
      'Pending transactions fetched successfully'
    );
  });

  /**
   * Update transaction status (admin)
   * PATCH /api/transactions/:transactionId/status
   */
  updateTransactionStatus = asyncHandler(async (req, res) => {
    const { transactionId } = req.params;
    const { status, metadata } = req.body;

    const result = await transactionService.updateTransactionStatus(
      parseInt(transactionId),
      status,
      metadata
    );

    return ResponseHandler.success(
      res,
      result,
      'Transaction status updated successfully'
    );
  });

  /**
   * Get transaction statistics
   * GET /api/transactions/:userId/stats
   */
  getTransactionStats = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { role, fromDate, toDate } = req.query;

    const dateRange = {};
    if (fromDate) dateRange.fromDate = fromDate;
    if (toDate) dateRange.toDate = toDate;

    const result = await transactionService.getTransactionStats(
      parseInt(userId),
      role,
      dateRange
    );

    return ResponseHandler.success(
      res,
      result,
      'Transaction statistics fetched successfully'
    );
  });
}

module.exports = new TransactionController();