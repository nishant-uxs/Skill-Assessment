import { Interface } from 'ethers';
import { propertyRegistryAbi } from './propertyRegistryAbi';

const registryInterface = new Interface(propertyRegistryAbi);

export const ONCHAIN_READ_TIMEOUT = 'ONCHAIN_READ_TIMEOUT';

export function isUserRejection(err: unknown): boolean {
  const e = err as { code?: string | number; message?: string; shortMessage?: string };
  if (e?.code === 4001 || e?.code === 'ACTION_REJECTED') return true;
  const text = `${e?.shortMessage ?? ''} ${e?.message ?? ''}`.toLowerCase();
  return text.includes('user rejected') || text.includes('user denied') || text.includes('rejected the request');
}

export function isOnChainReadTimeout(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  return e?.code === ONCHAIN_READ_TIMEOUT || e?.message === ONCHAIN_READ_TIMEOUT;
}

function extractRevertHex(data: unknown): string | null {
  if (typeof data === 'string' && data.startsWith('0x')) return data;
  if (Array.isArray(data) && typeof data[0] === 'string' && data[0].startsWith('0x')) return data[0];
  if (data && typeof data === 'object') {
    const rec = data as { data?: unknown; error?: { data?: unknown } };
    if (typeof rec.data === 'string' && rec.data.startsWith('0x')) return rec.data;
    if (typeof rec.error?.data === 'string' && rec.error.data.startsWith('0x')) return rec.error.data;
  }
  return null;
}

export function getRevertName(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as {
    revert?: { name?: string };
    data?: unknown;
    error?: { data?: unknown };
    info?: { error?: { data?: unknown } };
  };
  if (typeof e.revert?.name === 'string' && e.revert.name) return e.revert.name;

  const hex =
    extractRevertHex(e.data) || extractRevertHex(e.error?.data) || extractRevertHex(e.info?.error?.data);
  if (!hex) return null;
  try {
    return registryInterface.parseError(hex)?.name ?? null;
  } catch {
    return null;
  }
}

export function isInvalidPropertyId(err: unknown): boolean {
  return getRevertName(err) === 'InvalidPropertyId';
}

function messageForRevertName(name: string): string | null {
  if (name === 'EmptyPropertyAddress') return 'On-chain registration requires a non-empty property address.';
  if (name === 'InvalidPropertyId') return 'That on-chain property ID does not exist.';
  if (name === 'NotPropertyOwner') return 'Only the current on-chain owner can transfer this property.';
  if (name === 'ZeroAddress') return 'The zero address is not allowed.';
  if (name === 'NewOwnerIsCurrentOwner') return 'New owner is already the current owner.';
  return `Contract reverted: ${name}`;
}

function isOpaqueWalletMessage(text: string): boolean {
  const t = text.toLowerCase();
  return (
    t.includes('could not coalesce') ||
    t.includes('see extra data') ||
    t === 'error' ||
    t === 'unknown error'
  );
}

function nestedWalletMessages(err: unknown, depth = 0): string[] {
  if (!err || typeof err !== 'object' || depth > 6) return [];
  const e = err as {
    shortMessage?: string;
    message?: string;
    reason?: string;
    error?: unknown;
    info?: { error?: unknown };
    data?: { message?: string };
  };
  const msgs = [e.shortMessage, e.reason, e.message, e.data?.message].filter(
    (m): m is string => typeof m === 'string' && m.trim().length > 0,
  );
  return [...msgs, ...nestedWalletMessages(e.error, depth + 1), ...nestedWalletMessages(e.info?.error, depth + 1)];
}

export function formatWalletError(err: unknown): string {
  if (isUserRejection(err)) return 'Transaction cancelled in the wallet.';
  if (isOnChainReadTimeout(err)) return 'Timed out reading the on-chain record. The local mapping was kept.';

  const revertName = getRevertName(err);
  if (revertName) {
    return messageForRevertName(revertName) ?? `Contract reverted: ${revertName}`;
  }

  const messages = nestedWalletMessages(err);
  const joined = messages.join(' ').toLowerCase();
  if (
    joined.includes('too many errors') ||
    joined.includes('retrying in') ||
    joined.includes('rate limit') ||
    joined.includes('429')
  ) {
    return 'Polygon Amoy RPC is rate-limited. Wait a minute, then click Register again. If it persists, switch MetaMask’s Amoy RPC and retry.';
  }
  if (joined.includes('insufficient funds') || joined.includes('insufficient balance')) {
    return 'Not enough POL on Amoy to pay gas. Fund this wallet from the Polygon Amoy faucet, then retry.';
  }
  if (joined.includes('gas tip cap') || joined.includes('gas price below minimum')) {
    return 'Amoy rejected the gas tip as too low. Hard-refresh the page and register again.';
  }

  const useful = messages.find((m) => !isOpaqueWalletMessage(m));
  if (useful) return useful;
  return 'The transaction failed. Please try again.';
}

/** Axios-style: live HTTP responses are not "unreachable". */
export function isPropertyApiUnreachable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { response?: unknown; request?: unknown; code?: string };
  if (e.response != null) return false;
  if (e.code === 'ERR_NETWORK' || e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' || e.code === 'ERR_CANCELED') {
    return true;
  }
  return e.request != null;
}
