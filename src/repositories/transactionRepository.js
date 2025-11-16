const prisma = require('../config/database');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

class TransactionRepository {
  /**
   * Create a new transaction
   */
  async create(transactionData) {
    try {
      const transaction = await prisma.transaction.create({
        data: transactionData
      });
      logger.info(`Transaction created: ${transaction.id}`);
      return transaction;
    } catch (error) {
      logger.error('Error creating transaction:', error);
      throw error;
    }
  }

  /**
   * Find transaction by ID
   */
  async findById(id) {
    try {
      const transaction = await prisma.transaction.findUnique({
        where: { id: parseInt(id) },
        include: {
          paymentAccount: {
            select: {
              userId: true,
              role: true
            }
          }
        }
      });
      return transaction;
    } catch (error) {
      logger.error('Error finding transaction by ID:', error);
      throw error;
    }
  }

  /**
   * Find transaction by external reference ID (Razorpay order ID)
   */
  async findByExternalRef(externalRefId) {
    try {
      const transaction = await prisma.transaction.findFirst({
        where: { externalRefId },
        include: {
          paymentAccount: true
        }
      });
      return transaction;
    } catch (error) {
      logger.error('Error finding transaction by external ref:', error);
      throw error;
    }
  }

  /**
   * Update transaction status
   */
  async updateStatus(id, status, metadata = null) {
    try {
      const updateData = { status };
      if (metadata) {
        updateData.metadata = metadata;
      }

      const transaction = await prisma.transaction.update({
        where: { id: parseInt(id) },
        data: updateData
      });

      logger.info(`Transaction ${id} status updated to ${status}`);
      return transaction;
    } catch (error) {
      logger.error('Error updating transaction status:', error);
      throw error;
    }
  }

  /**
   * Find transactions by account ID with filters and pagination
   */
  async findByAccountId(accountId, filters = {}, pagination = {}) {
    try {
      const { skip = 0, limit = 20 } = pagination;
      
      const where = { paymentAccountId: parseInt(accountId) };
      
      // Apply filters
      if (filters.type) where.type = filters.type;
      if (filters.status) where.status = filters.status;
      if (filters.direction) where.direction = filters.direction;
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
          orderBy: { createdAt: 'desc' }
        }),
        prisma.transaction.count({ where })
      ]);

      return { transactions, total };
    } catch (error) {
      logger.error('Error finding transactions by account:', error);
      throw error;
    }
  }

  /**
   * Get transaction summary by account
   */
  async getTransactionSummary(accountId, filters = {}) {
    try {
      const where = { paymentAccountId: parseInt(accountId) };
      
      if (filters.type) where.type = filters.type;
      if (filters.status) where.status = filters.status;
      if (filters.fromDate || filters.toDate) {
        where.createdAt = {};
        if (filters.fromDate) where.createdAt.gte = new Date(filters.fromDate);
        if (filters.toDate) where.createdAt.lte = new Date(filters.toDate);
      }

      const summary = await prisma.transaction.aggregate({
        where,
        _sum: {
          amount: true
        },
        _count: true
      });

      return {
        totalTransactions: summary._count,
        totalAmount: summary._sum.amount || 0
      };
    } catch (error) {
      logger.error('Error getting transaction summary:', error);
      throw error;
    }
  }
}

module.exports = new TransactionRepository();