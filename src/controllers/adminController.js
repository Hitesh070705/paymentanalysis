const adminService = require('../services/adminService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');
const { parsePaginationParams } = require('../utils/helpers');

class AdminController {
  /**
   * Get all transactions
   * GET /api/admin/transactions
   */
  getAllTransactions = asyncHandler(async (req, res) => {
    const {
      userId,
      type,
      status,
      direction,
      gateway,
      minAmount,
      maxAmount,
      fromDate,
      toDate
    } = req.query;

    const pagination = parsePaginationParams(req.query);

    const filters = {};
    if (userId) filters.userId = userId;
    if (type) filters.type = type;
    if (status) filters.status = status;
    if (direction) filters.direction = direction;
    if (gateway) filters.gateway = gateway;
    if (minAmount) filters.minAmount = minAmount;
    if (maxAmount) filters.maxAmount = maxAmount;
    if (fromDate) filters.fromDate = fromDate;
    if (toDate) filters.toDate = toDate;

    const result = await adminService.getAllTransactions(filters, pagination);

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
   * Get revenue statistics
   * GET /api/admin/revenue
   */
  getRevenue = asyncHandler(async (req, res) => {
    const { fromDate, toDate, groupBy } = req.query;

    const dateRange = {};
    if (fromDate) dateRange.fromDate = fromDate;
    if (toDate) dateRange.toDate = toDate;

    const result = await adminService.getRevenue(dateRange, groupBy || 'day');

    return ResponseHandler.success(res, result, 'Revenue statistics fetched successfully');
  });

  /**
   * Adjust balance
   * POST /api/admin/adjustment
   */
  adjustBalance = asyncHandler(async (req, res) => {
    const { userId, amount, direction, reason } = req.body;
    const adminId = req.user.userId; // From JWT token

    const result = await adminService.adjustBalance(
      parseInt(userId),
      parseFloat(amount),
      direction,
      reason,
      adminId
    );

    return ResponseHandler.success(res, result, 'Balance adjusted successfully');
  });

  /**
   * Get disputed transactions
   * GET /api/admin/disputes
   */
  getDisputedTransactions = asyncHandler(async (req, res) => {
    const { type, fromDate, toDate } = req.query;
    const pagination = parsePaginationParams(req.query);

    const filters = {};
    if (type) filters.type = type;
    if (fromDate) filters.fromDate = fromDate;
    if (toDate) filters.toDate = toDate;

    const result = await adminService.getDisputedTransactions(filters, pagination);

    return ResponseHandler.paginated(
      res,
      result.disputes,
      {
        total: result.total,
        page: pagination.page,
        limit: pagination.limit
      },
      'Disputed transactions fetched successfully'
    );
  });

  /**
   * Update transaction status
   * PATCH /api/admin/transaction/:id/status
   */
  updateTransactionStatus = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, reason } = req.body;
    const adminId = req.user.userId;

    const result = await adminService.updateTransactionStatus(
      parseInt(id),
      status,
      reason,
      adminId
    );

    return ResponseHandler.success(res, result, 'Transaction status updated successfully');
  });

  /**
   * Get platform statistics
   * GET /api/admin/stats
   */
  getPlatformStats = asyncHandler(async (req, res) => {
    const result = await adminService.getPlatformStats();

    return ResponseHandler.success(res, result, 'Platform statistics fetched successfully');
  });
}

module.exports = new AdminController();