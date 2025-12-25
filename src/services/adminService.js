const transactionRepository = require('../repositories/transactionRepository');
const accountRepository = require('../repositories/accountRepository');
const billingRepository = require('../repositories/billingRepository');
const {
  NotFoundError,
  BadRequestError,
  ForbiddenError
} = require('../utils/errors');
const {
  TRANSACTION_TYPES,
  TRANSACTION_STATUS,
  TRANSACTION_DIRECTIONS,
  ACCOUNT_ROLES
} = require('../config/constants');
const prisma = require('../config/database');
const logger = require('../utils/logger');

class AdminService {
  /**
   * Get all transactions with filters
   */
  async getAllTransactions(filters = {}, pagination = {}) {
    const { skip = 0, limit = 20 } = pagination;
    
    const where = {};
    
    // Apply filters
    if (filters.userId) where.paymentAccountId = parseInt(filters.userId);
    if (filters.type) where.type = filters.type;
    if (filters.status) where.status = filters.status;
    if (filters.direction) where.direction = filters.direction;
    if (filters.gateway) where.gateway = filters.gateway;
    if (filters.minAmount) where.amount = { gte: parseFloat(filters.minAmount) };
    if (filters.maxAmount) {
      where.amount = { ...where.amount, lte: parseFloat(filters.maxAmount) };
    }
    if (filters.fromDate || filters.toDate) {
      where.createdAt = {};
      if (filters.fromDate) where.createdAt.gte = new Date(filters.fromDate);
      if (filters.toDate) where.createdAt.lte = new Date(filters.toDate);
    }

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          paymentAccount: {
            select: {
              userId: true,
              role: true,
              balance: true
            }
          }
        }
      }),
      prisma.transaction.count({ where })
    ]);

    // Calculate summary
    const summary = await prisma.transaction.aggregate({
      where,
      _sum: { amount: true },
      _count: true
    });

    logger.info(`Admin fetched ${transactions.length} transactions`);

    return {
      transactions,
      total,
      summary: {
        totalTransactions: summary._count,
        totalVolume: summary._sum.amount || 0,
        averageTransactionValue: summary._count > 0 
          ? (summary._sum.amount || 0) / summary._count 
          : 0
      }
    };
  }

  /**
   * Get revenue statistics
   */
  async getRevenue(dateRange = {}, groupBy = 'day') {
    const { fromDate, toDate } = dateRange;
    
    // Build date filter
    const where = {
      type: TRANSACTION_TYPES.EARNING,
      status: TRANSACTION_STATUS.SUCCESS
    };

    if (fromDate || toDate) {
      where.createdAt = {};
      if (fromDate) where.createdAt.gte = new Date(fromDate);
      if (toDate) where.createdAt.lte = new Date(toDate);
    }

    // Get all billing records with transactions
    const billingRecords = await prisma.billingRecord.findMany({
      where: {
        ...(fromDate && { createdAt: { gte: new Date(fromDate) } }),
        ...(toDate && { createdAt: { ...where.createdAt, lte: new Date(toDate) } })
      }
    });

    // Calculate revenue (commission from sessions)
    const totalSessions = billingRecords.length;
    const totalGross = billingRecords.reduce((sum, record) => sum + record.totalAmount, 0);
    
    // Get commission from transaction metadata
    const earningTransactions = await prisma.transaction.findMany({
      where,
      select: {
        amount: true,
        metadata: true,
        createdAt: true
      }
    });

    const totalNetToExperts = earningTransactions.reduce((sum, tx) => sum + tx.amount, 0);
    const totalRevenue = totalGross - totalNetToExperts;
    const averageCommission = totalSessions > 0 ? (totalRevenue / totalGross) * 100 : 0;

    // Group by date if requested
    let breakdown = [];
    if (groupBy && billingRecords.length > 0) {
      const grouped = {};
      
      billingRecords.forEach(record => {
        let key;
        const date = new Date(record.createdAt);
        
        if (groupBy === 'day') {
          key = date.toISOString().split('T')[0];
        } else if (groupBy === 'week') {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else if (groupBy === 'month') {
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        }
        
        if (!grouped[key]) {
          grouped[key] = { revenue: 0, sessions: 0, gross: 0 };
        }
        
        const commission = record.totalAmount * (averageCommission / 100);
        grouped[key].revenue += commission;
        grouped[key].sessions += 1;
        grouped[key].gross += record.totalAmount;
      });

      breakdown = Object.keys(grouped).sort().map(key => ({
        date: key,
        revenue: grouped[key].revenue,
        sessions: grouped[key].sessions,
        gross: grouped[key].gross
      }));
    }

    logger.info(`Revenue calculated: ${totalRevenue} from ${totalSessions} sessions`);

    return {
      totalRevenue,
      totalSessions,
      totalGross,
      totalNetToExperts,
      averageCommission: averageCommission.toFixed(2),
      breakdown
    };
  }

  /**
   * Adjust user balance manually
   */
  async adjustBalance(userId, amount, direction, reason, adminId) {
    // Get user account (try USER first, then EXPERT, then LISTENER)
    let account = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.USER);
    let role = ACCOUNT_ROLES.USER;
    
    if (!account) {
      account = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.EXPERT);
      role = ACCOUNT_ROLES.EXPERT;
    }

    if (!account) {
      account = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.LISTENER);
      role = ACCOUNT_ROLES.LISTENER;
    }

    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    if (!account.isActive) {
      throw new ForbiddenError('Account is inactive');
    }

    // Validate amount
    if (amount <= 0) {
      throw new BadRequestError('Amount must be positive');
    }

    // For debit, check if account has sufficient balance
    if (direction === TRANSACTION_DIRECTIONS.DEBIT && account.balance < amount) {
      throw new BadRequestError('Insufficient balance for debit adjustment', 'INSUFFICIENT_BALANCE', {
        currentBalance: account.balance,
        requestedAmount: amount
      });
    }

    // Process adjustment in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create adjustment transaction
      const transaction = await tx.transaction.create({
        data: {
          paymentAccountId: account.id,
          type: TRANSACTION_TYPES.ADJUSTMENT,
          amount: amount,
          direction: direction,
          status: TRANSACTION_STATUS.SUCCESS,
          description: `Manual balance adjustment by admin`,
          metadata: {
            reason: reason,
            adminId: adminId,
            previousBalance: account.balance,
            adjustedAt: new Date().toISOString()
          }
        }
      });

      // Update account balance
      const updatedAccount = await tx.paymentAccount.update({
        where: { id: account.id },
        data: {
          balance: direction === TRANSACTION_DIRECTIONS.CREDIT
            ? { increment: amount }
            : { decrement: amount }
        }
      });

      return { transaction, account: updatedAccount };
    });

    logger.info(
      `Balance adjusted for user ${userId} (${role}): ${direction} ${amount}, ` +
      `new balance: ${result.account.balance}, by admin: ${adminId}`
    );

    return {
      transactionId: result.transaction.id,
      userId: userId,
      role: role,
      previousBalance: account.balance,
      adjustmentAmount: amount,
      direction: direction,
      newBalance: result.account.balance,
      reason: reason
    };
  }

  /**
   * Get disputed transactions
   */
  async getDisputedTransactions(filters = {}, pagination = {}) {
    const { skip = 0, limit = 20 } = pagination;
    
    const where = {
      status: TRANSACTION_STATUS.DISPUTED
    };

    if (filters.type) where.type = filters.type;
    if (filters.fromDate || filters.toDate) {
      where.createdAt = {};
      if (filters.fromDate) where.createdAt.gte = new Date(filters.fromDate);
      if (filters.toDate) where.createdAt.lte = new Date(filters.toDate);
    }

    const [disputes, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          paymentAccount: {
            select: {
              userId: true,
              role: true
            }
          }
        }
      }),
      prisma.transaction.count({ where })
    ]);

    logger.info(`Admin fetched ${disputes.length} disputed transactions`);

    return {
      disputes,
      total
    };
  }

  /**
   * Update transaction status with reason
   */
  async updateTransactionStatus(transactionId, status, reason, adminId) {
    const transaction = await transactionRepository.findById(transactionId);
    
    if (!transaction) {
      throw new NotFoundError('Transaction not found');
    }

    const metadata = {
      ...transaction.metadata,
      statusUpdatedBy: adminId,
      statusUpdateReason: reason,
      statusUpdatedAt: new Date().toISOString(),
      previousStatus: transaction.status
    };

    const updatedTransaction = await transactionRepository.updateStatus(
      transactionId,
      status,
      metadata
    );

    logger.info(
      `Transaction ${transactionId} status updated from ${transaction.status} to ${status} ` +
      `by admin ${adminId}`
    );

    return updatedTransaction;
  }

  /**
   * Get platform statistics
   */
  async getPlatformStats() {
    const [
      totalUsers,
      totalExperts,
      totalListeners,
      totalTransactions,
      totalRevenue,
      activeUsers,
      recentTransactions
    ] = await Promise.all([
      prisma.paymentAccount.count({ where: { role: ACCOUNT_ROLES.USER } }),
      prisma.paymentAccount.count({ where: { role: ACCOUNT_ROLES.EXPERT } }),
      prisma.paymentAccount.count({ where: { role: ACCOUNT_ROLES.LISTENER } }),
      prisma.transaction.count(),
      prisma.billingRecord.aggregate({ _sum: { totalAmount: true } }),
      prisma.paymentAccount.count({ where: { isActive: true } }),
      prisma.transaction.count({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
          }
        }
      })
    ]);

    // Calculate success rate
    const successfulTransactions = await prisma.transaction.count({
      where: { status: TRANSACTION_STATUS.SUCCESS }
    });
    const successRate = totalTransactions > 0 
      ? (successfulTransactions / totalTransactions) * 100 
      : 0;

    return {
      totalUsers,
      totalExperts,
      totalListeners,
      totalTransactions,
      totalRevenue: totalRevenue._sum.totalAmount || 0,
      activeUsers,
      recentTransactions,
      successRate: successRate.toFixed(2)
    };
  }
}

module.exports = new AdminService();