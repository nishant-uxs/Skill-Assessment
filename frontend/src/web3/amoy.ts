/** Polygon Amoy. Public RPC — no API key. */
export const AMOY_CHAIN_ID = 80002n;
export const AMOY_CHAIN_ID_HEX = '0x13882';
export const AMOY_RPC_URL = 'https://polygon-amoy-bor-rpc.publicnode.com';

export const AMOY_ADD_CHAIN_PARAMS = {
  chainId: AMOY_CHAIN_ID_HEX,
  chainName: 'Polygon Amoy',
  nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
  rpcUrls: [AMOY_RPC_URL],
  blockExplorerUrls: ['https://amoy.polygonscan.com'],
} as const;
