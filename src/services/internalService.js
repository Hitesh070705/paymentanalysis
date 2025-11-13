const accountRepository = require('../repositories/accountRepository');
const {
  NotFoundError,
  BadRequestError,
  ForbiddenError
} = require('../utils/errors');
const { ACCOUNT_ROLES } = require('../config/constants');
const prisma = require('../config/database');
const logger = require('../utils/logger');

// In-memory store for balance holds (in production, use Redis)
const balanceHolds = new Map();

class InternalService {
  /**
   * Check if user has sufficient balance
   */
  async checkBalance(userId, requiredAmount, role = ACCOUNT_ROLES.USER) {
    const account = await accountRepository.findByUserIdAndRole(userId, role);
    
    if (!account) {
      return {
        hasSufficientBalance: false,
        currentBalance: 0,
        requiredAmount: requiredAmount,
        canProceed: false,
        accountExists: false
      };
    }

    if (!account.isActive) {
      return {
        hasSufficientBalance: false,
        currentBalance: account.balance,
        requiredAmount: requiredAmount,
        canProceed: false,
        accountExists: true,
        accountActive: false
      };
    }

    const hasSufficientBalance = account.balance >= requiredAmount;

    logger.info(
      `Balance check for user ${userId} (${role}): ` +
      `balance=${account.balance}, required=${requiredAmount}, sufficient=${hasSufficientBalance}`
    );

    return {
      hasSufficientBalance,
      currentBalance: account.balance,
      requiredAmount: requiredAmount,
      canProceed: hasSufficientBalance,
      accountExists: true,
      accountActive: true
    };
  }

  /**
   * Hold balance for a session
   */
  async holdBalance(userId, amount, sessionId, expiresIn = 3600) {
    const account = await accountRepository.findByUserIdAndRole(userId, ACCOUNT_ROLES.USER);
    
    if (!account) {
      throw new NotFoundError('User payment account not found');
    }

    if (!account.isActive) {
      throw new ForbiddenError('Account is inactive');
    }

    // Check if there's enough balance
    const currentHolds = this.getUserHolds(userId);
    const totalHeld = currentHolds.reduce((sum, hold) => sum + hold.amount, 0);
    const availableBalance = account.balance - totalHeld;

    if (availableBalance < amount) {
      throw new BadRequestError('Insufficient available balance for hold', 'INSUFFICIENT_BALANCE', {
        currentBalance: account.balance,
        totalHeld: totalHeld,
        availableBalance: availableBalance,
        requestedAmount: amount
      });
    }

    // Create hold
    const holdId = `hold_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const expiresAt = new Date(Date.now() + expiresIn * 1000);

    const hold = {
      holdId,
      userId,
      amount,
      sessionId,
      expiresAt,
      createdAt: new Date()
    };

    balanceHolds.set(holdId, hold);

    // Set timeout to auto-release
    setTimeout(() => {
      if (balanceHolds.has(holdId)) {
        logger.warn(`Auto-releasing expired hold: ${holdId}`);
        balanceHolds.delete(holdId);
      }
    }, expiresIn * 1000);

    logger.info(
      `Balance held: ${amount} for user ${userId}, session: ${sessionId}, ` +
      `holdId: ${holdId}, expires in ${expiresIn}s`
    );

    return {
      holdId,
      userId,
      heldAmount: amount,
      availableBalance: availableBalance - amount,
      expiresAt: expiresAt.toISOString()
    };
  }

  /**
   * Release a balance hold
   */
  async releaseHold(holdId, sessionId = null) {
    const hold = balanceHolds.get(holdId);

    if (!hold) {
      throw new NotFoundError('Balance hold not found or already released');
    }

    // Verify session ID if provided
    if (sessionId && hold.sessionId !== sessionId) {
      throw new BadRequestError('Session ID mismatch');
    }

    // Get user's available balance
    const account = await accountRepository.findByUserIdAndRole(
      hold.userId,
      ACCOUNT_ROLES.USER
    );

    balanceHolds.delete(holdId);

    const currentHolds = this.getUserHolds(hold.userId);
    const totalHeld = currentHolds.reduce((sum, h) => sum + h.amount, 0);

    logger.info(`Balance hold released: ${holdId}, amount: ${hold.amount}`);

    return {
      holdId,
      releasedAmount: hold.amount,
      newAvailableBalance: account ? account.balance - totalHeld : 0
    };
  }

  /**
   * Verify if account exists and is active
   */
  async verifyAccount(userId, role = ACCOUNT_ROLES.USER) {
    const account = await accountRepository.findByUserIdAndRole(userId, role);

    logger.info(`Account verification for user ${userId} (${role}): exists=${!!account}`);

    return {
      exists: !!account,
      userId: userId,
      role: role,
      isActive: account?.isActive || false,
      balance: account?.balance || 0,
      currency: account?.currency || 'INR'
    };
  }

  /**
   * Get all holds for a user
   */
  getUserHolds(userId) {
    const holds = [];
    const now = Date.now();

    for (const [holdId, hold] of balanceHolds.entries()) {
      // Remove expired holds
      if (hold.expiresAt.getTime() < now) {
        balanceHolds.delete(holdId);
        continue;
      }

      if (hold.userId === userId) {
        holds.push(hold);
      }
    }

    return holds;
  }

  /**
   * Get hold details
   */
  async getHoldDetails(holdId) {
    const hold = balanceHolds.get(holdId);

    if (!hold) {
      throw new NotFoundError('Balance hold not found');
    }

    return {
      holdId: hold.holdId,
      userId: hold.userId,
      amount: hold.amount,
      sessionId: hold.sessionId,
      expiresAt: hold.expiresAt.toISOString(),
      createdAt: hold.createdAt.toISOString()
    };
  }

  /**
   * Clean up expired holds (should be called periodically)
   */
  cleanupExpiredHolds() {
    const now = Date.now();
    let cleaned = 0;

    for (const [holdId, hold] of balanceHolds.entries()) {
      if (hold.expiresAt.getTime() < now) {
        balanceHolds.delete(holdId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.info(`Cleaned up ${cleaned} expired balance holds`);
    }

    return cleaned;
  }
}

module.exports = new InternalService();