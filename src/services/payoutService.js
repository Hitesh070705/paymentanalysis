const razorpay = require('../config/razorpay');
const accountRepository = require('../repositories/accountRepository');
const transactionRepository = require('../repositories/transactionRepository');
const {
  NotFoundError,
  BadRequestError,
  PaymentGatewayError,
  ConflictError,
  ForbiddenError
} = require('../utils/errors');
const {
  toPaise,
  toRupees,
  maskSensitiveData,
  isValidIFSC
} = require('../utils/helpers');
const {
  TRANSACTION_TYPES,
  TRANSACTION_STATUS,
  TRANSACTION_DIRECTIONS,
  ACCOUNT_ROLES,
  PAYMENT_GATEWAYS,
  BUSINESS_CONFIG,
  RAZORPAY_EVENTS,
  SOCKET_EVENTS
} = require('../config/constants');
const prisma = require('../config/database');
const logger = require('../utils/logger');

class PayoutService {
  /**
   * Initiate payout to expert's bank account
   */
  async initiatePayout(expertId, amount, bankAccountDetails) {
    // Get expert/listener account
    let expertAccount = await accountRepository.findByUserIdAndRole(
      expertId,
      ACCOUNT_ROLES.EXPERT
    );
    if (!expertAccount) {
      expertAccount = await accountRepository.findByUserIdAndRole(
        expertId,
        ACCOUNT_ROLES.LISTENER
      );
    }
    
    if (!expertAccount) {
      throw new NotFoundError('Expert/Listener payment account not found');
    }

    if (!expertAccount.isActive) {
      throw new ForbiddenError('Expert/Listener account is inactive');
    }

    // Validate minimum payout amount
    if (amount < BUSINESS_CONFIG.MIN_PAYOUT_AMOUNT) {
      throw new BadRequestError(
        `Minimum payout amount is ${BUSINESS_CONFIG.MIN_PAYOUT_AMOUNT} INR`,
        'MIN_AMOUNT_NOT_MET',
        {
          provided: amount,
          minimum: BUSINESS_CONFIG.MIN_PAYOUT_AMOUNT
        }
      );
    }

    // Check if expert has sufficient balance
    if (expertAccount.balance < amount) {
      throw new BadRequestError(
        'Insufficient balance for payout',
        'INSUFFICIENT_BALANCE',
        {
          currentBalance: expertAccount.balance,
          requestedAmount: amount
        }
      );
    }

    // Validate bank account details
    if (!isValidIFSC(bankAccountDetails.ifsc)) {
      throw new BadRequestError('Invalid IFSC code', 'INVALID_BANK_ACCOUNT');
    }

    // Process payout in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create withdrawal transaction
      const transaction = await tx.transaction.create({
        data: {
          paymentAccountId: expertAccount.id,
          type: TRANSACTION_TYPES.WITHDRAWAL,
          amount: amount,
          direction: TRANSACTION_DIRECTIONS.DEBIT,
          status: TRANSACTION_STATUS.PROCESSING,
          description: 'Payout to bank account',
          gateway: PAYMENT_GATEWAYS.RAZORPAY
        }
      });

      // Debit expert balance
      const updatedAccount = await tx.paymentAccount.update({
        where: { id: expertAccount.id },
        data: {
          balance: {
            decrement: amount
          }
        }
      });

      // Create Razorpay contact (if needed)
      let contactId;
      try {
        const contact = await razorpay.contacts.create({
          name: bankAccountDetails.accountHolderName,
          email: `expert${expertId}@example.com`, // Should come from user service
          contact: bankAccountDetails.phone || '9999999999',
          type: 'employee',
          reference_id: `expert_${expertId}`,
          notes: {
            expertId: expertId
          }
        });
        contactId = contact.id;
      } catch (error) {
        logger.error('Razorpay contact creation failed:', error);
        // Contact might already exist, try to fetch it
        try {
          const contacts = await razorpay.contacts.all({
            reference_id: `expert_${expertId}`
          });
          if (contacts.items.length > 0) {
            contactId = contacts.items[0].id;
          } else {
            throw error;
          }
        } catch (fetchError) {
          throw new PaymentGatewayError('Failed to create/fetch contact', {
            error: error.message
          });
        }
      }

      // Create Razorpay fund account
      let fundAccountId;
      try {
        const fundAccount = await razorpay.fundAccount.create({
          contact_id: contactId,
          account_type: 'bank_account',
          bank_account: {
            name: bankAccountDetails.accountHolderName,
            ifsc: bankAccountDetails.ifsc,
            account_number: bankAccountDetails.accountNumber
          }
        });
        fundAccountId = fundAccount.id;
      } catch (error) {
        logger.error('Razorpay fund account creation failed:', error);
        throw new PaymentGatewayError('Failed to create fund account', {
          error: error.message
        });
      }

      // Create Razorpay payout
      let razorpayPayout;
      try {
        razorpayPayout = await razorpay.payouts.create({
          account_number: process.env.RAZORPAY_ACCOUNT_NUMBER || '2323230041626875', // Your Razorpay account
          fund_account_id: fundAccountId,
          amount: toPaise(amount),
          currency: 'INR',
          mode: 'IMPS',
          purpose: 'payout',
          queue_if_low_balance: true,
          reference_id: `txn_${transaction.id}`,
          narration: 'Expert payout',
          notes: {
            transactionId: transaction.id,
            expertId: expertId
          }
        });
      } catch (error) {
        logger.error('Razorpay payout creation failed:', error);
        throw new PaymentGatewayError('Failed to create payout', {
          error: error.message
        });
      }

      // Update transaction with payout details
      const updatedTransaction = await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          externalRefId: razorpayPayout.id,
          metadata: {
            payoutId: razorpayPayout.id,
            contactId: contactId,
            fundAccountId: fundAccountId,
            accountNumber: maskSensitiveData(bankAccountDetails.accountNumber, 4),
            ifsc: bankAccountDetails.ifsc,
            accountHolderName: bankAccountDetails.accountHolderName,
            payoutStatus: razorpayPayout.status,
            mode: razorpayPayout.mode,
            createdAt: new Date(razorpayPayout.created_at * 1000).toISOString()
          }
        }
      });

      return {
        transaction: updatedTransaction,
        account: updatedAccount,
        razorpayPayout
      };
    });

    logger.info(
      `Payout initiated for expert ${expertId}, amount: ${amount}, ` +
      `payout ID: ${result.razorpayPayout.id}`
    );

    return {
      payoutId: result.razorpayPayout.id,
      transactionId: result.transaction.id,
      amount: amount,
      status: result.razorpayPayout.status,
      accountNumber: maskSensitiveData(bankAccountDetails.accountNumber, 4),
      ifsc: bankAccountDetails.ifsc,
      mode: result.razorpayPayout.mode,
      estimatedTime: this.getEstimatedTime(result.razorpayPayout.mode),
      fee: toRupees(result.razorpayPayout.fees || 0),
      tax: toRupees(result.razorpayPayout.tax || 0)
    };
  }

  /**
   * Get payout status from Razorpay
   */
  async getPayoutStatus(payoutId) {
    // Find transaction by external ref
    const transaction = await transactionRepository.findByExternalRef(payoutId);
    
    if (!transaction) {
      throw new NotFoundError('Payout not found');
    }

    // Fetch latest status from Razorpay
    let razorpayPayout;
    try {
      razorpayPayout = await razorpay.payouts.fetch(payoutId);
    } catch (error) {
      logger.error('Failed to fetch payout from Razorpay:', error);
      throw new PaymentGatewayError('Failed to fetch payout status', {
        error: error.message
      });
    }

    // Update transaction if status changed
    const razorpayStatus = razorpayPayout.status;
    let mappedStatus = TRANSACTION_STATUS.PROCESSING;

    if (razorpayStatus === 'processed') {
      mappedStatus = TRANSACTION_STATUS.SUCCESS;
    } else if (razorpayStatus === 'reversed' || razorpayStatus === 'failed') {
      mappedStatus = TRANSACTION_STATUS.FAILED;
    } else if (razorpayStatus === 'cancelled') {
      mappedStatus = TRANSACTION_STATUS.CANCELLED;
    }

    if (transaction.status !== mappedStatus) {
      await transactionRepository.updateStatus(transaction.id, mappedStatus, {
        ...transaction.metadata,
        payoutStatus: razorpayStatus,
        utr: razorpayPayout.utr,
        processedAt: razorpayPayout.processed_at 
          ? new Date(razorpayPayout.processed_at * 1000).toISOString()
          : null,
        statusSyncedAt: new Date().toISOString()
      });

      // If payout failed/reversed, credit the amount back
      if (mappedStatus === TRANSACTION_STATUS.FAILED) {
        await this.handleFailedPayout(transaction);
      }
    }

    return {
      payoutId: razorpayPayout.id,
      transactionId: transaction.id,
      status: mappedStatus,
      razorpayStatus: razorpayStatus,
      amount: toRupees(razorpayPayout.amount),
      utr: razorpayPayout.utr,
      mode: razorpayPayout.mode,
      processedAt: razorpayPayout.processed_at 
        ? new Date(razorpayPayout.processed_at * 1000).toISOString()
        : null,
      failureReason: razorpayPayout.failure_reason
    };
  }

  /**
   * Handle payout webhook from Razorpay
   */
  async handlePayoutWebhook(event, payload) {
    logger.info(`Processing payout webhook: ${event}`);

    const payoutEntity = payload.payout.entity;
    const payoutId = payoutEntity.id;

    // Find transaction
    const transaction = await transactionRepository.findByExternalRef(payoutId);
    if (!transaction) {
      logger.warn(`Transaction not found for payout: ${payoutId}`);
      return { success: false, message: 'Transaction not found' };
    }

    switch (event) {
      case RAZORPAY_EVENTS.PAYOUT_PROCESSED:
        return await this.handlePayoutProcessed(transaction, payoutEntity);
      
      case RAZORPAY_EVENTS.PAYOUT_REVERSED:
      case RAZORPAY_EVENTS.PAYOUT_FAILED:
        return await this.handlePayoutFailed(transaction, payoutEntity);
      
      default:
        logger.warn(`Unhandled payout webhook event: ${event}`);
        return { success: true, message: 'Event ignored' };
    }
  }

  /**
   * Handle payout processed event
   */
  async handlePayoutProcessed(transaction, payoutEntity) {
    if (transaction.status === TRANSACTION_STATUS.SUCCESS) {
      return { success: true, message: 'Already processed' };
    }

    await transactionRepository.updateStatus(
      transaction.id,
      TRANSACTION_STATUS.SUCCESS,
      {
        ...transaction.metadata,
        payoutStatus: 'processed',
        utr: payoutEntity.utr,
        processedAt: new Date(payoutEntity.processed_at * 1000).toISOString(),
        webhookProcessed: true
      }
    );

    logger.info(`Payout processed: ${payoutEntity.id}, UTR: ${payoutEntity.utr}`);

    // Emit event to expert
    const expertId = transaction.paymentAccount.userId;
    this.emitPayoutUpdate(expertId, {
      payoutId: payoutEntity.id,
      status: 'processed',
      utr: payoutEntity.utr,
      amount: toRupees(payoutEntity.amount)
    });

    return { success: true, message: 'Payout processed successfully' };
  }

  /**
   * Handle payout failed event
   */
  async handlePayoutFailed(transaction, payoutEntity) {
    if (transaction.status === TRANSACTION_STATUS.FAILED) {
      return { success: true, message: 'Already marked as failed' };
    }

    await this.handleFailedPayout(transaction, payoutEntity);

    logger.info(
      `Payout failed: ${payoutEntity.id}, reason: ${payoutEntity.failure_reason}`
    );

    return { success: true, message: 'Payout failure handled' };
  }

  /**
   * Handle failed payout - credit amount back to expert
   */
  async handleFailedPayout(transaction, payoutEntity = null) {
    await prisma.$transaction(async (tx) => {
      // Update transaction status
      await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          status: TRANSACTION_STATUS.FAILED,
          metadata: {
            ...transaction.metadata,
            payoutStatus: payoutEntity?.status || 'failed',
            failureReason: payoutEntity?.failure_reason,
            failedAt: new Date().toISOString()
          }
        }
      });

      // Credit amount back to expert
      await tx.paymentAccount.update({
        where: { id: transaction.paymentAccountId },
        data: {
          balance: {
            increment: transaction.amount
          }
        }
      });
    });

    // Emit event to expert
    const expertId = transaction.paymentAccount.userId;
    this.emitPayoutUpdate(expertId, {
      payoutId: transaction.externalRefId,
      status: 'failed',
      reason: payoutEntity?.failure_reason || 'Payout failed',
      amountCredited: transaction.amount
    });
  }

  /**
   * Get payout history for expert
   */
  async getPayoutHistory(expertId, filters = {}, pagination = {}) {
    let expertAccount = await accountRepository.findByUserIdAndRole(
      expertId,
      ACCOUNT_ROLES.EXPERT
    );
    if (!expertAccount) {
      expertAccount = await accountRepository.findByUserIdAndRole(
        expertId,
        ACCOUNT_ROLES.LISTENER
      );
    }
    
    if (!expertAccount) {
      throw new NotFoundError('Expert/Listener payment account not found');
    }

    const payoutFilters = {
      ...filters,
      type: TRANSACTION_TYPES.WITHDRAWAL
    };

    const result = await transactionRepository.findByAccountId(
      expertAccount.id,
      payoutFilters,
      pagination
    );

    const summary = await transactionRepository.getTransactionSummary(
      expertAccount.id,
      payoutFilters
    );

    return {
      payouts: result.transactions,
      total: result.total,
      summary: {
        ...summary,
        currentBalance: expertAccount.balance
      }
    };
  }

  /**
   * Add bank account for expert
   */
  async addBankAccount(expertId, accountDetails) {
    // Validate expert/listener exists
    let expertAccount = await accountRepository.findByUserIdAndRole(
      expertId,
      ACCOUNT_ROLES.EXPERT
    );
    if (!expertAccount) {
      expertAccount = await accountRepository.findByUserIdAndRole(
        expertId,
        ACCOUNT_ROLES.LISTENER
      );
    }
    
    if (!expertAccount) {
      throw new NotFoundError('Expert/Listener payment account not found');
    }

    // Validate IFSC
    if (!isValidIFSC(accountDetails.ifsc)) {
      throw new BadRequestError('Invalid IFSC code', 'INVALID_BANK_ACCOUNT');
    }

    // Store bank account details (in production, use a separate table)
    const bankAccountData = {
      expertId: expertId,
      accountHolderName: accountDetails.accountHolderName,
      accountNumber: accountDetails.accountNumber,
      ifsc: accountDetails.ifsc,
      accountType: accountDetails.accountType || 'savings',
      verified: false,
      addedAt: new Date().toISOString()
    };

    logger.info(`Bank account added for expert ${expertId}`);

    // In production, you'd save this to a BankAccount table
    // For now, return the data
    return {
      bankAccountId: `ba_${Date.now()}`,
      accountNumber: maskSensitiveData(accountDetails.accountNumber, 4),
      ifsc: accountDetails.ifsc,
      accountHolderName: accountDetails.accountHolderName,
      accountType: accountDetails.accountType || 'savings',
      verified: false
    };
  }

  /**
   * Get eligible amount for payout
   */
  async getEligibleAmount(expertId) {
    let expertAccount = await accountRepository.findByUserIdAndRole(
      expertId,
      ACCOUNT_ROLES.EXPERT
    );
    if (!expertAccount) {
      expertAccount = await accountRepository.findByUserIdAndRole(
        expertId,
        ACCOUNT_ROLES.LISTENER
      );
    }
    
    if (!expertAccount) {
      throw new NotFoundError('Expert/Listener payment account not found');
    }

    // Check for any processing payouts
    const processingPayouts = await prisma.transaction.findMany({
      where: {
        paymentAccountId: expertAccount.id,
        type: TRANSACTION_TYPES.WITHDRAWAL,
        status: TRANSACTION_STATUS.PROCESSING
      }
    });

    const holdAmount = processingPayouts.reduce((sum, tx) => sum + tx.amount, 0);

    const eligibleAmount = Math.max(0, expertAccount.balance - holdAmount);

    return {
      expertId: expertId,
      totalBalance: expertAccount.balance,
      holdAmount: holdAmount,
      minimumBalance: 0,
      eligibleAmount: eligibleAmount,
      currency: expertAccount.currency,
      minPayoutAmount: BUSINESS_CONFIG.MIN_PAYOUT_AMOUNT
    };
  }

  /**
   * Get estimated time based on payout mode
   */
  getEstimatedTime(mode) {
    switch (mode) {
      case 'IMPS':
        return 'Within 30 minutes';
      case 'NEFT':
        return '2-4 hours';
      case 'RTGS':
        return '2-4 hours';
      case 'UPI':
        return 'Within 30 minutes';
      default:
        return '1-2 business days';
    }
  }

  /**
   * Emit payout update event
   */
  emitPayoutUpdate(expertId, data) {
    try {
      const io = require('../index').io;
      io.to(`user_${expertId}`).emit('payout:updated', {
        expertId,
        ...data,
        timestamp: new Date().toISOString()
      });
      logger.debug(`Payout update event emitted for expert ${expertId}`);
    } catch (error) {
      logger.error('Error emitting payout update:', error);
    }
  }
}

module.exports = new PayoutService();