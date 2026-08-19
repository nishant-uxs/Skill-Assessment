/** Public Polygon Amoy deployment. Not a secret. Not overridable via Vite env. */
export const PROPERTY_REGISTRY_ADDRESS = '0x1D03952E67Af75D4E0a57aaf3f3808f5544DAbe7' as const;

export const AMOY_EXPLORER_ORIGIN = 'https://amoy.polygonscan.com';

export function explorerAddressUrl(address: string): string {
  return `${AMOY_EXPLORER_ORIGIN}/address/${address}`;
}

export function explorerTxUrl(txHash: string): string {
  return `${AMOY_EXPLORER_ORIGIN}/tx/${txHash}`;
}
