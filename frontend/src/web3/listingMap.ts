const STORAGE_KEY = 'REChain_registry_v1';
const SESSION_KEY = 'REChain_registry_v1_session';

export type ListingMapEntry = {
  onChainId: string;
  txHash: string;
};

function isEntry(value: unknown): value is ListingMapEntry {
  if (!value || typeof value !== 'object') return false;
  const rec = value as Record<string, unknown>;
  return typeof rec.onChainId === 'string' && rec.onChainId.length > 0 && typeof rec.txHash === 'string' && rec.txHash.length > 0;
}

function readStore(store: Storage | undefined, key: string): Record<string, ListingMapEntry> {
  if (!store) return {};
  try {
    const raw = store.getItem(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, ListingMapEntry> = {};
    for (const [mapKey, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof mapKey === 'string' && isEntry(value)) out[mapKey] = value;
    }
    return out;
  } catch {
    return {};
  }
}

function writeStore(store: Storage, key: string, all: Record<string, ListingMapEntry>): void {
  store.setItem(key, JSON.stringify(all));
}

function sessionStore(): Storage | undefined {
  try {
    return sessionStorage;
  } catch {
    return undefined;
  }
}

function localStore(): Storage | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

function readAll(): Record<string, ListingMapEntry> {
  return { ...readStore(sessionStore(), SESSION_KEY), ...readStore(localStore(), STORAGE_KEY) };
}

export function getListingMapping(listingId: string): ListingMapEntry | null {
  if (!listingId) return null;
  return readAll()[listingId] ?? null;
}

export function setListingMapping(listingId: string, entry: ListingMapEntry): void {
  const session = sessionStore();
  if (session) {
    const all = readStore(session, SESSION_KEY);
    all[listingId] = entry;
    try {
      writeStore(session, SESSION_KEY, all);
    } catch {
      /* session backup is best-effort */
    }
  }

  const local = localStore();
  if (!local) {
    throw new Error('localStorage is not available');
  }
  const all = readStore(local, STORAGE_KEY);
  all[listingId] = entry;
  writeStore(local, STORAGE_KEY, all);
}

export function clearListingMapping(listingId: string): void {
  try {
    const session = sessionStore();
    if (session) {
      const all = readStore(session, SESSION_KEY);
      if (listingId in all) {
        delete all[listingId];
        writeStore(session, SESSION_KEY, all);
      }
    }
  } catch {
    /* ignore */
  }
  try {
    const local = localStore();
    if (!local) return;
    const all = readStore(local, STORAGE_KEY);
    if (!(listingId in all)) return;
    delete all[listingId];
    writeStore(local, STORAGE_KEY, all);
  } catch {
    /* ignore */
  }
}
