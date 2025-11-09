const prisma = require('../config/database');
const logger = require('../utils/logger');

class BillingRepository {
  /**
   * Create a new billing record
   */
  async createBillingRecord(data) {
    try {
      const billingRecord = await prisma.billingRecord.create({
        data
      });
      logger.info(`Billing record created: ${billingRecord.id} for session: ${billingRecord.sessionId}`);
      return billingRecord;
    } catch (error) {
      logger.error('Error creating billing record:', error);
      throw error;
    }
  }

  /**
   * Find billing record by ID
   */
  async findById(id) {
    try {
      const billingRecord = await prisma.billingRecord.findUnique({
        where: { id: parseInt(id) }
      });
      return billingRecord;
    } catch (error) {
      logger.error('Error finding billing record by ID:', error);
      throw error;
    }
  }

  /**
   * Find billing record by session ID
   */
  async findBySessionId(sessionId) {
    try {
      const billingRecord = await prisma.billingRecord.findFirst({
        where: { sessionId }
      });
      return billingRecord;
    } catch (error) {
      logger.error('Error finding billing record by session ID:', error);
      throw error;
    }
  }

  /**
   * Update billed minutes and total amount
   */
  async updateBilledMinutes(id, minutes, totalAmount) {
    try {
      const billingRecord = await prisma.billingRecord.update({
        where: { id: parseInt(id) },
        data: {
          billedMinutes: minutes,
          totalAmount: totalAmount
        }
      });
      logger.info(`Billing record ${id} updated: ${minutes} minutes, total: ${totalAmount}`);
      return billingRecord;
    } catch (error) {
      logger.error('Error updating billed minutes:', error);
      throw error;
    }
  }

  /**
   * Update transaction ID
   */
  async updateTransactionId(id, transactionId) {
    try {
      const billingRecord = await prisma.billingRecord.update({
        where: { id: parseInt(id) },
        data: { transactionId: parseInt(transactionId) }
      });
      logger.info(`Billing record ${id} linked to transaction ${transactionId}`);
      return billingRecord;
    } catch (error) {
      logger.error('Error updating transaction ID:', error);
      throw error;
    }
  }

  /**
   * Get billing records by user ID
   */
  async findByUserId(userId, pagination = {}) {
    try {
      const { skip = 0, limit = 20 } = pagination;
      
      const [records, total] = await Promise.all([
        prisma.billingRecord.findMany({
          where: { userId: parseInt(userId) },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        prisma.billingRecord.count({
          where: { userId: parseInt(userId) }
        })
      ]);

      return { records, total };
    } catch (error) {
      logger.error('Error finding billing records by user:', error);
      throw error;
    }
  }

  /**
   * Get billing records by expert ID
   */
  async findByExpertId(expertId, pagination = {}) {
    try {
      const { skip = 0, limit = 20 } = pagination;
      
      const [records, total] = await Promise.all([
        prisma.billingRecord.findMany({
          where: { expertId: parseInt(expertId) },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        prisma.billingRecord.count({
          where: { expertId: parseInt(expertId) }
        })
      ]);

      return { records, total };
    } catch (error) {
      logger.error('Error finding billing records by expert:', error);
      throw error;
    }
  }
}

module.exports = new BillingRepository();