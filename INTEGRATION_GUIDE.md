# Payment Service Integration Guide

This guide explains when and how to call different Payment Service APIs from your frontend application, organized by user journey and use cases.

---

## Table of Contents
1. [User Registration Flow](#1-user-registration-flow)
2. [Expert/Listener Registration Flow](#2-expertlistener-registration-flow)
3. [User Wallet Management](#3-user-wallet-management)
4. [Session Billing Flow (Chat/Call)](#4-session-billing-flow-chatcall)
5. [Expert/Listener Earnings & Payouts](#5-expertlistener-earnings--payouts)
6. [Transaction History & Reporting](#6-transaction-history--reporting)
7. [Admin Operations](#7-admin-operations)
8. [Error Handling & Edge Cases](#8-error-handling--edge-cases)

---

## 1. User Registration Flow

### When to Call
When a new user signs up on your platform

### API Flow
```
Frontend → POST /api/accounts/create
```

### Implementation

**Step 1: After user completes registration**
```javascript
// After successful user registration in your auth service
const createPaymentAccount = async (userId) => {
  const response = await fetch('http://payment-service/api/accounts/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      userId: userId,
      role: 'USER',
      currency: 'INR'
    })
  });
  
  return response.json();
};
```

**When**: Immediately after user registration is complete
**Why**: Creates a wallet for the user with zero balance

---

## 2. Expert/Listener Registration Flow

### When to Call
When someone registers as an Expert or Listener on your platform

### API Flow
```
Frontend → POST /api/accounts/create
```

### Implementation

**Step 1: After expert/listener approval**
```javascript
// After admin approves expert/listener registration
const createExpertAccount = async (userId, role) => {
  const response = await fetch('http://payment-service/api/accounts/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      userId: userId,
      role: role, // 'EXPERT' or 'LISTENER'
      currency: 'INR'
    })
  });
  
  return response.json();
};
```

**When**: After expert/listener profile is approved
**Why**: Creates an earnings account for experts/listeners

---

## 3. User Wallet Management

### 3.1 Check Wallet Balance

**When to Call**: 
- On dashboard/wallet page load
- Before starting a session
- After any transaction

```javascript
// Display wallet balance on user dashboard
const fetchWalletBalance = async (userId) => {
  const response = await fetch(
    `http://payment-service/api/wallet/${userId}/balance?role=USER`,
    {
      headers: {
        'Authorization': `Bearer ${userToken}`
      }
    }
  );
  
  const data = await response.json();
  // data.data.balance contains current balance
  return data;
};

// Call this:
// - When user opens wallet/dashboard page
// - After recharge completion
// - After session ends
```

### 3.2 Recharge Wallet

**When to Call**: When user wants to add money to wallet

**Flow**:
```
1. User clicks "Recharge" → Create Razorpay order
2. User completes payment → Razorpay webhook updates balance
3. Frontend checks balance → Display updated amount
```

**Implementation**:

```javascript
// Step 1: Create recharge order
const initiateRecharge = async (userId, amount) => {
  const response = await fetch('http://payment-service/api/recharge/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      userId: userId,
      amount: amount,
      currency: 'INR'
    })
  });
  
  const data = await response.json();
  return {
    orderId: data.data.orderId,
    amount: data.data.amount,
    razorpayKey: data.data.razorpayKey
  };
};

// Step 2: Open Razorpay payment modal
const openRazorpayPayment = async (orderDetails, userId, userEmail, userPhone) => {
  const options = {
    key: orderDetails.razorpayKey,
    amount: orderDetails.amount * 100, // paise
    currency: 'INR',
    name: 'Your App Name',
    description: 'Wallet Recharge',
    order_id: orderDetails.orderId,
    handler: function (response) {
      // Payment successful - verify on backend
      verifyPayment(response);
    },
    prefill: {
      email: userEmail,
      contact: userPhone
    },
    theme: {
      color: '#3399cc'
    }
  };
  
  const rzp = new Razorpay(options);
  rzp.open();
};

// Step 3: Verify payment (optional - webhook handles this)
const verifyPayment = async (razorpayResponse) => {
  const response = await fetch('http://payment-service/api/recharge/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      razorpayOrderId: razorpayResponse.razorpay_order_id,
      razorpayPaymentId: razorpayResponse.razorpay_payment_id,
      razorpaySignature: razorpayResponse.razorpay_signature
    })
  });
  
  // Show success message and refresh balance
  if (response.ok) {
    await fetchWalletBalance(userId);
    showSuccessMessage('Wallet recharged successfully!');
  }
};
```

**When to Use**:
- When user balance is low
- When user manually wants to add money
- Before starting a session if balance insufficient

---

## 4. Session Billing Flow (Chat/Call)

This is the **most important flow** for your platform.

### 4.1 Before Session Starts

**When**: User wants to connect with Expert/Listener

```javascript
// Step 1: Check if user has sufficient balance
const checkBalance = async (userId, ratePerMinute) => {
  const response = await fetch('http://payment-service/api/internal/check-balance', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Api-Key': process.env.INTERNAL_API_KEY // Server-side only
    },
    body: JSON.stringify({
      userId: userId,
      requiredAmount: ratePerMinute, // At least 1 minute
      role: 'USER'
    })
  });
  
  const data = await response.json();
  
  if (!data.data.hasSufficientBalance) {
    // Show recharge prompt
    showRechargePrompt(data.data.currentBalance, ratePerMinute);
    return false;
  }
  
  return true;
};
```

### 4.2 When Session Starts

**When**: User and Expert/Listener connect successfully

```javascript
// Step 2: Start billing session
const startBillingSession = async (sessionId, userId, expertId, sessionType, ratePerMinute) => {
  const response = await fetch('http://payment-service/api/billing/session/start', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      sessionId: sessionId,
      userId: userId,
      expertId: expertId,
      sessionType: sessionType, // 'CHAT' or 'CALL'
      ratePerMinute: ratePerMinute
    })
  });
  
  const data = await response.json();
  // data.data.estimatedMinutes shows how long user can afford
  return data;
};

// Listen to WebSocket for real-time updates
socket.on('billing:session:tick', (data) => {
  // Update session timer UI
  // data.billedMinutes, data.totalAmount, data.remainingBalance
  updateSessionUI(data);
});

socket.on('billing:session:insufficient', (data) => {
  // User running out of balance - show warning
  showLowBalanceWarning(data.remainingBalance);
});

socket.on('billing:session:force-end', (data) => {
  // Balance depleted - end session
  endSessionDueToBalance();
});
```

### 4.3 During Session (Per-Minute Billing)

**When**: Every minute during an active session

```javascript
// Backend automatically calls this every minute
// No need to call from frontend
// WebSocket events keep frontend updated
```

### 4.4 When Session Ends

**When**: User or Expert/Listener ends the session

```javascript
// Step 3: End billing session
const endBillingSession = async (sessionId) => {
  const response = await fetch('http://payment-service/api/billing/session/end', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      sessionId: sessionId,
      endedBy: userId // or expertId
    })
  });
  
  const data = await response.json();
  // data.data.totalAmount, data.data.billedMinutes
  showSessionSummary(data.data);
  
  return data;
};

// Step 4: Credit expert/listener (backend/cron job usually handles this)
const creditExpertEarnings = async (billingRecordId) => {
  const response = await fetch('http://payment-service/api/billing/session/credit-expert', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Api-Key': process.env.INTERNAL_API_KEY
    },
    body: JSON.stringify({
      billingRecordId: billingRecordId
    })
  });
  
  return response.json();
};
```

**Complete Session Flow Timeline**:
```
1. User clicks "Connect" → Check balance API
2. If sufficient → Start billing session API
3. Session active → Per-minute deduction (auto) + WebSocket updates
4. Session ends → End billing session API
5. Backend → Credit expert/listener API
6. Frontend → Refresh balances
```

---

## 5. Expert/Listener Earnings & Payouts

### 5.1 Check Earnings Balance

**When**: Expert/Listener views their earnings dashboard

```javascript
const fetchExpertBalance = async (expertId) => {
  const response = await fetch(
    `http://payment-service/api/wallet/${expertId}/balance?role=EXPERT`,
    {
      headers: {
        'Authorization': `Bearer ${expertToken}`
      }
    }
  );
  
  return response.json();
};

// For listeners, use role=LISTENER
```

### 5.2 Check Eligible Payout Amount

**When**: Expert/Listener wants to withdraw money

```javascript
const checkEligibleAmount = async (expertId) => {
  const response = await fetch(
    `http://payment-service/api/payout/eligible-amount/${expertId}`,
    {
      headers: {
        'Authorization': `Bearer ${expertToken}`
      }
    }
  );
  
  const data = await response.json();
  // data.data.eligibleAmount - amount available for withdrawal
  // data.data.holdAmount - amount in processing
  return data;
};
```

### 5.3 Add Bank Account

**When**: First time expert/listener wants to withdraw

```javascript
const addBankAccount = async (expertId, bankDetails) => {
  const response = await fetch('http://payment-service/api/payout/bank-account', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${expertToken}`
    },
    body: JSON.stringify({
      expertId: expertId,
      accountHolderName: bankDetails.name,
      accountNumber: bankDetails.accountNumber,
      ifsc: bankDetails.ifsc,
      accountType: bankDetails.accountType // 'savings' or 'current'
    })
  });
  
  return response.json();
};
```

### 5.4 Initiate Payout

**When**: Expert/Listener clicks "Withdraw"

```javascript
const requestPayout = async (expertId, amount, bankAccount) => {
  const response = await fetch('http://payment-service/api/payout/initiate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${expertToken}`
    },
    body: JSON.stringify({
      expertId: expertId,
      amount: amount,
      bankAccountDetails: {
        accountNumber: bankAccount.accountNumber,
        ifsc: bankAccount.ifsc,
        accountHolderName: bankAccount.name
      }
    })
  });
  
  const data = await response.json();
  // data.data.status will be 'PROCESSING'
  showPayoutInitiatedMessage(data.data);
  
  return data;
};

// Listen for payout status updates via WebSocket
socket.on('payout:updated', (data) => {
  if (data.status === 'SUCCESS') {
    showPayoutSuccessMessage(data.amount);
  } else if (data.status === 'FAILED') {
    showPayoutFailedMessage(data.reason);
  }
});
```

### 5.5 View Payout History

**When**: Expert/Listener checks withdrawal history

```javascript
const fetchPayoutHistory = async (expertId, page = 1) => {
  const response = await fetch(
    `http://payment-service/api/payout/history/${expertId}?page=${page}&limit=10`,
    {
      headers: {
        'Authorization': `Bearer ${expertToken}`
      }
    }
  );
  
  return response.json();
};
```

---

## 6. Transaction History & Reporting

### 6.1 User Transaction History

**When**: User views their transaction history page

```javascript
const fetchUserTransactions = async (userId, filters = {}) => {
  const queryParams = new URLSearchParams({
    page: filters.page || 1,
    limit: filters.limit || 20,
    ...(filters.type && { type: filters.type }), // RECHARGE, DEDUCTION, REFUND
    ...(filters.status && { status: filters.status }), // SUCCESS, PENDING, FAILED
    ...(filters.fromDate && { fromDate: filters.fromDate }),
    ...(filters.toDate && { toDate: filters.toDate })
  });
  
  const response = await fetch(
    `http://payment-service/api/wallet/${userId}/transactions?${queryParams}`,
    {
      headers: {
        'Authorization': `Bearer ${userToken}`
      }
    }
  );
  
  return response.json();
};
```

### 6.2 Transaction Statistics

**When**: Displaying spending analytics to user

```javascript
const fetchTransactionStats = async (userId, dateRange) => {
  const queryParams = new URLSearchParams({
    role: 'USER',
    fromDate: dateRange.from,
    toDate: dateRange.to
  });
  
  const response = await fetch(
    `http://payment-service/api/transactions/${userId}/stats?${queryParams}`,
    {
      headers: {
        'Authorization': `Bearer ${userToken}`
      }
    }
  );
  
  const data = await response.json();
  // data.data contains: totalSpent, totalRecharged, sessionCount, avgSessionCost
  return data;
};
```

---

## 7. Admin Operations

### 7.1 Platform Statistics

**When**: Admin dashboard loads

```javascript
const fetchPlatformStats = async () => {
  const response = await fetch('http://payment-service/api/admin/stats', {
    headers: {
      'Authorization': `Bearer ${adminToken}`
    }
  });
  
  const data = await response.json();
  // Total users, experts, listeners, revenue, transactions
  return data;
};
```

### 7.2 Manual Balance Adjustment

**When**: Admin needs to correct a user's balance

```javascript
const adjustUserBalance = async (userId, amount, direction, reason) => {
  const response = await fetch('http://payment-service/api/admin/adjust-balance', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`
    },
    body: JSON.stringify({
      userId: userId,
      amount: amount,
      direction: direction, // 'CREDIT' or 'DEBIT'
      reason: reason,
      adminId: adminUserId
    })
  });
  
  return response.json();
};
```

### 7.3 Process Refund

**When**: User disputes a charge or session issue occurs

```javascript
const processRefund = async (transactionId, amount, reason) => {
  const response = await fetch('http://payment-service/api/admin/refund', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`
    },
    body: JSON.stringify({
      transactionId: transactionId,
      amount: amount,
      reason: reason,
      refundToSource: true // Refund to original payment method
    })
  });
  
  return response.json();
};
```

---

## 8. Error Handling & Edge Cases

### Common Error Scenarios

#### Insufficient Balance
```javascript
try {
  await startBillingSession(sessionId, userId, expertId, 'CHAT', 50);
} catch (error) {
  if (error.response?.status === 402) {
    // Payment required - show recharge prompt
    const errorData = await error.response.json();
    showInsufficientBalanceModal({
      currentBalance: errorData.error.details.currentBalance,
      requiredAmount: errorData.error.details.requiredAmount
    });
  }
}
```

#### Account Not Found
```javascript
try {
  await fetchWalletBalance(userId);
} catch (error) {
  if (error.response?.status === 404) {
    // Create account first
    await createPaymentAccount(userId);
  }
}
```

#### Session Already Active
```javascript
try {
  await startBillingSession(sessionId, userId, expertId, 'CHAT', 50);
} catch (error) {
  if (error.response?.status === 409) {
    // Conflict - session already running
    showErrorMessage('Session already in progress');
  }
}
```

---

## WebSocket Integration

### Connect to WebSocket
```javascript
import io from 'socket.io-client';

const socket = io('http://payment-service-url', {
  auth: {
    token: userToken
  }
});

// Join user-specific room
socket.emit('join', { userId: currentUserId });
```

### Listen to Events
```javascript
// Balance updates
socket.on('balance:updated', (data) => {
  updateBalanceDisplay(data.newBalance);
});

// Low balance warning
socket.on('low:balance:warning', (data) => {
  showLowBalanceNotification(data.currentBalance, data.threshold);
});

// Session billing updates
socket.on('billing:session:tick', (data) => {
  updateSessionTimer(data.billedMinutes, data.totalAmount);
});

socket.on('billing:session:insufficient', (data) => {
  showSessionWarning('Balance running low!');
});

socket.on('billing:session:force-end', (data) => {
  endSession();
  showMessage('Session ended due to insufficient balance');
});

// Payout updates
socket.on('payout:updated', (data) => {
  updatePayoutStatus(data.payoutId, data.status);
});
```

---

## Complete User Journey Examples

### Example 1: New User First Session

```
1. User signs up
   → POST /api/accounts/create (role: USER)

2. User sees "Connect with Expert" page
   → GET /api/wallet/{userId}/balance
   → Balance: ₹0

3. User clicks "Recharge"
   → POST /api/recharge/create (amount: 500)
   → Razorpay modal opens
   → User pays
   → Webhook updates balance

4. User clicks "Connect with Expert"
   → POST /api/internal/check-balance (check if ≥ ratePerMinute)
   → If yes, proceed
   → POST /api/billing/session/start

5. Session runs for 10 minutes
   → Automatic per-minute billing via WebSocket
   → User sees live balance updates

6. User ends session
   → POST /api/billing/session/end
   → Final bill: ₹500 (10 min × ₹50/min)
   → Remaining balance: ₹0

7. Expert receives earnings
   → POST /api/billing/session/credit-expert (backend)
   → Expert gets ₹400 (80% of ₹500, 20% platform fee)
```

### Example 2: Expert Withdrawal

```
1. Expert completes 10 sessions
   → Balance accumulates via credit-expert API

2. Expert opens "Earnings" page
   → GET /api/wallet/{expertId}/balance?role=EXPERT
   → Balance: ₹4,000

3. Expert clicks "Withdraw"
   → GET /api/payout/eligible-amount/{expertId}
   → Eligible: ₹4,000

4. Expert adds bank account (first time)
   → POST /api/payout/bank-account

5. Expert requests payout
   → POST /api/payout/initiate (amount: 2000)
   → Status: PROCESSING

6. After 2-3 hours
   → WebSocket: payout:updated (status: SUCCESS)
   → Money reaches bank account
```

---

## API Call Frequency Guidelines

### High Frequency (Real-time)
- WebSocket events (continuous during sessions)
- Session billing updates (every minute during active session)

### Medium Frequency (Per User Action)
- Balance checks (on page load, after transactions)
- Transaction history (when user opens history page)
- Payout status (when expert checks status)

### Low Frequency (Background/Cron)
- Credit expert earnings (after each session)
- Platform statistics (admin dashboard refresh)
- Reconciliation reports (daily/weekly)

### One-Time (User Lifecycle)
- Create payment account (once per user/expert registration)
- Add bank account (once per expert, or when updating)

---

## Security Best Practices

1. **Use HTTPS** for all API calls
2. **Include JWT tokens** in Authorization header
3. **Validate on backend** - never trust frontend balance checks
4. **Use Internal API Key** for server-to-server calls
5. **Verify Razorpay signatures** on webhook endpoints
6. **Implement rate limiting** on frontend to prevent abuse
7. **Log all financial transactions** for audit trail

---

## Testing Checklist

- [ ] User can recharge wallet successfully
- [ ] Session starts only with sufficient balance
- [ ] Per-minute billing deducts correctly
- [ ] Session ends when balance depleted
- [ ] Expert receives earnings after session
- [ ] Expert can withdraw to bank account
- [ ] Refunds work correctly
- [ ] WebSocket updates in real-time
- [ ] Transaction history shows all operations
- [ ] Admin can adjust balances

---

## Support & Troubleshooting

### Common Issues

**"Payment account not found"**
- Create account using POST /api/accounts/create

**"Insufficient balance"**
- Check balance API first, prompt user to recharge

**"Session already active"**
- End previous session before starting new one

**"Payout failed"**
- Verify bank account details are correct
- Check minimum payout amount (₹100)

For more details, refer to [API Documentation](./apiDocumentation.md)
