const rechargeService = require('./rechargeService');
const payoutService = require('./payoutService');
const { verifyWebhookSignature } = require('../utils/helpers');
const { BadRequestError } = require('../utils/errors');
const { RAZORPAY_EVENTS } = require('../config/constants');
const logger = require('../utils/logger');

class WebhookService {
  /**
   * Verify Razorpay webhook signature
   */
  verifySignature(payload, signature) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    
    if (!secret) {
      logger.error('RAZORPAY_WEBHOOK_SECRET not configured');
      throw new Error('Webhook secret not configured');
    }

    const isValid = verifyWebhookSignature(payload, signature, secret);
    
    if (!isValid) {
      logger.warn('Invalid webhook signature received');
      throw new BadRequestError('Invalid webhook signature', 'INVALID_SIGNATURE');
    }

    return true;
  }

  /**
   * Handle payment-related webhooks
   */
  async handlePaymentWebhook(event, payload, signature) {
    // Verify signature
    this.verifySignature(payload, signature);

    logger.info(`Processing payment webhook: ${event}`);

    // Delegate to recharge service
    switch (event) {
      case RAZORPAY_EVENTS.PAYMENT_AUTHORIZED:
      case RAZORPAY_EVENTS.PAYMENT_CAPTURED:
      case RAZORPAY_EVENTS.PAYMENT_FAILED:
        return await rechargeService.handleWebhook(event, payload);
      
      case RAZORPAY_EVENTS.REFUND_CREATED:
      case RAZORPAY_EVENTS.REFUND_PROCESSED:
        return await this.handleRefundWebhook(event, payload);
      
      default:
        logger.warn(`Unhandled payment webhook event: ${event}`);
        return { success: true, message: 'Event ignored' };
    }
  }

  /**
   * Handle payout-related webhooks
   */
  async handlePayoutWebhook(event, payload, signature) {
    // Verify signature
    this.verifySignature(payload, signature);

    logger.info(`Processing payout webhook: ${event}`);

    // Delegate to payout service
    switch (event) {
      case RAZORPAY_EVENTS.PAYOUT_INITIATED:
      case RAZORPAY_EVENTS.PAYOUT_PROCESSED:
      case RAZORPAY_EVENTS.PAYOUT_REVERSED:
      case RAZORPAY_EVENTS.PAYOUT_FAILED:
        return await payoutService.handlePayoutWebhook(event, payload);
      
      default:
        logger.warn(`Unhandled payout webhook event: ${event}`);
        return { success: true, message: 'Event ignored' };
    }
  }

  /**
   * Handle refund webhooks
   */
  async handleRefundWebhook(event, payload) {
    const refundEntity = payload.refund?.entity;
    
    if (!refundEntity) {
      logger.warn('Invalid refund webhook payload');
      return { success: false, message: 'Invalid payload' };
    }

    logger.info(
      `Refund webhook: ${event}, refund ID: ${refundEntity.id}, ` +
      `status: ${refundEntity.status}`
    );

    // Refund webhooks are informational
    // The refund processing is already handled synchronously in transactionService
    return { success: true, message: 'Refund webhook received' };
  }

  /**
   * Get webhook event statistics
   */
  async getWebhookStats() {
    // In production, you'd track webhook events in database
    // For now, return basic info
    return {
      totalWebhooksReceived: 0,
      successfulWebhooks: 0,
      failedWebhooks: 0,
      lastWebhookAt: null
    };
  }

  /**
   * Validate webhook payload structure
   */
  validatePayload(payload) {
    if (!payload.event) {
      throw new BadRequestError('Missing event in webhook payload');
    }

    if (!payload.payload) {
      throw new BadRequestError('Missing payload in webhook data');
    }

    return true;
  }

  /**
   * Log webhook for debugging
   */
  logWebhook(event, payload, result) {
    logger.info('Webhook processed', {
      event,
      payloadKeys: Object.keys(payload),
      result: result.success ? 'success' : 'failed',
      message: result.message
    });
  }
}

module.exports = new WebhookService();