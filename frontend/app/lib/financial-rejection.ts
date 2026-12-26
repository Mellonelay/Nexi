// Only present known customer-safe rejection reasons; never raw internal errors.
export function financialRejectionMessage(
  kind: 'transfer' | 'spot' | 'withdrawal' | 'margin',
  error: unknown,
): string {
  const response = (error as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;
  const message = response?.data?.message;
  if (kind === 'withdrawal') {
    switch (message) {
      case 'Sensitive action confirmation failed': return 'Security confirmation failed. Check your security password.';
      case 'MFA token is required':
      case 'Invalid MFA token': return 'Enter a valid authenticator or recovery code.';
      case 'MFA confirmation is unavailable': return 'Authenticator confirmation is unavailable. Review Settings → Security.';
      case 'Invalid destination address for the selected network': return 'Enter a valid destination address for the selected network.';
      case 'Insufficient available funds': return 'Insufficient available balance for the withdrawal amount and fee.';
      case 'withdraw capability is unavailable': return 'This withdrawal asset or network is currently unavailable. Reopen Withdraw to refresh availability.';
      case 'Withdrawal amount is outside configured limits': return 'The amount is outside the current withdrawal limits. Reopen Withdraw to refresh the limits.';
    }
    if (response?.status === 401) return 'Your session could not be verified. Sign in again before retrying.';
    if (response?.status === 403) return 'This withdrawal is not permitted for your account.';
    return 'Withdrawal request was rejected. Review the entered details before retrying.';
  }
  if (response?.status === 401) return 'Your session has expired. Sign in again before retrying.';
  if (response?.status === 403) return 'This action is not permitted for your account.';
  if (kind === 'margin') {
    if (message === 'Insufficient available funds' || message === 'Insufficient available balance') return 'Insufficient available Margin balance for collateral and applicable fees.';
    if (message === 'Margin leverage is not supported') return 'The selected leverage is no longer available. Refresh the terms.';
    if (message === 'Pair is unavailable or under maintenance') return 'This Margin pair is currently unavailable.';
    return 'The margin opening was rejected. Review the account and order inputs.';
  }
  if (message === 'Insufficient available funds') {
    return kind === 'transfer'
      ? 'Insufficient available balance in the source account.'
      : 'Insufficient available balance for this order, including any applicable fee.';
  }
  if (kind === 'transfer') {
    switch (message) {
      case 'Transfer recipient not found':
      case 'Transfer user not found':
        return 'Recipient not found. Check the recipient details.';
      case 'Wallet transfer accounts must differ':
      case 'Internal transfer accounts must differ':
        return 'Choose a different destination account.';
      case 'Asset is not supported by both Wallet accounts':
      case 'Wallet account scope is unsupported':
        return 'This asset or account combination is not supported.';
    }
  } else {
    switch (message) {
      case 'Pair is unavailable or under maintenance':
        return 'This trading pair is currently unavailable. Choose another pair or try later.';
      case 'Limit and stop orders require a price':
        return 'Enter a valid order price.';
      case 'Stop orders require a stop price':
        return 'Enter a valid stop price.';
    }
  }
  if (message === 'Financial value must be a finite decimal with at most 18 fractional digits' ||
      message === 'Financial value must be positive') {
    return kind === 'transfer' ? 'Enter a positive transfer amount with valid precision.' : 'Enter a positive order quantity and valid prices.';
  }
  if (Array.isArray(message) &&
      message.some((item) => typeof item === 'string' && /^amount must (?:match|be)/i.test(item))) {
    return kind === 'transfer' ? 'Enter a valid transfer amount.' : 'Enter a valid order quantity.';
  }
  return kind === 'transfer'
    ? 'Transfer request was rejected. Review the transfer details.'
    : 'The order was rejected. Review order details before retrying.';
}
