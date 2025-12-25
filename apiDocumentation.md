# Payment Microservice API Documentation

## Table of Contents
1. [Account Management APIs](#1-account-management-apis)
2. [Recharge & Top-up APIs](#2-recharge--top-up-apis)
3. [Session Billing APIs](#3-session-billing-apis)
4. [Transaction Management APIs](#4-transaction-management-apis)
5. [Expert Payout APIs](#5-expert-payout-apis)
6. [Admin & Reporting APIs](#6-admin--reporting-apis)
7. [Wallet APIs](#7-wallet-apis)
8. [Internal APIs](#8-internal-apis)
9. [Webhook Endpoints](#9-webhook-endpoints)
10. [WebSocket Events](#10-websocket-events)

---

## 1. Account Management APIs

### 1.1 Create Payment Account
**Endpoint:** `POST /api/accounts/create`

**Description:** Creates a payment account for a new user or expert when they register in the system.

**Request Body:**
```json
{
  "userId": 123,
  "role": "USER", // or "EXPERT" or "LISTENER"
  "currency": "INR"
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "userId": 123,
    "role": "USER",
    "balance": 0,
    "currency": "INR",
    "isActive": true,
    "createdAt": "2025-11-08T10:30:00Z"
  },
  "message": "Payment account created successfully"
}
```

**Error Responses:**
- `400` - Account already exists
- `422` - Invalid input data

---

### 1.2 Get Account Details
**Endpoint:** `GET /api/accounts/:userId`

**Description:** Retrieves complete payment account information for a user.

**Query Parameters:**
- `role` (optional): "USER", "EXPERT", or "LISTENER" - to specify which account to fetch

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "userId": 123,
    "role": "USER",
    "balance": 500.00,
    "currency": "INR",
    "isActive": true,
    "createdAt": "2025-11-08T10:30:00Z",
    "updatedAt": "2025-11-08T14:20:00Z"
  }
}
```

**Error Responses:**
- `404` - Account not found

---

### 1.3 Get Account Balance
**Endpoint:** `GET /api/accounts/:userId/balance`

**Description:** Retrieves only the current balance for a user (lightweight endpoint for frequent checks).

**Query Parameters:**
- `role` (optional): "USER", "EXPERT", or "LISTENER"

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "userId": 123,
    "role": "USER",
    "balance": 500.00,
    "currency": "INR"
  }
}
```

---

### 1.4 Update Account Status
**Endpoint:** `PATCH /api/accounts/:userId/status`

**Description:** Activate or deactivate a payment account (admin only).

**Request Body:**
```json
{
  "isActive": false,
  "reason": "Suspicious activity detected"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "userId": 123,
    "isActive": false,
    "updatedAt": "2025-11-08T15:00:00Z"
  },
  "message": "Account status updated successfully"
}
```

---

## 2. Recharge & Top-up APIs

### 2.1 Initiate Recharge
**Endpoint:** `POST /api/recharge/initiate`

**Description:** Creates a Razorpay order for user to recharge their wallet. Returns order details for frontend to complete payment.

**Request Body:**
```json
{
  "userId": 123,
  "amount": 500,
  "currency": "INR"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "orderId": "order_MkXt6Y9z3Qw8uZ",
    "amount": 500,
    "currency": "INR",
    "razorpayKey": "rzp_test_xxxxx",
    "transactionId": 101,
    "metadata": {
      "name": "User Name",
      "email": "user@example.com"
    }
  },
  "message": "Recharge order created successfully"
}
```

**Process Flow:**
1. Validate user account exists and is active
2. Create Transaction record with status PENDING
3. Create Razorpay order via API
4. Store order_id in transaction.externalRefId
5. Return order details to frontend

**Error Responses:**
- `400` - Invalid amount (minimum: 10 INR)
- `404` - User account not found
- `403` - Account is inactive

---

### 2.2 Verify Recharge
**Endpoint:** `POST /api/recharge/verify`

**Description:** Verifies Razorpay payment signature and updates user balance if payment is successful.

**Request Body:**
```json
{
  "orderId": "order_MkXt6Y9z3Qw8uZ",
  "paymentId": "pay_MkXt7F2xKlP9nV",
  "signature": "generated_signature_string",
  "userId": 123
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactionId": 101,
    "amount": 500,
    "newBalance": 500,
    "status": "SUCCESS",
    "paymentId": "pay_MkXt7F2xKlP9nV"
  },
  "message": "Payment verified and balance updated successfully"
}
```

**Process Flow:**
1. Verify signature using Razorpay secret key
2. Update transaction status to SUCCESS
3. Credit amount to user's PaymentAccount
4. Create CREDIT transaction record
5. Return updated balance

**Error Responses:**
- `400` - Invalid signature
- `404` - Order not found
- `409` - Payment already processed (idempotency check)

---

### 2.3 Razorpay Webhook Handler
**Endpoint:** `POST /api/recharge/webhook`

**Description:** Handles Razorpay webhook events for payment status updates (backup to verify endpoint).

**Request Headers:**
- `X-Razorpay-Signature`: Webhook signature for verification

**Request Body (from Razorpay):**
```json
{
  "event": "payment.captured",
  "payload": {
    "payment": {
      "entity": {
        "id": "pay_MkXt7F2xKlP9nV",
        "order_id": "order_MkXt6Y9z3Qw8uZ",
        "amount": 50000,
        "status": "captured"
      }
    }
  }
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Webhook processed successfully"
}
```

**Handled Events:**
- `payment.captured` - Payment successful
- `payment.failed` - Payment failed
- `refund.created` - Refund processed

---

### 2.4 Get Recharge History
**Endpoint:** `GET /api/recharge/history/:userId`

**Description:** Retrieves all recharge transactions for a user.

**Query Parameters:**
- `page` (default: 1)
- `limit` (default: 10)
- `status` (optional): Filter by transaction status
- `fromDate` (optional): ISO date string
- `toDate` (optional): ISO date string

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactions": [
      {
        "id": 101,
        "amount": 500,
        "status": "SUCCESS",
        "type": "RECHARGE",
        "gateway": "razorpay",
        "externalRefId": "order_MkXt6Y9z3Qw8uZ",
        "createdAt": "2025-11-08T10:30:00Z"
      }
    ],
    "pagination": {
      "total": 15,
      "page": 1,
      "limit": 10,
      "totalPages": 2
    }
  }
}
```

---

## 3. Session Billing APIs

### 3.1 Start Billing Session
**Endpoint:** `POST /api/billing/session/start`

**Description:** Initializes a billing session for chat/call. Pre-checks user balance and creates billing record.

**Request Body:**
```json
{
  "sessionId": "chat_123_456_789",
  "sessionType": "CHAT", // or "CALL"
  "userId": 123,
  "expertId": 456,
  "ratePerMinute": 10.00
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "billingRecordId": 1,
    "sessionId": "chat_123_456_789",
    "userBalance": 500.00,
    "estimatedMinutes": 50,
    "ratePerMinute": 10.00,
    "holdAmount": 0,
    "canProceed": true
  },
  "message": "Billing session started successfully"
}
```

**Process Flow:**
1. Check if user has sufficient balance (minimum 1 minute)
2. Create BillingRecord with initial state
3. Optionally hold amount for estimated duration
4. Return session billing details

**Error Responses:**
- `402` - Insufficient balance
- `404` - User or Expert account not found
- `409` - Session already exists

---

### 3.2 Deduct Per Minute
**Endpoint:** `POST /api/billing/session/deduct`

**Description:** Deducts amount for one billing interval (called by WebSocket ping mechanism).

**Request Body:**
```json
{
  "sessionId": "chat_123_456_789",
  "billingRecordId": 1,
  "minutes": 1
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactionId": 102,
    "amountDeducted": 10.00,
    "newBalance": 490.00,
    "totalBilledMinutes": 1,
    "canContinue": true
  },
  "message": "Amount deducted successfully"
}
```

**Process Flow:**
1. Calculate amount: minutes * ratePerMinute
2. Check if user has sufficient balance
3. Create DEBIT transaction
4. Deduct from user's PaymentAccount
5. Update BillingRecord (increment billedMinutes, totalAmount)
6. Return updated balance and continuation status

**Error Responses:**
- `402` - Insufficient balance (terminate session)
- `404` - Billing record not found
- `409` - Duplicate deduction attempt

**Special Handling:**
- If balance < ratePerMinute, return `canContinue: false` to trigger session end
- Emit WebSocket event to notify user of low balance

---

### 3.3 Credit Expert Account
**Endpoint:** `POST /api/billing/session/credit-expert`

**Description:** Credits expert's account with earnings after deducting platform commission.

**Request Body:**
```json
{
  "billingRecordId": 1,
  "sessionId": "chat_123_456_789",
  "commissionPercentage": 20
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactionId": 103,
    "grossAmount": 100.00,
    "commission": 20.00,
    "netAmount": 80.00,
    "expertNewBalance": 580.00
  },
  "message": "Expert credited successfully"
}
```

**Process Flow:**
1. Get BillingRecord total amount
2. Calculate commission: totalAmount * (commissionPercentage / 100)
3. Calculate net amount: totalAmount - commission
4. Create EARNING transaction for expert
5. Credit expert's PaymentAccount
6. Update BillingRecord with transactionId

**Error Responses:**
- `404` - Billing record or expert account not found
- `409` - Expert already credited for this session

---

### 3.4 End Billing Session
**Endpoint:** `POST /api/billing/session/end`

**Description:** Finalizes billing session, performs final calculations, and triggers expert credit.

**Request Body:**
```json
{
  "sessionId": "chat_123_456_789",
  "billingRecordId": 1,
  "actualDuration": 600, // seconds
  "commissionPercentage": 20
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "billingRecordId": 1,
    "totalMinutes": 10,
    "totalAmount": 100.00,
    "userFinalBalance": 400.00,
    "expertCredited": 80.00,
    "platformCommission": 20.00
  },
  "message": "Billing session ended successfully"
}
```

**Process Flow:**
1. Finalize BillingRecord
2. Release any held amounts
3. Trigger expert credit (call credit-expert endpoint)
4. Mark session as complete
5. Generate summary

---

### 3.5 Get Billing Session Details
**Endpoint:** `GET /api/billing/session/:sessionId`

**Description:** Retrieves billing details for a specific session.

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "sessionId": "chat_123_456_789",
    "sessionType": "CHAT",
    "userId": 123,
    "expertId": 456,
    "billedMinutes": 10,
    "ratePerMinute": 10.00,
    "totalAmount": 100.00,
    "transactionId": 102,
    "createdAt": "2025-11-08T10:30:00Z"
  }
}
```

---

## 4. Transaction Management APIs

### 4.1 Get User Transactions
**Endpoint:** `GET /api/transactions/:userId`

**Description:** Retrieves all transactions for a user with filtering and pagination.

**Query Parameters:**
- `page` (default: 1)
- `limit` (default: 20)
- `type` (optional): RECHARGE, DEDUCTION, REFUND, EARNING, WITHDRAWAL, ADJUSTMENT
- `status` (optional): PENDING, SUCCESS, FAILED, etc.
- `direction` (optional): DEBIT, CREDIT
- `fromDate` (optional)
- `toDate` (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactions": [
      {
        "id": 101,
        "type": "RECHARGE",
        "amount": 500.00,
        "direction": "CREDIT",
        "status": "SUCCESS",
        "description": "Wallet recharge",
        "gateway": "razorpay",
        "externalRefId": "order_MkXt6Y9z3Qw8uZ",
        "createdAt": "2025-11-08T10:30:00Z"
      },
      {
        "id": 102,
        "type": "DEDUCTION",
        "amount": 10.00,
        "direction": "DEBIT",
        "status": "SUCCESS",
        "description": "Chat session billing",
        "metadata": {
          "sessionId": "chat_123_456_789",
          "expertId": 456
        },
        "createdAt": "2025-11-08T11:00:00Z"
      }
    ],
    "pagination": {
      "total": 50,
      "page": 1,
      "limit": 20,
      "totalPages": 3
    },
    "summary": {
      "totalCredits": 500.00,
      "totalDebits": 100.00,
      "netAmount": 400.00
    }
  }
}
```

---

### 4.2 Get Transaction Details
**Endpoint:** `GET /api/transactions/:transactionId/details`

**Description:** Retrieves detailed information about a specific transaction.

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": 101,
    "paymentAccountId": 1,
    "type": "RECHARGE",
    "amount": 500.00,
    "direction": "CREDIT",
    "description": "Wallet recharge via Razorpay",
    "status": "SUCCESS",
    "externalRefId": "order_MkXt6Y9z3Qw8uZ",
    "gateway": "razorpay",
    "metadata": {
      "paymentId": "pay_MkXt7F2xKlP9nV",
      "method": "upi",
      "email": "user@example.com"
    },
    "createdAt": "2025-11-08T10:30:00Z",
    "updatedAt": "2025-11-08T10:31:00Z",
    "paymentAccount": {
      "userId": 123,
      "role": "USER"
    }
  }
}
```

---

### 4.3 Process Refund
**Endpoint:** `POST /api/transactions/refund`

**Description:** Initiates a refund for a transaction (manual or automatic).

**Request Body:**
```json
{
  "transactionId": 101,
  "reason": "Service not provided",
  "amount": 500.00, // Full or partial refund
  "refundToSource": true // Refund to original payment method
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "refundTransactionId": 104,
    "originalTransactionId": 101,
    "refundAmount": 500.00,
    "refundStatus": "PROCESSING",
    "razorpayRefundId": "rfnd_MkXt8G3yLmQ0oW",
    "estimatedTime": "5-7 business days"
  },
  "message": "Refund initiated successfully"
}
```

**Process Flow:**
1. Validate original transaction is refundable
2. Create REFUND transaction
3. If refundToSource: Initiate Razorpay refund API
4. Else: Credit user's wallet
5. Update original transaction status to REFUNDED

**Error Responses:**
- `400` - Transaction not eligible for refund
- `409` - Already refunded

---

### 4.4 Get Pending Transactions
**Endpoint:** `GET /api/transactions/pending`

**Description:** Retrieves all pending transactions for reconciliation (admin endpoint).

**Query Parameters:**
- `olderThan` (optional): Minutes (default: 30)
- `type` (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "pendingTransactions": [
      {
        "id": 105,
        "type": "RECHARGE",
        "amount": 1000.00,
        "status": "PENDING",
        "externalRefId": "order_MkXt9H4zNpR1qX",
        "createdAt": "2025-11-08T09:00:00Z",
        "ageMinutes": 90
      }
    ],
    "count": 1
  }
}
```

---

## 5. Expert Payout APIs

### 5.1 Initiate Payout
**Endpoint:** `POST /api/payout/initiate`

**Description:** Initiates a payout to expert's bank account via Razorpay Payouts.

**Request Body:**
```json
{
  "expertId": 456,
  "amount": 5000.00,
  "bankAccountId": "ba_MkXtAI5zOqS2rY",
  "purpose": "earnings_withdrawal"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "payoutId": "pout_MkXtBI6zPrT3sZ",
    "transactionId": 106,
    "amount": 5000.00,
    "status": "PROCESSING",
    "accountNumber": "****1234",
    "ifsc": "HDFC0001234",
    "estimatedTime": "1-2 business days",
    "fee": 10.00,
    "netAmount": 4990.00
  },
  "message": "Payout initiated successfully"
}
```

**Process Flow:**
1. Check expert has sufficient balance
2. Validate bank account details
3. Create WITHDRAWAL transaction
4. Debit expert's PaymentAccount
5. Create Razorpay payout via API
6. Store payout_id in transaction metadata
7. Mark transaction as PROCESSING

**Error Responses:**
- `402` - Insufficient balance
- `400` - Invalid bank account
- `422` - Minimum payout amount not met (e.g., 100 INR)

---

### 5.2 Get Payout Status
**Endpoint:** `GET /api/payout/status/:payoutId`

**Description:** Checks the current status of a payout from Razorpay.

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "payoutId": "pout_MkXtBI6zPrT3sZ",
    "transactionId": 106,
    "status": "PROCESSED",
    "amount": 5000.00,
    "utr": "123456789012",
    "processedAt": "2025-11-09T10:30:00Z"
  }
}
```

**Possible Statuses:**
- `PROCESSING` - Payout initiated
- `PROCESSED` - Successfully transferred
- `REVERSED` - Failed and reversed
- `PENDING` - Awaiting processing

---

### 5.3 Payout Webhook Handler
**Endpoint:** `POST /api/payout/webhook`

**Description:** Handles Razorpay payout webhook events for status updates.

**Request Headers:**
- `X-Razorpay-Signature`: Webhook signature

**Request Body (from Razorpay):**
```json
{
  "event": "payout.processed",
  "payload": {
    "payout": {
      "entity": {
        "id": "pout_MkXtBI6zPrT3sZ",
        "amount": 500000,
        "status": "processed",
        "utr": "123456789012"
      }
    }
  }
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Payout webhook processed"
}
```

**Handled Events:**
- `payout.processed` - Payout successful
- `payout.reversed` - Payout failed (credit back to expert)
- `payout.pending` - Payout pending

---

### 5.4 Get Payout History
**Endpoint:** `GET /api/payout/history/:expertId`

**Description:** Retrieves all payout transactions for an expert.

**Query Parameters:**
- `page` (default: 1)
- `limit` (default: 10)
- `status` (optional)
- `fromDate` (optional)
- `toDate` (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "payouts": [
      {
        "id": 106,
        "amount": 5000.00,
        "status": "SUCCESS",
        "type": "WITHDRAWAL",
        "externalRefId": "pout_MkXtBI6zPrT3sZ",
        "metadata": {
          "utr": "123456789012",
          "bankAccount": "****1234"
        },
        "createdAt": "2025-11-08T10:00:00Z",
        "processedAt": "2025-11-09T10:30:00Z"
      }
    ],
    "pagination": {
      "total": 5,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    },
    "summary": {
      "totalPayouts": 25000.00,
      "successfulPayouts": 5,
      "pendingAmount": 1000.00
    }
  }
}
```

---

### 5.5 Add/Update Bank Account
**Endpoint:** `POST /api/payout/bank-account`

**Description:** Adds or updates expert's bank account details for payouts.

**Request Body:**
```json
{
  "expertId": 456,
  "accountNumber": "1234567890",
  "ifsc": "HDFC0001234",
  "accountHolderName": "Expert Name",
  "accountType": "savings" // or "current"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "bankAccountId": "ba_MkXtAI5zOqS2rY",
    "accountNumber": "****7890",
    "ifsc": "HDFC0001234",
    "accountHolderName": "Expert Name",
    "verified": false
  },
  "message": "Bank account added successfully"
}
```

**Process Flow:**
1. Validate bank account details
2. Store in secure storage or Razorpay Fund Account
3. Optionally trigger penny drop verification
4. Return masked account details

---

### 5.6 Get Eligible Payout Amount
**Endpoint:** `GET /api/payout/eligible-amount/:expertId`

**Description:** Returns the amount available for withdrawal (excluding any holds or minimum balance requirements).

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "expertId": 456,
    "totalBalance": 10000.00,
    "holdAmount": 500.00,
    "minimumBalance": 0.00,
    "eligibleAmount": 9500.00,
    "currency": "INR"
  }
}
```

---

## 6. Admin & Reporting APIs

### 6.1 Get All Transactions (Admin)
**Endpoint:** `GET /api/admin/transactions`

**Description:** Retrieves all transactions across all users with advanced filtering.

**Query Parameters:**
- `page`, `limit`
- `userId` (optional)
- `type`, `status`, `direction` (optional)
- `fromDate`, `toDate`
- `minAmount`, `maxAmount` (optional)
- `gateway` (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactions": [...],
    "pagination": {...},
    "summary": {
      "totalTransactions": 1000,
      "totalVolume": 500000.00,
      "successRate": 98.5,
      "averageTransactionValue": 500.00
    }
  }
}
```

---

### 6.2 Get Platform Revenue
**Endpoint:** `GET /api/admin/revenue`

**Description:** Calculates platform revenue from commissions.

**Query Parameters:**
- `fromDate`
- `toDate`
- `groupBy` (optional): "day", "week", "month"

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "totalRevenue": 50000.00,
    "totalSessions": 500,
    "averageCommission": 100.00,
    "commissionPercentage": 20,
    "breakdown": [
      {
        "date": "2025-11-01",
        "revenue": 5000.00,
        "sessions": 50
      }
    ]
  }
}
```

---

### 6.3 Manual Balance Adjustment
**Endpoint:** `POST /api/admin/adjustment`

**Description:** Manually adjust user/expert balance (admin only, for corrections).

**Request Body:**
```json
{
  "userId": 123,
  "role": "USER",
  "amount": 100.00,
  "direction": "CREDIT", // or "DEBIT"
  "reason": "Compensation for technical issue",
  "adminId": 1
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactionId": 107,
    "userId": 123,
    "previousBalance": 500.00,
    "adjustmentAmount": 100.00,
    "newBalance": 600.00,
    "reason": "Compensation for technical issue"
  },
  "message": "Balance adjusted successfully"
}
```

**Process Flow:**
1. Validate admin permissions
2. Create ADJUSTMENT transaction
3. Update PaymentAccount balance
4. Log adjustment with admin details
5. Optionally notify user

---

### 6.4 Get Disputed Transactions
**Endpoint:** `GET /api/admin/disputes`

**Description:** Retrieves all transactions marked as disputed.

**Query Parameters:**
- `page`, `limit`
- `status` (optional): "DISPUTED", "RESOLVED"

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "disputes": [
      {
        "transactionId": 108,
        "userId": 123,
        "amount": 500.00,
        "status": "DISPUTED",
        "reason": "Service not received",
        "createdAt": "2025-11-08T10:00:00Z",
        "metadata": {
          "sessionId": "chat_123_456_789"
        }
      }
    ],
    "pagination": {...}
  }
}
```

---

### 6.5 Update Transaction Status
**Endpoint:** `PATCH /api/admin/transaction/:id/status`

**Description:** Manually update transaction status (for dispute resolution, etc.).

**Request Body:**
```json
{
  "status": "REFUNDED",
  "reason": "Dispute resolved in favor of user",
  "adminId": 1
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "transactionId": 108,
    "previousStatus": "DISPUTED",
    "newStatus": "REFUNDED",
    "updatedAt": "2025-11-08T15:00:00Z"
  },
  "message": "Transaction status updated successfully"
}
```

---

## 7. Wallet APIs

### 7.1 Get Wallet Balance
**Endpoint:** `GET /api/wallet/:userId/balance`

**Description:** Simplified endpoint to get user's wallet balance.

**Query Parameters:**
- `role` (optional): "USER", "EXPERT", or "LISTENER"

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "userId": 123,
    "balance": 500.00,
    "currency": "INR",
    "lastUpdated": "2025-11-08T14:30:00Z"
  }
}
```

---

### 7.2 Get Wallet Transactions
**Endpoint:** `GET /api/wallet/:userId/transactions`

**Description:** Get wallet transaction history (alias for transaction listing with wallet-specific filters).

**Query Parameters:**
- Same as transaction listing

**Response:** Same structure as transaction listing

---

### 7.3 Low Balance Notification
**Endpoint:** `POST /api/wallet/low-balance/notify`

**Description:** Triggered when user's balance falls below threshold during a session.

**Request Body:**
```json
{
  "userId": 123,
  "currentBalance": 5.00,
  "threshold": 50.00,
  "sessionId": "chat_123_456_789"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Low balance notification sent"
}
```

**Process Flow:**
1. Check if notification already sent recently
2. Create notification record
3. Emit WebSocket event to user
4. Optionally send push notification/email

---

## 8. Internal APIs (Microservice Communication)

### 8.1 Check Balance
**Endpoint:** `POST /internal/balance/check`

**Description:** Internal API for other microservices to check if user has sufficient balance.

**Request Headers:**
- `X-Internal-API-Key`: Service authentication key

**Request Body:**
```json
{
  "userId": 123,
  "requiredAmount": 100.00,
  "role": "USER"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "hasSufficientBalance": true,
    "currentBalance": 500.00,
    "requiredAmount": 100.00,
    "canProceed": true
  }
}
```

---

### 8.2 Hold Balance
**Endpoint:** `POST /internal/balance/hold`

**Description:** Temporarily hold an amount for a session (pre-authorization).

**Request Body:**
```json
{
  "userId": 123,
  "amount": 100.00,
  "sessionId": "chat_123_456_789",
  "expiresIn": 3600 // seconds
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "holdId": "hold_abc123",
    "userId": 123,
    "heldAmount": 100.00,
    "availableBalance": 400.00,
    "expiresAt": "2025-11-08T15:30:00Z"
  }
}
```

---

### 8.3 Release Hold
**Endpoint:** `POST /internal/balance/release`

**Description:** Release a previously held amount.

**Request Body:**
```json
{
  "holdId": "hold_abc123",
  "sessionId": "chat_123_456_789"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "holdId": "hold_abc123",
    "releasedAmount": 100.00,
    "newAvailableBalance": 500.00
  }
}
```

---

### 8.4 Verify Account
**Endpoint:** `GET /internal/account/verify/:userId`

**Description:** Verify if a payment account exists for a user.

**Query Parameters:**
- `role` (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "exists": true,
    "userId": 123,
    "role": "USER",
    "isActive": true
  }
}
```

---

## 9. Webhook Endpoints

### 9.1 Razorpay Payment Webhook
**Endpoint:** `POST /webhooks/razorpay/payment`

**Description:** Handles all Razorpay payment-related webhooks.

**Handled Events:**
- `payment.authorized`
- `payment.captured`
- `payment.failed`
- `refund.created`
- `refund.processed`

**Security:**
- Verify webhook signature using Razorpay secret
- Implement replay attack prevention
- Log all webhook events

---

### 9.2 Razorpay Payout Webhook
**Endpoint:** `POST /webhooks/razorpay/payout`

**Description:** Handles all Razorpay payout-related webhooks.

**Handled Events:**
- `payout.initiated`
- `payout.processed`
- `payout.reversed`
- `payout.failed`

---

## 10. WebSocket Events

### 10.1 Session Start
**Event:** `billing:session:start`

**Payload:**
```json
{
  "sessionId": "chat_123_456_789",
  "billingRecordId": 1,
  "ratePerMinute": 10.00,
  "userBalance": 500.00
}
```

**Description:** Emitted when a billing session starts.

---

### 10.2 Session Tick (Per Minute)
**Event:** `billing:session:tick`

**Payload:**
```json
{
  "sessionId": "chat_123_456_789",
  "minute": 1,
  "amountDeducted": 10.00,
  "newBalance": 490.00,
  "timestamp": "2025-11-08T10:31:00Z"
}
```

**Description:** Emitted every minute to deduct charges.

---

### 10.3 Insufficient Balance Alert
**Event:** `billing:session:insufficient`

**Payload:**
```json
{
  "sessionId": "chat_123_456_789",
  "currentBalance": 5.00,
  "requiredAmount": 10.00,
  "action": "terminate_session",
  "gracePeriod": 60 // seconds
}
```

**Description:** Emitted when user doesn't have enough balance to continue.

---

### 10.4 Session End
**Event:** `billing:session:end`

**Payload:**
```json
{
  "sessionId": "chat_123_456_789",
  "totalMinutes": 10,
  "totalAmount": 100.00,
  "finalBalance": 400.00,
  "reason": "user_ended" // or "insufficient_balance"
}
```

**Description:** Emitted when session ends.

---

### 10.5 Balance Updated
**Event:** `balance:updated`

**Payload:**
```json
{
  "userId": 123,
  "previousBalance": 500.00,
  "newBalance": 1000.00,
  "change": 500.00,
  "reason": "recharge"
}
```

**Description:** Emitted whenever user's balance changes.

---

## Additional Implementation Notes

### Security Considerations
1. **Authentication:** All endpoints require JWT authentication
2. **Authorization:** Role-based access control (USER, EXPERT, LISTENER, ADMIN)
3. **Rate Limiting:** Apply aggressive rate limiting on payment endpoints
4. **Idempotency:** Use `externalRefId` or request IDs for idempotent operations
5. **Webhook Security:** Always verify signatures from Razorpay
6. **API Keys:** Rotate internal API keys regularly
7. **PCI Compliance:** Never store card details, use Razorpay tokenization

### Error Handling
All endpoints follow consistent error response format:
```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "User does not have sufficient balance",
    "details": {
      "currentBalance": 5.00,
      "requiredAmount": 10.00
    }
  }
}
```

### Common Error Codes
- `INSUFFICIENT_BALANCE` (402)
- `ACCOUNT_NOT_FOUND` (404)
- `ACCOUNT_INACTIVE` (403)
- `INVALID_TRANSACTION` (400)
- `DUPLICATE_TRANSACTION` (409)
- `PAYMENT_GATEWAY_ERROR` (502)
- `INVALID_SIGNATURE` (401)

### Database Transactions
Critical operations must use database transactions:
- Balance updates (debit + credit should be atomic)
- Session billing (deduction + billing record update)
- Expert payout (debit expert + create withdrawal transaction)

### Reconciliation Jobs
Implement scheduled jobs for:
1. **Pending Transaction Reconciliation** (Every 30 minutes)
   - Check pending transactions older than 1 hour
   - Query Razorpay for status
   - Update accordingly

2. **Daily Balance Reconciliation** (Daily at 2 AM)
   - Sum all transactions per account
   - Compare with current balance
   - Flag discrepancies

3. **Payout Status Sync** (Every 2 hours)
   - Check processing payouts
   - Update status from Razorpay

### Monitoring & Alerts
- Alert on failed payment rate > 5%
- Alert on pending transactions > 1 hour old
- Monitor payout failure rate
- Track commission revenue
- Monitor WebSocket connection health

### Testing Recommendations
1. **Unit Tests:** All calculation logic
2. **Integration Tests:** Razorpay API integration
3. **E2E Tests:** Complete user flows
4. **Load Tests:** WebSocket billing mechanism under high load
5. **Security Tests:** Webhook signature verification

---

## Appendix

### Razorpay Integration Details

**Payment Flow:**
```
1. User clicks "Recharge"
2. Frontend calls /api/recharge/initiate
3. Backend creates Razorpay order
4. Frontend opens Razorpay checkout
5. User completes payment
6. Frontend receives payment details
7. Frontend calls /api/recharge/verify
8. Backend verifies signature & updates balance
9. Webhook confirms (backup)
```

**Payout Flow:**
```
1. Expert requests withdrawal
2. Frontend calls /api/payout/initiate
3. Backend creates contact & fund account (if new)
4. Backend creates payout via Razorpay
5. Razorpay processes (async)
6. Webhook updates status
7. Expert receives money in 1-2 days
```

### Environment Variables
```env
# Database
DATABASE_URL=

# Razorpay
RAZORPAY_KEY_ID=rzp_test_xx
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# Internal
INTERNAL_API_KEY=xxxxx
JWT_SECRET=xxxxx

# Config
COMMISSION_PERCENTAGE=10
MIN_PAYOUT_AMOUNT=100
MIN_RECHARGE_AMOUNT=50
```

---

**Document Version:** 1.0  
**Last Updated:** November 8, 2025  
**Maintained By:** Siddharth Mishra