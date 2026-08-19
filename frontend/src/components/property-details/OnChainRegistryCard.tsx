import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AMOY_CHAIN_ID } from '../../web3/amoy';
import { explorerAddressUrl, explorerTxUrl, PROPERTY_REGISTRY_ADDRESS } from '../../web3/deployment';
import { formatWalletError, isInvalidPropertyId, isOnChainReadTimeout, isUserRejection } from '../../web3/errors';
import { clearListingMapping, getListingMapping, setListingMapping } from '../../web3/listingMap';
import {
  attachWalletListeners,
  connectWallet,
  getPropertyOnChainTimed,
  hasInjectedWallet,
  readAccounts,
  readWalletChainId,
  registerListingOnChain,
  switchToAmoy,
  truncateAddress,
  type OnChainProperty,
} from '../../web3/registry';

type Props = {
  listingId: string;
  location: string;
  price: number;
};

function listingMismatch(record: OnChainProperty, location: string, price: number): boolean {
  const priceMatches = Number.isSafeInteger(price) && price >= 0 && record.price === BigInt(price);
  return record.propertyAddress.trim() !== location.trim() || !priceMatches;
}

export default function OnChainRegistryCard({ listingId, location, price }: Props) {
  const [hasWallet, setHasWallet] = useState(() => hasInjectedWallet());
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<bigint | null>(null);
  const [pending, setPending] = useState(false);
  const [loadingOnChain, setLoadingOnChain] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [onChainId, setOnChainId] = useState<string | null>(null);
  const [record, setRecord] = useState<OnChainProperty | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [mapPersistFailed, setMapPersistFailed] = useState(false);
  const [eventMissing, setEventMissing] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const aliveRef = useRef(true);
  const knownReg = useRef<{ onChainId: string; txHash: string } | null>(null);

  const rememberReg = (next: { onChainId: string; txHash: string } | null) => {
    knownReg.current = next;
    if (next) {
      setOnChainId(next.onChainId);
      setTxHash(next.txHash);
    } else {
      setOnChainId(null);
      setTxHash(null);
    }
  };

  const refreshOnChain = useCallback(async () => {
    setLoadingOnChain(true);
    setMismatch(false);
    setReadError(null);
    try {
      const mapped = getListingMapping(listingId) ?? knownReg.current;
      if (!mapped) {
        if (!aliveRef.current) return;
        rememberReg(null);
        setRecord(null);
        setEventMissing(false);
        setMapPersistFailed(false);
        return;
      }

      let id: bigint;
      try {
        id = BigInt(mapped.onChainId);
      } catch {
        clearListingMapping(listingId);
        if (!aliveRef.current) return;
        rememberReg(null);
        setRecord(null);
        return;
      }

      if (!aliveRef.current) return;
      rememberReg({ onChainId: mapped.onChainId, txHash: mapped.txHash });

      try {
        const onChain = await getPropertyOnChainTimed(id);
        if (!aliveRef.current) return;
        setRecord(onChain);
        setMismatch(listingMismatch(onChain, location, price));
        setReadError(null);
      } catch (err) {
        if (!aliveRef.current) return;
        if (isInvalidPropertyId(err)) {
          clearListingMapping(listingId);
          rememberReg(null);
          setRecord(null);
          setMapPersistFailed(false);
          return;
        }
        const msg = isOnChainReadTimeout(err)
          ? 'Timed out reading the on-chain record. Registration mapping was kept.'
          : 'Could not read on-chain details right now. Registration mapping was kept.';
        setReadError(msg);
      }
    } finally {
      if (aliveRef.current) setLoadingOnChain(false);
    }
  }, [listingId, location, price]);

  const refreshWallet = useCallback(async () => {
    const injected = hasInjectedWallet();
    if (!aliveRef.current) return;
    setHasWallet(injected);
    if (!injected) {
      setAccount(null);
      setChainId(null);
      return;
    }
    try {
      const accounts = await readAccounts();
      if (!aliveRef.current) return;
      setAccount(accounts[0] ?? null);
      setChainId(await readWalletChainId());
    } catch {
      if (!aliveRef.current) return;
      setAccount(null);
      setChainId(null);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    void refreshWallet();
    return attachWalletListeners(
      () => {
        void refreshWallet();
      },
      () => {
        void refreshWallet();
      },
    );
  }, [refreshWallet]);

  useEffect(() => {
    void refreshOnChain();
  }, [refreshOnChain]);

  const onAmoy = chainId === AMOY_CHAIN_ID;
  const isRegistered = Boolean(onChainId && txHash);
  const isOwner = Boolean(account && record && account.toLowerCase() === record.owner.toLowerCase());
  const canRegister = hasWallet && Boolean(account) && onAmoy && !isRegistered && !pending && !loadingOnChain;

  const handleConnect = async () => {
    setError(null);
    try {
      const next = await connectWallet();
      setAccount(next.account);
      setChainId(next.chainId);
    } catch (err) {
      const msg = formatWalletError(err);
      setError(msg);
      toast.error('Wallet', { description: msg });
    }
  };

  const handleSwitch = async () => {
    setError(null);
    try {
      await switchToAmoy();
      setChainId(await readWalletChainId());
    } catch (err) {
      if (isUserRejection(err)) {
        setError('Network switch cancelled.');
        return;
      }
      const msg = formatWalletError(err);
      setError(msg);
      toast.error('Network', { description: msg });
    }
  };

  const handleRegister = async () => {
    if (inFlight.current || pending || knownReg.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    setEventMissing(false);
    setMapPersistFailed(false);
    setReadError(null);
    try {
      const result = await registerListingOnChain(location, price);
      if (!aliveRef.current) return;
      setTxHash(result.txHash);
      toast.success('Registered on Polygon Amoy', {
        description: `${result.txHash.slice(0, 10)}…`,
      });

      if (result.propertyId == null) {
        setEventMissing(true);
        setError('Transaction succeeded, but the PropertyRegistered event could not be parsed. The listing ID was not saved locally.');
      } else {
        const idText = result.propertyId.toString();
        rememberReg({ onChainId: idText, txHash: result.txHash });
        try {
          setListingMapping(listingId, { onChainId: idText, txHash: result.txHash });
        } catch {
          setMapPersistFailed(true);
        }
        try {
          const onChain = await getPropertyOnChainTimed(result.propertyId);
          if (!aliveRef.current) return;
          setRecord(onChain);
          setMismatch(listingMismatch(onChain, location, price));
        } catch (err) {
          if (!aliveRef.current) return;
          if (isInvalidPropertyId(err)) {
            setReadError('Registration succeeded, but the chain does not currently return this ID.');
          } else {
            const msg = isOnChainReadTimeout(err)
              ? 'Registration succeeded, but reading on-chain details timed out.'
              : 'Registration succeeded, but on-chain details could not currently be read.';
            setReadError(msg);
          }
        }
      }
    } catch (err) {
      const msg = formatWalletError(err);
      setError(msg);
      if (isUserRejection(err)) {
        toast.error('Transaction cancelled');
      } else {
        toast.error('Registration failed', { description: msg });
      }
    } finally {
      inFlight.current = false;
      if (aliveRef.current) setPending(false);
    }
  };

  const statusLabel = (() => {
    if (pending) return 'Pending';
    if (isRegistered && readError) return 'Registered · details unavailable';
    if (record) return mismatch ? 'Registered · mismatch' : 'Registered';
    if (isRegistered) return 'Registered';
    if (eventMissing && txHash) return 'Mined · ID unknown';
    return 'Not registered';
  })();

  const statusDot =
    isRegistered && !mismatch && !readError ? 'bg-[#22C55E]' : pending ? 'bg-[#F59E0B]' : 'bg-[#94A3B8]';

  return (
    <div className="relative z-20 scroll-mt-24 bg-white border border-[#E6E0DA] rounded-2xl p-8 shadow-lg mt-8">
      <div className="flex items-center gap-2 mb-6">
        <span className="material-icons text-[#D4755B] text-xl">hub</span>
        <h3 className="font-syne text-xl text-[#0F172A]">On-chain registry</h3>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <div className={`rounded-full px-4 py-1 flex items-center gap-2 bg-[#F8F6F6] border border-[#E6E0DA]`}>
          <div className={`${statusDot} w-2 h-2 rounded-full`} />
          <span className="font-manrope font-extralight text-xs text-[#4B5563] uppercase tracking-wider">
            {statusLabel}
          </span>
        </div>
      </div>

      <p className="font-manrope font-extralight text-xs text-[#64748B] mb-6">
        Polygon Amoy · sequential on-chain IDs. This browser maps the listing to a chain ID locally — not a global
        index.
      </p>

      <div className="space-y-2 font-manrope text-sm text-[#374151] mb-6">
        <p>
          <span className="text-[#64748B] text-xs uppercase tracking-wider">Contract</span>
          <br />
          <a
            href={explorerAddressUrl(PROPERTY_REGISTRY_ADDRESS)}
            target="_blank"
            rel="noreferrer"
            className="text-[#D4755B] font-medium hover:underline break-all"
          >
            {truncateAddress(PROPERTY_REGISTRY_ADDRESS)}
          </a>
        </p>
        {account && (
          <p>
            <span className="text-[#64748B] text-xs uppercase tracking-wider">Connected wallet</span>
            <br />
            <a
              href={explorerAddressUrl(account)}
              target="_blank"
              rel="noreferrer"
              className="text-[#0F172A] hover:underline"
            >
              {truncateAddress(account)}
            </a>
            {chainId != null && (
              <span className="text-[#64748B] text-xs ml-2">{onAmoy ? 'Amoy' : `chain ${chainId.toString()}`}</span>
            )}
          </p>
        )}
        {onChainId && (
          <p>
            <span className="text-[#64748B] text-xs uppercase tracking-wider">On-chain ID</span>
            <br />
            {onChainId}
          </p>
        )}
        {record && (
          <>
            <p>
              <span className="text-[#64748B] text-xs uppercase tracking-wider">Owner</span>
              <br />
              <a
                href={explorerAddressUrl(record.owner)}
                target="_blank"
                rel="noreferrer"
                className="text-[#0F172A] hover:underline"
              >
                {truncateAddress(record.owner)}
              </a>
              {account && (
                <span className="text-xs text-[#64748B] ml-2">
                  {isOwner ? 'You are the owner' : 'Connected wallet is not the owner'}
                </span>
              )}
            </p>
            <p>
              <span className="text-[#64748B] text-xs uppercase tracking-wider">Stored address</span>
              <br />
              {record.propertyAddress}
            </p>
            <p>
              <span className="text-[#64748B] text-xs uppercase tracking-wider">Stored price</span>
              <br />
              {record.price.toString()}
            </p>
          </>
        )}
        {txHash && (
          <p>
            <span className="text-[#64748B] text-xs uppercase tracking-wider">Transaction</span>
            <br />
            <a
              href={explorerTxUrl(txHash)}
              target="_blank"
              rel="noreferrer"
              className="text-[#D4755B] font-medium hover:underline break-all"
            >
              {truncateAddress(txHash)}
            </a>
          </p>
        )}
      </div>

      {mismatch && record && (
        <p className="font-manrope text-xs text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B] rounded-lg p-3 mb-4">
          On-chain record differs from this listing. Showing the chain data as stored; the browser mapping was not
          changed.
        </p>
      )}

      {eventMissing && txHash && (
        <p className="font-manrope text-xs text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B] rounded-lg p-3 mb-4">
          The transaction succeeded, but PropertyRegistered was not found in the receipt. No on-chain ID was saved in
          this browser.
        </p>
      )}

      {mapPersistFailed && (
        <p className="font-manrope text-xs text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B] rounded-lg p-3 mb-4">
          Registration succeeded on-chain, but this browser could not persist the local listing map. Keep the
          transaction hash above.
        </p>
      )}

      {readError && (
        <div className="font-manrope text-xs text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B] rounded-lg p-3 mb-4">
          <p>{readError}</p>
          <button
            type="button"
            onClick={() => void refreshOnChain()}
            className="mt-2 text-[#D4755B] font-bold hover:underline"
          >
            Retry on-chain read
          </button>
        </div>
      )}

      {error && <p className="font-manrope text-xs text-red-500 mb-4">{error}</p>}

      {loadingOnChain && !pending && (
        <p className="font-manrope text-xs text-[#64748B] mb-4">Checking on-chain record…</p>
      )}

      {!hasWallet && (
        <p className="font-manrope text-sm text-[#64748B] mb-4">
          Install MetaMask (or another injected wallet) to register this listing on Polygon Amoy.
        </p>
      )}

      {hasWallet && !account && (
        <button
          type="button"
          onClick={() => void handleConnect()}
          className="w-full bg-[#D4755B] hover:bg-[#C05621] text-white font-manrope font-bold text-base py-3.5 rounded-xl transition-all shadow-lg hover:shadow-xl"
        >
          Connect wallet
        </button>
      )}

      {hasWallet && account && !onAmoy && (
        <button
          type="button"
          onClick={() => void handleSwitch()}
          disabled={pending}
          className="w-full bg-[#D4755B] hover:bg-[#C05621] disabled:opacity-60 disabled:cursor-not-allowed text-white font-manrope font-bold text-base py-3.5 rounded-xl transition-all shadow-lg hover:shadow-xl"
        >
          Switch to Polygon Amoy
        </button>
      )}

      {hasWallet && account && onAmoy && !isRegistered && (
        <button
          type="button"
          onClick={() => void handleRegister()}
          disabled={!canRegister}
          className="w-full bg-[#D4755B] hover:bg-[#C05621] disabled:opacity-60 disabled:cursor-not-allowed text-white font-manrope font-bold text-base py-3.5 rounded-xl transition-all shadow-lg hover:shadow-xl"
        >
          {pending ? 'Registering…' : 'Register on Blockchain'}
        </button>
      )}

      {isRegistered && (
        <p className="text-center font-manrope font-extralight text-xs text-[#94A3B8] mt-4">
          Already registered in this browser. Ownership transfer is not available in this UI.
        </p>
      )}
    </div>
  );
}
