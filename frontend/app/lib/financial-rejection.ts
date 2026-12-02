// Only present known customer-safe rejection reasons; never raw internal errors.
export function financialRejectionMessage(
  kind: 'transfer' | 'spot',
  error: unknown,
): string {
  const response = (error as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;
  const message = response?.data?.message;
  if (response?.status === 401) return 'Your session has expired. Sign in again before retrying.';
  if (response?.status === 403) return 'This action is not permitted for your account.';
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
