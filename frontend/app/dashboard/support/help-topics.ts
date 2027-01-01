export const helpTopics = [
  {
    "question": "Where can I track a deposit?",
    "answer": "Open Wallet → Deposit → Deposit History. A submitted claim is reviewed manually. Funding credit follows an accepted claim.",
    "id": "faq-1",
    "category": "Wallet",
    "lesson": "how-to-deposit"
  },
  {
    "question": "Where can I track a withdrawal?",
    "answer": "Open Wallet Activity. A pending withdrawal is awaiting review; Approved means the NEXI internal balance debit is finalized, not proof that an external payment was sent. Rejected requests do not produce a final debit.",
    "id": "faq-2",
    "category": "Wallet",
    "lesson": "how-to-withdraw"
  },
  {
    "question": "Why is a balance locked?",
    "answer": "Locked or committed amounts are allocated to an existing request, order, position or subscription. They are not available to spend.",
    "id": "faq-3",
    "category": "Wallet",
    "lesson": "wallet-scopes"
  },
  {
    "question": "Transfer or Convert?",
    "answer": "Transfer moves the same asset between supported accounts or to another NEXI user. Convert exchanges one asset for another using a quote.",
    "id": "faq-4",
    "category": "Wallet",
    "lesson": "convert-assets"
  },
  {
    "question": "Can an open Spot order be cancelled?",
    "answer": "A Stop Limit waits until a fresh Spot price reaches its stop threshold, then becomes a limit order. It may remain unfilled if the limit price is no longer available. Cancel an eligible open remainder; earlier fills remain recorded. Check order status and Activity.",
    "id": "faq-5",
    "category": "Trading",
    "lesson": "spot-order-types"
  },
  {
    "question": "What if my Options timer ends?",
    "answer": "Wait for the recorded outcome in Active or History. An ended countdown is not proof of final settlement.",
    "id": "faq-6",
    "category": "Trading",
    "lesson": "options-positions"
  },
  {
    "question": "Can I redeem Mining early?",
    "answer": "No. Redemption is maturity-only under the accepted terms; check the subscription and posted rewards.",
    "id": "faq-7",
    "category": "Finance",
    "lesson": "mining-subscriptions"
  },
  {
    "question": "Does loan approval mean money is already available?",
    "answer": "No. Application decision and disbursement are separate. Check the owned loan and Finance records.",
    "id": "faq-8",
    "category": "Finance",
    "lesson": "loan-applications"
  },
  {
    "question": "How do I identify my account to support?",
    "answer": "Use your six-digit Profile ID in Settings and the relevant operation reference. Never send a password, private key, recovery phrase or login code.",
    "id": "faq-9",
    "category": "Account",
    "lesson": "account-security"
  },
  {
    "question": "What if an action seems to have timed out?",
    "answer": "Check the original receipt, relevant history or Activity. Use the offered recovery action when available rather than submitting a second financial request.",
    "id": "faq-10",
    "category": "Account",
    "lesson": "get-help"
  }
] as const;
