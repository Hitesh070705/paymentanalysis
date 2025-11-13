const transactionRepository = require('../repositories/transactionRepository');
const accountRepository = require('../repositories/accountRepository');
const razorpay = require('../config/razorpay');
const {
  NotFoundError,
  BadRequestError,
  ConflictError,
  PaymentGatewayError
} = require('../utils/errors');
const {
  TRANSACTION_TYPES,
  TRANSACTION_STATUS,
  TRANSACTION_DIRECTIONS,
  ACCOUNT_ROLES,
  PAYMENT_GATEWAYS
} = require('../config/constants');
const prisma = require('../config/database');
const logger = require('../utils/logger');

class TransactionService {
  /**
   * Get user transactions with filters and pagination
   */
  async getUserTransactions(userId, filters = {}, pagination = {}) {
    // Get user account
    const account = await accountRepository.findByUserIdAndRole(
      userId,
      filters.role || ACCOUNT_ROLES.USER
    );
    
    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    // Get transactions
    const result = await transactionRepository.findByAccountId(
      account.id,
      filters,
      pagination
    );

    // Get summary
    const summary = await transactionRepository.getTransactionSummary(
      account.id,
      filters
    );

    logger.info(`Transactions fetched for user ${userId}, count: ${result.transactions.length}`);

    return {
      transactions: result.transactions,
      total: result.total,
      summary: {
        ...summary,
        currentBalance: account.balance
      }
    };
  }

  /**
   * Get transaction details by ID
   */
  async getTransactionDetails(transactionId) {
    const transaction = await transactionRepository.findById(transactionId);
    
    if (!transaction) {
      throw new NotFoundError('Transaction not found');
    }

    logger.info(`Transaction details fetched: ${transactionId}`);

    return transaction;
  }

  /**
   * Process refund for a transaction
   */
  async processRefund(transactionId, amount, reason, refundToSource = true) {
    // Get original transaction
    const originalTransaction = await transactionRepository.findById(transactionId);
    
    if (!originalTransaction) {
      throw new NotFoundError('Transaction not found');
    }

    // Validate transaction is refundable
    if (originalTransaction.status === TRANSACTION_STATUS.REFUNDED) {
      throw new ConflictError('Transaction already refunded');
    }

    if (originalTransaction.status !== TRANSACTION_STATUS.SUCCESS) {
      throw new BadRequestError('Only successful transactions can be refunded');
    }

    if (originalTransaction.direction !== TRANSACTION_DIRECTIONS.CREDIT) {
      throw new BadRequestError('Only credit transactions can be refunded');
    }

    // Validate refund amount
    if (amount > originalTransaction.amount) {
      throw new BadRequestError('Refund amount cannot exceed original transaction amount', 'INVALID_REFUND_AMOUNT', {
        originalAmount: originalTransaction.amount,
        requestedRefund: amount
      });
    }

    // Get account
    const account = await accountRepository.findById(originalTransaction.paymentAccountId);
    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    // Check if account has sufficient balance for refund
    if (account.balance < amount) {
      throw new BadRequestError('Insufficient balance in account to process refund', 'INSUFFICIENT_BALANCE_FOR_REFUND', {
        currentBalance: account.balance,
        refundAmount: amount
      });
    }

    let razorpayRefundId = null;

    // If refunding to source and transaction was through Razorpay
    if (refundToSource && originalTransaction.gateway === PAYMENT_GATEWAYS.RAZORPAY) {
      try {
        // Get payment ID from metadata
        const paymentId = originalTransaction.metadata?.paymentId;
        
        if (paymentId) {
          // Create Razorpay refund
          const razorpayRefund = await razorpay.payments.refund(paymentId, {
            amount: Math.round(amount * 100), // Convert to paise
            notes: {
              reason: reason,
              originalTransactionId: transactionId
            }
          });

          razorpayRefundId = razorpayRefund.id;
          logger.info(`Razorpay refund created: ${razorpayRefundId}`);
        } else {
          logger.warn(`No payment ID found for transaction ${transactionId}, processing wallet refund`);
          refundToSource = false;
        }
      } catch (error) {
        logger.error('Razorpay refund failed:', error);
        throw new PaymentGatewayError('Failed to process refund with payment gateway', {
          razorpayError: error.message
        });
      }
    }

    // Process refund in database transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create refund transaction
      const refundTransaction = await tx.transaction.create({
        data: {
          paymentAccountId: account.id,
          type: TRANSACTION_TYPES.REFUND,
          amount: amount,
          direction: TRANSACTION_DIRECTIONS.DEBIT,
          status: refundToSource ? TRANSACTION_STATUS.PROCESSING : TRANSACTION_STATUS.SUCCESS,
          description: `Refund for transaction #${transactionId}`,
          gateway: refundToSource ? PAYMENT_GATEWAYS.RAZORPAY : null,
          externalRefId: razorpayRefundId,
          metadata: {
            originalTransactionId: transactionId,
            reason: reason,
            refundToSource: refundToSource,
            razorpayRefundId: razorpayRefundId
          }
        }
      });

      // Update original transaction status
      await tx.transaction.update({
        where: { id: parseInt(transactionId) },
        data: {
          status: TRANSACTION_STATUS.REFUNDED,
          metadata: {
            ...originalTransaction.metadata,
            refundedAt: new Date().toISOString(),
            refundTransactionId: refundTransaction.id,
            refundAmount: amount,
            refundReason: reason
          }
        }
      });

      // If not refunding to source, deduct from wallet
      let updatedAccount = account;
      if (!refundToSource) {
        updatedAccount = await tx.paymentAccount.update({
          where: { id: account.id },
          data: {
            balance: {
              decrement: amount
            }
          }
        });
      }

      return {
        refundTransaction,
        updatedAccount
      };
    });

    logger.info(
      `Refund processed: ${amount} for transaction ${transactionId}, ` +
      `refund transaction: ${result.refundTransaction.id}`
    );

    return {
      refundTransactionId: result.refundTransaction.id,
      originalTransactionId: parseInt(transactionId),
      refundAmount: amount,
      refundStatus: result.refundTransaction.status,
      razorpayRefundId: razorpayRefundId,
      refundToSource: refundToSource,
      estimatedTime: refundToSource ? '5-7 business days' : 'Immediate',
      newBalance: refundToSource ? account.balance : result.updatedAccount.balance
    };
  }

  /**
   * Get pending transactions (for reconciliation)
   */
  async getPendingTransactions(filters = {}) {
    const { olderThan = 30, type } = filters; // olderThan in minutes

    const cutoffTime = new Date();
    cutoffTime.setMinutes(cutoffTime.getMinutes() - olderThan);

    const where = {
      status: TRANSACTION_STATUS.PENDING,
      createdAt: {
        lte: cutoffTime
      }
    };

    if (type) {
      where.type = type;
    }

    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        paymentAccount: {
          select: {
            userId: true,
            role: true
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    });

    logger.info(`Pending transactions fetched: ${transactions.length} (older than ${olderThan} minutes)`);

    return {
      pendingTransactions: transactions.map(t => ({
        ...t,
        ageMinutes: Math.floor((Date.now() - t.createdAt.getTime()) / 60000)
      })),
      count: transactions.length,
      cutoffTime: cutoffTime.toISOString()
    };
  }

  /**
   * Update transaction status (admin function)
   */
  async updateTransactionStatus(transactionId, status, metadata = null) {
    const transaction = await transactionRepository.findById(transactionId);
    
    if (!transaction) {
      throw new NotFoundError('Transaction not found');
    }

    const updateData = { status };
    if (metadata) {
      updateData.metadata = {
        ...transaction.metadata,
        ...metadata,
        statusUpdatedAt: new Date().toISOString()
      };
    }

    const updatedTransaction = await transactionRepository.updateStatus(
      transactionId,
      status,
      updateData.metadata
    );

    logger.info(`Transaction ${transactionId} status updated to ${status}`);

    return updatedTransaction;
  }

  /**
   * Get transaction statistics
   */
  async getTransactionStats(userId, role = ACCOUNT_ROLES.USER, dateRange = {}) {
    const account = await accountRepository.findByUserIdAndRole(userId, role);
    
    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    const filters = {};
    if (dateRange.fromDate) filters.fromDate = dateRange.fromDate;
    if (dateRange.toDate) filters.toDate = dateRange.toDate;

    // Get totals by type
    const stats = await prisma.transaction.groupBy({
      by: ['type', 'status'],
      where: {
        paymentAccountId: account.id,
        ...(filters.fromDate && {
          createdAt: {
            gte: new Date(filters.fromDate),
            ...(filters.toDate && { lte: new Date(filters.toDate) })
          }
        })
      },
      _sum: {
        amount: true
      },
      _count: true
    });

    const summary = {
      totalTransactions: 0,
      totalAmount: 0,
      byType: {},
      byStatus: {},
      currentBalance: account.balance
    };

    stats.forEach(stat => {
      summary.totalTransactions += stat._count;
      summary.totalAmount += stat._sum.amount || 0;

      if (!summary.byType[stat.type]) {
        summary.byType[stat.type] = { count: 0, amount: 0 };
      }
      summary.byType[stat.type].count += stat._count;
      summary.byType[stat.type].amount += stat._sum.amount || 0;

      if (!summary.byStatus[stat.status]) {
        summary.byStatus[stat.status] = { count: 0, amount: 0 };
      }
      summary.byStatus[stat.status].count += stat._count;
      summary.byStatus[stat.status].amount += stat._sum.amount || 0;
    });

    return summary;
  }
}

module.exports = new TransactionService();