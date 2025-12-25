const billingRepository = require('../repositories/billingRepository');
const accountRepository = require('../repositories/accountRepository');
const transactionRepository = require('../repositories/transactionRepository');
const {
  NotFoundError,
  BadRequestError,
  PaymentRequiredError,
  ConflictError,
  ForbiddenError
} = require('../utils/errors');
const {
  calculateCommission,
  calculateNetAmount,
  formatAmount
} = require('../utils/helpers');
const {
  TRANSACTION_TYPES,
  TRANSACTION_STATUS,
  TRANSACTION_DIRECTIONS,
  ACCOUNT_ROLES,
  SESSION_TYPES,
  SOCKET_EVENTS,
  BUSINESS_CONFIG
} = require('../config/constants');
const prisma = require('../config/database');
const logger = require('../utils/logger');

class BillingService {
  /**
   * Start a billing session
   */
  async startBillingSession(sessionData) {
    const { sessionId, sessionType, userId, expertId, ratePerMinute } = sessionData;

    // Validate session type
    if (!Object.values(SESSION_TYPES).includes(sessionType)) {
      throw new BadRequestError('Invalid session type');
    }

    // Validate rate
    if (ratePerMinute <= 0) {
      throw new BadRequestError('Rate per minute must be positive');
    }

    // Check if session already exists
    const existingSession = await billingRepository.findBySessionId(sessionId);
    if (existingSession) {
      throw new ConflictError('Billing session already exists for this session ID');
    }

    // Get user account and check balance
    const userAccount = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.USER);
    if (!userAccount) {
      throw new NotFoundError('User payment account not found');
    }

    if (!userAccount.isActive) {
      throw new ForbiddenError('User account is inactive');
    }

    // Check if user has sufficient balance for at least 1 minute
    if (userAccount.balance < ratePerMinute) {
      throw new PaymentRequiredError('Insufficient balance to start session', {
        currentBalance: userAccount.balance,
        requiredAmount: ratePerMinute,
        estimatedMinutes: 0
      });
    }

    // Get expert/listener account
    let providerAccount = await accountRepository.findByUserIdAndRole(expertId, ACCOUNT_ROLES.EXPERT);
    if (!providerAccount) {
      providerAccount = await accountRepository.findByUserIdAndRole(expertId, ACCOUNT_ROLES.LISTENER);
    }
    if (!providerAccount) {
      throw new NotFoundError('Expert/Listener payment account not found');
    }

    if (!providerAccount.isActive) {
      throw new ForbiddenError('Expert/Listener account is inactive');
    }

    // Create billing record
    const billingRecord = await billingRepository.createBillingRecord({
      sessionId,
      sessionType,
      userId: parseInt(userId),
      expertId: parseInt(expertId),
      billedMinutes: 0,
      ratePerMinute: parseFloat(ratePerMinute),
      totalAmount: 0
    });

    const estimatedMinutes = Math.floor(userAccount.balance / ratePerMinute);

    logger.info(`Billing session started: ${sessionId}, user: ${userId}, expert: ${expertId}`);

    // Emit WebSocket start event
    this.emitSessionStart(userId, {
      billingRecordId: billingRecord.id,
      sessionId,
      sessionType,
      ratePerMinute,
      userBalance: userAccount.balance,
      estimatedMinutes
    });

    return {
      billingRecordId: billingRecord.id,
      sessionId,
      userBalance: userAccount.balance,
      estimatedMinutes,
      ratePerMinute,
      canProceed: true
    };
  }

  /**
   * Deduct per minute
   */
  async deductPerMinute(sessionId, minutes = 1) {
    // Find billing record
    const billingRecord = await billingRepository.findBySessionId(sessionId);
    if (!billingRecord) {
      throw new NotFoundError('Billing session not found');
    }

    // Get user account
    const userAccount = await accountRepository.findByUserIdAndRole(
      billingRecord.userId,
      ACCOUNT_ROLES.USER
    );
    if (!userAccount) {
      throw new NotFoundError('User payment account not found');
    }

    // Calculate amount to deduct
    const amountToDeduct = formatAmount(billingRecord.ratePerMinute * minutes);

    // Check if user has sufficient balance
    if (userAccount.balance < amountToDeduct) {
      logger.warn(`Insufficient balance for session ${sessionId}, user: ${billingRecord.userId}`);
      
      // Emit insufficient balance event
      this.emitInsufficientBalance(billingRecord.userId, {
        sessionId,
        currentBalance: userAccount.balance,
        requiredAmount: amountToDeduct
      });

      return {
        canContinue: false,
        reason: 'insufficient_balance',
        currentBalance: userAccount.balance,
        requiredAmount: amountToDeduct
      };
    }

    // Process deduction in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create debit transaction
      const transaction = await tx.transaction.create({
        data: {
          paymentAccountId: userAccount.id,
          type: TRANSACTION_TYPES.DEDUCTION,
          amount: amountToDeduct,
          direction: TRANSACTION_DIRECTIONS.DEBIT,
          status: TRANSACTION_STATUS.SUCCESS,
          description: `${billingRecord.sessionType} session billing - ${minutes} minute(s)`,
          metadata: {
            sessionId,
            sessionType: billingRecord.sessionType,
            expertId: billingRecord.expertId,
            billingRecordId: billingRecord.id,
            minutes
          }
        }
      });

      // Deduct from user balance
      const updatedAccount = await tx.paymentAccount.update({
        where: { id: userAccount.id },
        data: {
          balance: {
            decrement: amountToDeduct
          }
        }
      });

      // Update billing record
      const newTotalMinutes = billingRecord.billedMinutes + minutes;
      const newTotalAmount = formatAmount(billingRecord.totalAmount + amountToDeduct);

      const updatedBillingRecord = await tx.billingRecord.update({
        where: { id: billingRecord.id },
        data: {
          billedMinutes: newTotalMinutes,
          totalAmount: newTotalAmount
        }
      });

      return {
        transaction,
        account: updatedAccount,
        billingRecord: updatedBillingRecord
      };
    });

    logger.info(
      `Deducted ${amountToDeduct} from user ${billingRecord.userId}, ` +
      `session: ${sessionId}, new balance: ${result.account.balance}`
    );

    // Emit tick event
    this.emitSessionTick(billingRecord.userId, {
      sessionId,
      minute: result.billingRecord.billedMinutes,
      amountDeducted: amountToDeduct,
      newBalance: result.account.balance,
      totalBilled: result.billingRecord.totalAmount
    });

    // Check if balance is getting low
    if (result.account.balance < BUSINESS_CONFIG.LOW_BALANCE_THRESHOLD) {
      this.emitLowBalanceWarning(billingRecord.userId, {
        sessionId,
        currentBalance: result.account.balance,
        threshold: BUSINESS_CONFIG.LOW_BALANCE_THRESHOLD
      });
    }

    return {
      transactionId: result.transaction.id,
      amountDeducted: amountToDeduct,
      newBalance: result.account.balance,
      totalBilledMinutes: result.billingRecord.billedMinutes,
      totalAmount: result.billingRecord.totalAmount,
      canContinue: result.account.balance >= billingRecord.ratePerMinute
    };
  }

  /**
   * Credit expert with earnings
   */
  async creditExpert(billingRecordId, commissionPercentage = BUSINESS_CONFIG.COMMISSION_PERCENTAGE) {
    // Find billing record
    const billingRecord = await billingRepository.findById(billingRecordId);
    if (!billingRecord) {
      throw new NotFoundError('Billing record not found');
    }

    // Check if already credited
    if (billingRecord.transactionId) {
      logger.warn(`Expert already credited for billing record ${billingRecordId}`);
      throw new ConflictError('Expert already credited for this session');
    }

    // Get expert/listener account
    let expertAccount = await accountRepository.findByUserIdAndRole(
      billingRecord.expertId,
      ACCOUNT_ROLES.EXPERT
    );
    if (!expertAccount) {
      expertAccount = await accountRepository.findByUserIdAndRole(
        billingRecord.expertId,
        ACCOUNT_ROLES.LISTENER
      );
    }
    if (!expertAccount) {
      throw new NotFoundError('Expert/Listener payment account not found');
    }

    const grossAmount = billingRecord.totalAmount;
    const commission = calculateCommission(grossAmount, commissionPercentage);
    const netAmount = calculateNetAmount(grossAmount, commissionPercentage);

    // Process credit in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create earning transaction
      const transaction = await tx.transaction.create({
        data: {
          paymentAccountId: expertAccount.id,
          type: TRANSACTION_TYPES.EARNING,
          amount: netAmount,
          direction: TRANSACTION_DIRECTIONS.CREDIT,
          status: TRANSACTION_STATUS.SUCCESS,
          description: `${billingRecord.sessionType} session earnings`,
          metadata: {
            sessionId: billingRecord.sessionId,
            sessionType: billingRecord.sessionType,
            userId: billingRecord.userId,
            billingRecordId: billingRecord.id,
            grossAmount,
            commission,
            commissionPercentage,
            netAmount,
            billedMinutes: billingRecord.billedMinutes
          }
        }
      });

      // Credit expert balance
      const updatedAccount = await tx.paymentAccount.update({
        where: { id: expertAccount.id },
        data: {
          balance: {
            increment: netAmount
          }
        }
      });

      // Update billing record with transaction ID
      const updatedBillingRecord = await tx.billingRecord.update({
        where: { id: billingRecord.id },
        data: { transactionId: transaction.id }
      });

      return {
        transaction,
        account: updatedAccount,
        billingRecord: updatedBillingRecord
      };
    });

    logger.info(
      `Expert ${billingRecord.expertId} credited ${netAmount}, ` +
      `session: ${billingRecord.sessionId}, commission: ${commission}`
    );

    // Emit balance update for expert
    this.emitBalanceUpdate(billingRecord.expertId, {
      previousBalance: result.account.balance - netAmount,
      newBalance: result.account.balance,
      change: netAmount,
      reason: 'session_earning'
    });

    return {
      transactionId: result.transaction.id,
      grossAmount,
      commission,
      netAmount,
      expertNewBalance: result.account.balance
    };
  }

  /**
   * End billing session
   */
  async endBillingSession(sessionId, commissionPercentage = BUSINESS_CONFIG.COMMISSION_PERCENTAGE) {
    // Find billing record
    const billingRecord = await billingRepository.findBySessionId(sessionId);
    if (!billingRecord) {
      throw new NotFoundError('Billing session not found');
    }

    // Get user account for final balance
    const userAccount = await accountRepository.findByUserIdAndRole(
      billingRecord.userId,
      ACCOUNT_ROLES.USER
    );

    // Credit expert if not already done and there's an amount to credit
    let expertCreditResult = null;
    if (!billingRecord.transactionId && billingRecord.totalAmount > 0) {
      expertCreditResult = await this.creditExpert(billingRecord.id, commissionPercentage);
    }

    logger.info(`Billing session ended: ${sessionId}, total: ${billingRecord.totalAmount}`);

    // Emit session end event
    this.emitSessionEnd(billingRecord.userId, {
      sessionId,
      totalMinutes: billingRecord.billedMinutes,
      totalAmount: billingRecord.totalAmount,
      finalBalance: userAccount.balance,
      reason: 'session_ended'
    });

    return {
      billingRecordId: billingRecord.id,
      totalMinutes: billingRecord.billedMinutes,
      totalAmount: billingRecord.totalAmount,
      userFinalBalance: userAccount.balance,
      expertCredited: expertCreditResult?.netAmount || 0,
      platformCommission: expertCreditResult?.commission || 0
    };
  }

  /**
   * Get session details
   */
  async getSessionDetails(sessionId) {
    const billingRecord = await billingRepository.findBySessionId(sessionId);
    if (!billingRecord) {
      throw new NotFoundError('Billing session not found');
    }

    return billingRecord;
  }

  /**
   * Emit session start event
   */
  emitSessionStart(userId, data) {
    try {
      const io = require('../index').io;
      io.to(`user_${userId}`).emit(SOCKET_EVENTS.BILLING_SESSION_START, {
        ...data,
        timestamp: new Date().toISOString()
      });
      logger.debug(`Session start event emitted for user ${userId}`);
    } catch (error) {
      logger.error('Error emitting session start:', error);
    }
  }

  /**
   * Emit session tick event
   */
  emitSessionTick(userId, data) {
    try {
      const io = require('../index').io;
      io.to(`user_${userId}`).emit(SOCKET_EVENTS.BILLING_SESSION_TICK, {
        ...data,
        timestamp: new Date().toISOString()
      });
      logger.debug(`Session tick event emitted for user ${userId}, minute: ${data.minute}`);
    } catch (error) {
      logger.error('Error emitting session tick:', error);
    }
  }

  /**
   * Emit insufficient balance event
   */
  emitInsufficientBalance(userId, data) {
    try {
      const io = require('../index').io;
      io.to(`user_${userId}`).emit(SOCKET_EVENTS.BILLING_SESSION_INSUFFICIENT, {
        ...data,
        action: 'terminate_session',
        timestamp: new Date().toISOString()
      });
      logger.debug(`Insufficient balance event emitted for user ${userId}`);
    } catch (error) {
      logger.error('Error emitting insufficient balance:', error);
    }
  }

  /**
   * Emit session end event
   */
  emitSessionEnd(userId, data) {
    try {
      const io = require('../index').io;
      io.to(`user_${userId}`).emit(SOCKET_EVENTS.BILLING_SESSION_END, {
        ...data,
        timestamp: new Date().toISOString()
      });
      logger.debug(`Session end event emitted for user ${userId}`);
    } catch (error) {
      logger.error('Error emitting session end:', error);
    }
  }

  /**
   * Emit low balance warning
   */
  emitLowBalanceWarning(userId, data) {
    try {
      const io = require('../index').io;
      io.to(`user_${userId}`).emit(SOCKET_EVENTS.LOW_BALANCE_WARNING, {
        ...data,
        timestamp: new Date().toISOString()
      });
      logger.debug(`Low balance warning emitted for user ${userId}`);
    } catch (error) {
      logger.error('Error emitting low balance warning:', error);
    }
  }

  /**
   * Emit balance update
   */
  emitBalanceUpdate(userId, data) {
    try {
      const io = require('../index').io;
      io.to(`user_${userId}`).emit(SOCKET_EVENTS.BALANCE_UPDATED, {
        userId,
        ...data,
        timestamp: new Date().toISOString()
      });
      logger.debug(`Balance update event emitted for user ${userId}`);
    } catch (error) {
      logger.error('Error emitting balance update:', error);
    }
  }
}

module.exports = new BillingService();