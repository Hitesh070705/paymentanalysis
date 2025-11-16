const prisma = require('../config/database');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

class AccountRepository {
  /**
   * Create a new payment account
   */
  async create(accountData) {
    try {
      const account = await prisma.paymentAccount.create({
        data: accountData
      });
      logger.info(`Payment account created: ${account.id} for user: ${account.userId}`);
      return account;
    } catch (error) {
      logger.error('Error creating payment account:', error);
      throw error;
    }
  }

  /**
   * Find account by userId and role
   */
  async findByUserIdAndRole(userId, role) {
    try {
      const account = await prisma.paymentAccount.findFirst({
        where: {
          userId: parseInt(userId),
          role
        }
      });
      return account;
    } catch (error) {
      logger.error('Error finding account:', error);
      throw error;
    }
  }

  /**
   * Find account by ID
   */
  async findById(id) {
    try {
      const account = await prisma.paymentAccount.findUnique({
        where: { id: parseInt(id) }
      });
      return account;
    } catch (error) {
      logger.error('Error finding account by ID:', error);
      throw error;
    }
  }

  /**
   * Update account balance
   */
  async updateBalance(accountId, newBalance) {
    try {
      const account = await prisma.paymentAccount.update({
        where: { id: parseInt(accountId) },
        data: { balance: newBalance }
      });
      logger.info(`Balance updated for account: ${accountId}, new balance: ${newBalance}`);
      return account;
    } catch (error) {
      logger.error('Error updating balance:', error);
      throw error;
    }
  }

  /**
   * Update account status
   */
  async updateStatus(accountId, isActive) {
    try {
      const account = await prisma.paymentAccount.update({
        where: { id: parseInt(accountId) },
        data: { isActive }
      });
      logger.info(`Account status updated: ${accountId}, isActive: ${isActive}`);
      return account;
    } catch (error) {
      logger.error('Error updating account status:', error);
      throw error;
    }
  }

  /**
   * Check if account exists
   */
  async exists(userId, role) {
    try {
      const count = await prisma.paymentAccount.count({
        where: {
          userId: parseInt(userId),
          role
        }
      });
      return count > 0;
    } catch (error) {
      logger.error('Error checking account existence:', error);
      throw error;
    }
  }

  /**
   * Get all accounts (admin)
   */
  async findAll(filters = {}, pagination = {}) {
    try {
      const { skip = 0, limit = 20 } = pagination;
      
      const where = {};
      if (filters.isActive !== undefined) {
        where.isActive = filters.isActive;
      }
      if (filters.role) {
        where.role = filters.role;
      }

      const [accounts, total] = await Promise.all([
        prisma.paymentAccount.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        prisma.paymentAccount.count({ where })
      ]);

      return { accounts, total };
    } catch (error) {
      logger.error('Error fetching accounts:', error);
      throw error;
    }
  }

  /**
   * Increment balance atomically (for credits)
   */
  async incrementBalance(accountId, amount) {
    try {
      const account = await prisma.paymentAccount.update({
        where: { id: parseInt(accountId) },
        data: {
          balance: {
            increment: amount
          }
        }
      });
      logger.info(`Balance incremented for account: ${accountId}, amount: ${amount}`);
      return account;
    } catch (error) {
      logger.error('Error incrementing balance:', error);
      throw error;
    }
  }

  /**
   * Decrement balance atomically (for debits)
   */
  async decrementBalance(accountId, amount) {
    try {
      const account = await prisma.paymentAccount.update({
        where: { id: parseInt(accountId) },
        data: {
          balance: {
            decrement: amount
          }
        }
      });
      logger.info(`Balance decremented for account: ${accountId}, amount: ${amount}`);
      return account;
    } catch (error) {
      logger.error('Error decrementing balance:', error);
      throw error;
    }
  }

  /**
   * Get account with transaction summary
   */
  async getAccountWithStats(accountId) {
    try {
      const account = await prisma.paymentAccount.findUnique({
        where: { id: parseInt(accountId) },
        include: {
          transactions: {
            take: 10,
            orderBy: { createdAt: 'desc' }
          }
        }
      });

      if (!account) {
        throw new NotFoundError('Account not found');
      }

      // Calculate stats
      const stats = await prisma.transaction.aggregate({
        where: { paymentAccountId: parseInt(accountId) },
        _sum: {
          amount: true
        },
        _count: true
      });

      return {
        ...account,
        stats: {
          totalTransactions: stats._count,
          totalAmount: stats._sum.amount || 0
        }
      };
    } catch (error) {
      logger.error('Error fetching account with stats:', error);
      throw error;
    }
  }
}

module.exports = new AccountRepository();