import {
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  Network,
  type Eip1193Provider,
  type TransactionReceipt,
} from 'ethers';
import { AMOY_ADD_CHAIN_PARAMS, AMOY_CHAIN_ID, AMOY_CHAIN_ID_HEX, AMOY_RPC_URL } from './amoy';
import { PROPERTY_REGISTRY_ADDRESS } from './deployment';
import { propertyRegistryAbi } from './propertyRegistryAbi';

export type InjectedEthereum = Eip1193Provider & {
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

export type OnChainProperty = {
  propertyAddress: string;
  owner: string;
  price: bigint;
};

function getInjected(): InjectedEthereum | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.ethereum as InjectedEthereum | undefined;
}

export function hasInjectedWallet(): boolean {
  return Boolean(getInjected());
}

const AMOY_NETWORK = new Network('polygon-amoy', AMOY_CHAIN_ID);
let readProvider: JsonRpcProvider | undefined;

export function getReadProvider(): JsonRpcProvider {
  if (!readProvider) {
    readProvider = new JsonRpcProvider(AMOY_RPC_URL, AMOY_NETWORK, { staticNetwork: AMOY_NETWORK });
  }
  return readProvider;
}

export function getReadContract(): Contract {
  return new Contract(PROPERTY_REGISTRY_ADDRESS, propertyRegistryAbi, getReadProvider());
}

export function getBrowserProvider(): BrowserProvider {
  const injected = getInjected();
  if (!injected) {
    throw new Error('No injected wallet found. Install MetaMask or another browser wallet.');
  }
  return new BrowserProvider(injected);
}

export async function getAmoyNetworkId(provider: BrowserProvider): Promise<bigint> {
  const network = await provider.getNetwork();
  return network.chainId;
}

export async function requireAmoy(provider: BrowserProvider): Promise<void> {
  const chainId = await getAmoyNetworkId(provider);
  if (chainId !== AMOY_CHAIN_ID) {
    throw new Error('Please switch to Polygon Amoy (chain ID 80002) before registering.');
  }
}

function walletRpcCode(err: unknown): number | undefined {
  const e = err as { code?: number | string; error?: { code?: number | string } };
  const raw = e?.code ?? e?.error?.code;
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string' && raw !== '' && Number.isFinite(Number(raw))) return Number(raw);
  return undefined;
}

export async function switchToAmoy(): Promise<void> {
  const injected = getInjected();
  if (!injected) throw new Error('No injected wallet found.');

  const switchChain = () =>
    injected.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: AMOY_CHAIN_ID_HEX }],
    });

  try {
    await switchChain();
  } catch (err: unknown) {
    if (walletRpcCode(err) !== 4902) throw err;
    await injected.request({
      method: 'wallet_addEthereumChain',
      params: [AMOY_ADD_CHAIN_PARAMS],
    });
    await switchChain();
  }
}

export async function connectWallet(): Promise<{ account: string; chainId: bigint }> {
  const provider = getBrowserProvider();
  await provider.send('eth_requestAccounts', []);
  const signer = await provider.getSigner();
  const account = await signer.getAddress();
  const chainId = await getAmoyNetworkId(provider);
  return { account, chainId };
}

export async function readAccounts(): Promise<string[]> {
  const injected = getInjected();
  if (!injected) return [];
  const accounts = (await injected.request({ method: 'eth_accounts' })) as string[];
  return Array.isArray(accounts) ? accounts : [];
}

export async function readWalletChainId(): Promise<bigint | null> {
  const injected = getInjected();
  if (!injected) return null;
  const hex = (await injected.request({ method: 'eth_chainId' })) as string;
  return BigInt(hex);
}

export async function getPropertyOnChain(onChainId: bigint): Promise<OnChainProperty> {
  const contract = getReadContract();
  const result = await contract.getProperty(onChainId);
  const propertyAddress = result.propertyAddress ?? result[0];
  const owner = result.owner ?? result[1];
  const price = result.price ?? result[2];
  return {
    propertyAddress: String(propertyAddress),
    owner: String(owner),
    price: BigInt(price),
  };
}

export async function getPropertyOnChainTimed(onChainId: bigint, ms = 20_000): Promise<OnChainProperty> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('ONCHAIN_READ_TIMEOUT') as Error & { code: string };
      err.code = 'ONCHAIN_READ_TIMEOUT';
      reject(err);
    }, ms);
  });
  timeout.catch(() => {});
  try {
    return await Promise.race([getPropertyOnChain(onChainId), timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function parsePropertyIdFromReceipt(contract: Contract, receipt: TransactionReceipt): bigint | null {
  const target = PROPERTY_REGISTRY_ADDRESS.toLowerCase();
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== target) continue;
    try {
      const parsed = contract.interface.parseLog({
        topics: [...log.topics],
        data: log.data,
      });
      if (parsed?.name === 'PropertyRegistered') {
        return parsed.args.propertyId as bigint;
      }
    } catch {
      continue;
    }
  }
  return null;
}

export function validateListingForRegister(location: string, price: number): { location: string; price: bigint } {
  const trimmed = location.trim();
  if (!trimmed) {
    throw new Error('This listing has no physical address to register.');
  }
  if (!Number.isFinite(price) || price < 0 || !Number.isSafeInteger(price)) {
    throw new Error('This listing price cannot be registered on-chain as a safe integer.');
  }
  return { location: trimmed, price: BigInt(price) };
}

/** Amoy Bor rejects tips below 2.5 gwei; MetaMask estimates often send 1.5 gwei. */
const AMOY_MIN_TIP_WEI = 2_500_000_000n;
const AMOY_SEND_TIP_WEI = 30_000_000_000n;
const AMOY_SEND_MAX_FEE_WEI = 120_000_000_000n;

export async function registerListingOnChain(
  location: string,
  price: number,
): Promise<{ txHash: string; propertyId: bigint | null; receipt: TransactionReceipt }> {
  const input = validateListingForRegister(location, price);
  const provider = getBrowserProvider();
  await requireAmoy(provider);
  const accounts = (await provider.send('eth_accounts', [])) as string[];
  const selected = accounts[0];
  if (!selected) {
    throw new Error('Connect a wallet before registering.');
  }
  const signer = await provider.getSigner(selected);
  const contract = new Contract(PROPERTY_REGISTRY_ADDRESS, propertyRegistryAbi, signer);
  const data = contract.interface.encodeFunctionData('registerProperty', [input.location, input.price]);

  let gasLimit = 450_000n;
  try {
    const estimated = await provider.estimateGas({
      from: selected,
      to: PROPERTY_REGISTRY_ADDRESS,
      data,
    });
    gasLimit = estimated + estimated / 5n;
  } catch {
    /* keep fallback */
  }

  const fee = await provider.getFeeData();
  const tip =
    fee.maxPriorityFeePerGas && fee.maxPriorityFeePerGas > AMOY_SEND_TIP_WEI
      ? fee.maxPriorityFeePerGas
      : AMOY_SEND_TIP_WEI;
  const minMaxFee = tip > AMOY_MIN_TIP_WEI * 4n ? tip + AMOY_MIN_TIP_WEI * 8n : AMOY_SEND_MAX_FEE_WEI;
  const maxFeePerGas = fee.maxFeePerGas && fee.maxFeePerGas > minMaxFee ? fee.maxFeePerGas : minMaxFee;

  const tx = await signer.sendTransaction({
    to: PROPERTY_REGISTRY_ADDRESS,
    data,
    gasLimit,
    type: 2,
    maxPriorityFeePerGas: tip,
    maxFeePerGas,
  });
  const receipt = await tx.wait();
  if (!receipt) {
    throw new Error('The transaction was submitted but no receipt was returned.');
  }
  const writeContract = new Contract(PROPERTY_REGISTRY_ADDRESS, propertyRegistryAbi, provider);
  const propertyId = parsePropertyIdFromReceipt(writeContract, receipt);
  return { txHash: receipt.hash, propertyId, receipt };
}

export function attachWalletListeners(
  onAccounts: (accounts: string[]) => void,
  onChain: (chainHex: string) => void,
): () => void {
  const injected = getInjected();
  if (!injected?.on || !injected.removeListener) return () => {};

  const accountsHandler = (...args: unknown[]) => {
    const accounts = (args[0] as string[]) || [];
    onAccounts(accounts);
  };
  const chainHandler = (...args: unknown[]) => {
    onChain(String(args[0] ?? ''));
  };

  injected.on('accountsChanged', accountsHandler);
  injected.on('chainChanged', chainHandler);

  return () => {
    injected.removeListener?.('accountsChanged', accountsHandler);
    injected.removeListener?.('chainChanged', chainHandler);
  };
}

export function truncateAddress(value: string): string {
  if (!value || value.length < 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}
