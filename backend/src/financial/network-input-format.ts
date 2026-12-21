// Format checks for configured networks. They do not establish ownership or payment.
import { isAddress } from 'viem';
const base58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function validNetworkAddress(network: string, value: string): boolean {
  const address = value.trim();
  switch (network.trim().toUpperCase()) {
    case 'BITCOIN':
    case 'BTC':
      return (/^bc1[ac-hj-np-z02-9]{11,71}$/.test(address.toLowerCase()) &&
        (address === address.toLowerCase() || address === address.toUpperCase())) ||
        /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(address);
    case 'ETHEREUM':
    case 'ERC20':
    case 'BASE':
    case 'BEP20':
      return isAddress(address);
    case 'TRON':
    case 'TRC20':
      return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address);
    case 'SOLANA':
      return address.length >= 32 && address.length <= 44 && base58.test(address);
    default:
      return false;
  }
}

export function validTransactionReference(network: string, value: string): boolean {
  const hash = value.trim();
  if (!hash) return true;
  switch (network.trim().toUpperCase()) {
    case 'ETHEREUM':
    case 'ERC20':
    case 'BASE':
    case 'BEP20':
      return /^0x[0-9a-fA-F]{64}$/.test(hash);
    case 'BITCOIN':
    case 'BTC':
    case 'TRON':
    case 'TRC20':
      return /^[0-9a-fA-F]{64}$/.test(hash);
    case 'SOLANA':
      return hash.length >= 87 && hash.length <= 88 && base58.test(hash);
    default:
      return false;
  }
}
