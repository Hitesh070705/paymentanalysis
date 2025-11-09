const accountService = require('../services/accountService');
const ResponseHandler = require('../utils/responseHandler');
const { asyncHandler } = require('../middlewares/errorHandler');
const { parsePaginationParams } = require('../utils/helpers');

class AccountController {
  /**
   * Create payment account
   * POST /api/accounts/create
   */
  createAccount = asyncHandler(async (req, res) => {
    const { userId, role, currency } = req.body;

    const account = await accountService.createAccount(userId, role, currency);

    return ResponseHandler.created(res, account, 'Payment account created successfully');
  });

  /**
   * Get account details by userId
   * GET /api/accounts/:userId
   */
  getAccount = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { role } = req.query;

    const account = await accountService.getAccountByUserId(parseInt(userId), role);

    return ResponseHandler.success(res, account);
  });

  /**
   * Get account balance
   * GET /api/accounts/:userId/balance
   */
  getBalance = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { role } = req.query;

    const balanceInfo = await accountService.getAccountBalance(parseInt(userId), role);

    return ResponseHandler.success(res, balanceInfo);
  });

  /**
   * Update account status
   * PATCH /api/accounts/:userId/status
   */
  updateStatus = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { isActive, reason } = req.body;

    const account = await accountService.updateAccountStatus(
      parseInt(userId),
      isActive,
      reason
    );

    return ResponseHandler.success(res, account, 'Account status updated successfully');
  });

  /**
   * Get account with statistics
   * GET /api/accounts/:userId/stats
   */
  getAccountStats = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { role } = req.query;

    const accountWithStats = await accountService.getAccountWithStats(
      parseInt(userId),
      role
    );

    return ResponseHandler.success(res, accountWithStats);
  });

  /**
   * Get all accounts (Admin)
   * GET /api/accounts
   */
  getAllAccounts = asyncHandler(async (req, res) => {
    const { role, isActive } = req.query;
    const pagination = parsePaginationParams(req.query);

    const filters = {};
    if (role) filters.role = role;
    if (isActive !== undefined) filters.isActive = isActive === 'true';

    const result = await accountService.getAllAccounts(filters, pagination);

    return ResponseHandler.paginated(
      res,
      result.accounts,
      {
        total: result.total,
        page: pagination.page,
        limit: pagination.limit
      },
      'Accounts fetched successfully'
    );
  });
}

module.exports = new AccountController();