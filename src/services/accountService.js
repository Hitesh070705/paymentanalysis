const accountRepository = require('../repositories/accountRepository');
const { ConflictError, NotFoundError, ForbiddenError } = require('../utils/errors');
const { ACCOUNT_ROLES } = require('../config/constants');
const logger = require('../utils/logger');

class AccountService {
  /**
   * Create a new payment account
   */
  async createAccount(userId, role, currency = 'INR') {
    // Check if account already exists
    const existingAccount = await accountRepository.findByUserIdAndRole(userId, role);
    
    if (existingAccount) {
      throw new ConflictError('Payment account already exists for this user');
    }

    // Validate role
    if (!Object.values(ACCOUNT_ROLES).includes(role)) {
      throw new BadRequestError('Invalid account role');
    }

    // Create account
    const accountData = {
      userId: parseInt(userId),
      role,
      currency,
      balance: 0,
      isActive: true
    };

    const account = await accountRepository.create(accountData);

    logger.info(`Payment account created successfully for user: ${userId}, role: ${role}`);

    return account;
  }

  /**
   * Get account details by userId
   */
  async getAccountByUserId(userId, role = ACCOUNT_ROLES.USER) {
    const account = await accountRepository.findByUserIdAndRole(userId, role);

    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    return account;
  }

  /**
   * Get account balance
   */
  async getAccountBalance(userId, role = ACCOUNT_ROLES.USER) {
    const account = await this.getAccountByUserId(userId, role);

    return {
      userId: account.userId,
      role: account.role,
      balance: account.balance,
      currency: account.currency
    };
  }

  /**
   * Update account status (activate/deactivate)
   */
  async updateAccountStatus(userId, isActive, reason = null) {
    const account = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.USER);

    if (!account) {
      // Try to find expert account
      const expertAccount = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.EXPERT);
      if (!expertAccount) {
        // Try to find listener account
        const listenerAccount = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.LISTENER);
        if (!listenerAccount) {
          throw new NotFoundError('Payment account not found');
        }
        
        const updatedAccount = await accountRepository.updateStatus(listenerAccount.id, isActive);
        
        logger.info(`Account status updated for listener ${userId}: ${isActive}, reason: ${reason}`);
        
        return updatedAccount;
      }
      
      const updatedAccount = await accountRepository.updateStatus(expertAccount.id, isActive);
      
      logger.info(`Account status updated for expert ${userId}: ${isActive}, reason: ${reason}`);
      
      return updatedAccount;
    }

    const updatedAccount = await accountRepository.updateStatus(account.id, isActive);

    logger.info(`Account status updated for user ${userId}: ${isActive}, reason: ${reason}`);

    return updatedAccount;
  }

  /**
   * Check if user has sufficient balance
   */
  async hasSufficientBalance(userId, requiredAmount, role = ACCOUNT_ROLES.USER) {
    const account = await this.getAccountByUserId(userId, role);

    if (!account.isActive) {
      throw new ForbiddenError('Account is inactive');
    }

    return account.balance >= requiredAmount;
  }

  /**
   * Get account with statistics
   */
  async getAccountWithStats(userId, role = ACCOUNT_ROLES.USER) {
    const account = await accountRepository.findByUserIdAndRole(userId, role);

    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    const accountWithStats = await accountRepository.getAccountWithStats(account.id);

    return accountWithStats;
  }

  /**
   * Verify account exists and is active
   */
  async verifyAccount(userId, role = ACCOUNT_ROLES.USER) {
    const account = await accountRepository.findByUserIdAndRole(userId, role);

    return {
      exists: !!account,
      userId,
      role,
      isActive: account?.isActive || false
    };
  }

  /**
   * Get all accounts (admin function)
   */
  async getAllAccounts(filters, pagination) {
    const result = await accountRepository.findAll(filters, pagination);
    return result;
  }
}

module.exports = new AccountService();