const razorpay = require('../config/razorpay');
const accountRepository = require('../repositories/accountRepository');
const transactionRepository = require('../repositories/transactionRepository');
const { 
  NotFoundError, 
  BadRequestError,
  ForbiddenError,
  PaymentGatewayError,
  ConflictError
} = require('../utils/errors');
const { 
  toPaise, 
  toRupees, 
  verifyRazorpaySignature,
  verifyWebhookSignature
} = require('../utils/helpers');
const { 
  TRANSACTION_TYPES, 
  TRANSACTION_STATUS,
  TRANSACTION_DIRECTIONS,
  BUSINESS_CONFIG,
  ACCOUNT_ROLES,
  PAYMENT_GATEWAYS,
  RAZORPAY_EVENTS,
  SOCKET_EVENTS
} = require('../config/constants');
const prisma = require('../config/database');
const logger = require('../utils/logger');

class RechargeService {
  /**
   * Initiate recharge order
   */
  async initiateRecharge(userId, amount, currency = 'INR') {
    // Validation
    if (amount < BUSINESS_CONFIG.MIN_RECHARGE_AMOUNT) {
      throw new BadRequestError(
        `Minimum recharge amount is ${BUSINESS_CONFIG.MIN_RECHARGE_AMOUNT} ${currency}`,
        'MIN_AMOUNT_NOT_MET',
        {
          provided: amount,
          minimum: BUSINESS_CONFIG.MIN_RECHARGE_AMOUNT
        }
      );
    }

    // Get user account
    const account = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.USER);
    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    if (!account.isActive) {
      throw new ForbiddenError('Account is inactive');
    }

    // Use Prisma transaction for atomicity
    const result = await prisma.$transaction(async (tx) => {
      // Create pending transaction
      const transaction = await tx.transaction.create({
        data: {
          paymentAccountId: account.id,
          type: TRANSACTION_TYPES.RECHARGE,
          amount: amount,
          direction: TRANSACTION_DIRECTIONS.CREDIT,
          status: TRANSACTION_STATUS.PENDING,
          description: 'Wallet recharge',
          gateway: PAYMENT_GATEWAYS.RAZORPAY
        }
      });

      // Create Razorpay order
      let razorpayOrder;
      try {
        razorpayOrder = await razorpay.orders.create({
          amount: toPaise(amount), // Convert to paise
          currency: currency,
          receipt: `txn_${transaction.id}`,
          notes: {
            transactionId: transaction.id,
            userId: userId,
            accountId: account.id
          }
        });
      } catch (error) {
        logger.error('Razorpay order creation failed:', error);
        throw new PaymentGatewayError('Failed to create payment order', {
          razorpayError: error.message
        });
      }

      // Update transaction with order ID
      const updatedTransaction = await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          externalRefId: razorpayOrder.id,
          metadata: {
            razorpayOrderId: razorpayOrder.id,
            amount: razorpayOrder.amount,
            currency: razorpayOrder.currency,
            status: razorpayOrder.status,
            createdAt: razorpayOrder.created_at
          }
        }
      });

      return {
        transaction: updatedTransaction,
        razorpayOrder
      };
    });

    logger.info(`Recharge initiated for user ${userId}, amount: ${amount}, orderId: ${result.razorpayOrder.id}`);

    return {
      orderId: result.razorpayOrder.id,
      amount: amount,
      currency: currency,
      razorpayKey: process.env.RAZORPAY_KEY_ID,
      transactionId: result.transaction.id,
      metadata: {
        name: `User ${userId}`,
        email: `user${userId}@example.com` // This should come from user service
      }
    };
  }

  /**
   * Verify payment and update balance
   */
  async verifyPayment(orderId, paymentId, signature, userId) {
    // Verify signature
    const isValid = verifyRazorpaySignature(
      orderId,
      paymentId,
      signature,
      process.env.RAZORPAY_KEY_SECRET
    );

    if (!isValid) {
      throw new BadRequestError('Invalid payment signature', 'INVALID_SIGNATURE');
    }

    // Find transaction by order ID
    const transaction = await transactionRepository.findByExternalRef(orderId);
    if (!transaction) {
      throw new NotFoundError('Transaction not found');
    }

    // Verify user owns this transaction
    if (transaction.paymentAccount.userId !== parseInt(userId)) {
      throw new ForbiddenError('Unauthorized access to transaction');
    }

    // Check for duplicate processing
    if (transaction.status === TRANSACTION_STATUS.SUCCESS) {
      logger.warn(`Duplicate payment verification attempt for transaction ${transaction.id}`);
      throw new ConflictError('Payment already processed', 'DUPLICATE_TRANSACTION');
    }

    // Process payment in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Update transaction status
      const updatedTransaction = await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          status: TRANSACTION_STATUS.SUCCESS,
          metadata: {
            ...transaction.metadata,
            paymentId: paymentId,
            signature: signature,
            verifiedAt: new Date().toISOString()
          }
        }
      });

      // Update account balance
      const updatedAccount = await tx.paymentAccount.update({
        where: { id: transaction.paymentAccountId },
        data: {
          balance: {
            increment: transaction.amount
          }
        }
      });

      return {
        transaction: updatedTransaction,
        account: updatedAccount
      };
    });

    logger.info(`Payment verified for user ${userId}, transaction: ${transaction.id}, amount: ${transaction.amount}`);

    // Emit WebSocket event for balance update
    this.emitBalanceUpdate(
      userId, 
      result.account.balance, 
      transaction.amount,
      result.account.balance - transaction.amount
    );

    return {
      transactionId: result.transaction.id,
      amount: result.transaction.amount,
      newBalance: result.account.balance,
      status: result.transaction.status,
      paymentId: paymentId
    };
  }

  /**
   * Get recharge history for a user
   */
  async getRechargeHistory(userId, filters = {}, pagination = {}) {
    // Get user account
    const account = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.USER);
    if (!account) {
      throw new NotFoundError('Payment account not found');
    }

    // Set filter for recharge transactions only
    const rechargeFilters = {
      ...filters,
      type: TRANSACTION_TYPES.RECHARGE
    };

    // Get transactions
    const result = await transactionRepository.findByAccountId(
      account.id,
      rechargeFilters,
      pagination
    );

    // Get summary
    const summary = await transactionRepository.getTransactionSummary(
      account.id,
      rechargeFilters
    );

    logger.info(`Recharge history fetched for user ${userId}, count: ${result.transactions.length}`);

    return {
      transactions: result.transactions,
      total: result.total,
      summary: summary
    };
  }

  /**
   * Handle Razorpay webhook events
   */
  async handleWebhook(event, payload) {
    logger.info(`Processing Razorpay webhook: ${event}`);

    switch (event) {
      case RAZORPAY_EVENTS.PAYMENT_CAPTURED:
        return await this.handlePaymentCaptured(payload.payment.entity);
      
      case RAZORPAY_EVENTS.PAYMENT_FAILED:
        return await this.handlePaymentFailed(payload.payment.entity);
      
      case RAZORPAY_EVENTS.PAYMENT_AUTHORIZED:
        return await this.handlePaymentAuthorized(payload.payment.entity);
      
      default:
        logger.warn(`Unhandled webhook event: ${event}`);
        return { success: true, message: 'Event ignored' };
    }
  }

  /**
   * Handle payment captured event
   */
  async handlePaymentCaptured(paymentEntity) {
    const orderId = paymentEntity.order_id;
    const paymentId = paymentEntity.id;

    // Find transaction
    const transaction = await transactionRepository.findByExternalRef(orderId);
    if (!transaction) {
      logger.warn(`Transaction not found for order: ${orderId}`);
      return { success: false, message: 'Transaction not found' };
    }

    // Skip if already processed
    if (transaction.status === TRANSACTION_STATUS.SUCCESS) {
      logger.info(`Transaction ${transaction.id} already processed`);
      return { success: true, message: 'Already processed' };
    }

    // Update transaction and credit balance
    const result = await prisma.$transaction(async (tx) => {
      const updatedTransaction = await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          status: TRANSACTION_STATUS.SUCCESS,
          metadata: {
            ...transaction.metadata,
            paymentId: paymentId,
            capturedAt: new Date().toISOString(),
            webhookProcessed: true
          }
        }
      });

      const updatedAccount = await tx.paymentAccount.update({
        where: { id: transaction.paymentAccountId },
        data: {
          balance: {
            increment: transaction.amount
          }
        }
      });

      return { transaction: updatedTransaction, account: updatedAccount };
    });

    logger.info(`Payment captured via webhook: ${paymentId}, transaction: ${transaction.id}`);

    // Emit WebSocket event
    this.emitBalanceUpdate(
      transaction.paymentAccount.userId,
      result.account.balance,
      transaction.amount,
      result.account.balance - transaction.amount
    );

    return { success: true, message: 'Payment captured successfully' };
  }

  /**
   * Handle payment failed event
   */
  async handlePaymentFailed(paymentEntity) {
    const orderId = paymentEntity.order_id;

    const transaction = await transactionRepository.findByExternalRef(orderId);
    if (!transaction) {
      logger.warn(`Transaction not found for failed payment: ${orderId}`);
      return { success: false, message: 'Transaction not found' };
    }

    await transactionRepository.updateStatus(
      transaction.id,
      TRANSACTION_STATUS.FAILED,
      {
        ...transaction.metadata,
        failureReason: paymentEntity.error_description,
        failedAt: new Date().toISOString()
      }
    );

    logger.info(`Payment failed: order ${orderId}, reason: ${paymentEntity.error_description}`);

    return { success: true, message: 'Payment failure recorded' };
  }

  /**
   * Handle payment authorized event
   */
  async handlePaymentAuthorized(paymentEntity) {
    const orderId = paymentEntity.order_id;

    const transaction = await transactionRepository.findByExternalRef(orderId);
    if (!transaction) {
      return { success: false, message: 'Transaction not found' };
    }

    await transactionRepository.updateStatus(
      transaction.id,
      TRANSACTION_STATUS.PROCESSING,
      {
        ...transaction.metadata,
        authorizedAt: new Date().toISOString()
      }
    );

    logger.info(`Payment authorized: order ${orderId}`);

    return { success: true, message: 'Payment authorization recorded' };
  }

  /**
   * Emit balance update via WebSocket
   */
  emitBalanceUpdate(userId, newBalance, change, previousBalance) {
    try {
      const io = require('../index').io;
      
      io.to(`user_${userId}`).emit(SOCKET_EVENTS.BALANCE_UPDATED, {
        userId,
        previousBalance,
        newBalance,
        change,
        reason: 'recharge',
        timestamp: new Date().toISOString()
      });

      logger.debug(`Balance update event emitted for user ${userId}`);
    } catch (error) {
      logger.error('Error emitting balance update:', error);
      // Don't throw error, just log it
    }
  }
}

module.exports = new RechargeService();