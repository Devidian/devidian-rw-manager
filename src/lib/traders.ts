import { authHeaders } from '@/lib/authApi';

export type Status = 'enabled' | 'disabled' | 'unsupported' | 'unavailable';
export interface Trader {
  id: string;
  name: string;
  file: string;
  currency: string;
  balance: number | null;
  offerCount: number;
  nextCycleAt: number;
  faction: boolean;
  x: number;
  y: number;
  z: number;
}
export interface Stock {
  id: string;
  itemName: string;
  itemVariant: number;
  amount: number;
  stock: number;
  targetStock: number;
  stockLimit: number;
  stockMode: string;
  playerBuyPrice: number;
  playerSellPrice: number;
  currency: string;
  enabled: boolean;
}
export interface Garment { slot: string; itemName: string | null; color: number }
export interface Details extends Trader { revision: string; offers: Stock[]; clothing: Garment[] }
export interface Cycle { id: string; nextCycleAt: number; completedAt: number; error?: string }
export interface OfferFile {
  file: string;
  editable: boolean;
  offerCount: number;
  revision: string;
  traders: Pick<Trader, 'id' | 'name'>[];
}
export interface Document extends OfferFile { content: string }
export interface Item {
  id: string;
  name: string;
  type: string;
  category: string;
  variants: number[];
  stackSize: number;
  slots?: string[];
  group?: string;
}
export interface Recipe {
  id: string;
  name: string;
  result: string;
  definition?: string;
  texture?: number;
  hasVariants?: boolean;
  amount: number;
  ingredients: { id: string; name: string; count: number; groupOnly?: boolean; texture?: number; consume?: boolean }[];
  stations: string[];
}

export interface OfferPreview {
  currencies: string[];
  prices: {
    id?: string;
    name?: string;
    stock: number;
    currency: string;
    playerBuyPrice: number;
    playerSellPrice: number;
  }[];
}

export interface IngredientPrice {
  file: string;
  itemName: string;
  itemVariant: number;
  basePrice: number;
  currency: string;
}

interface Results {
  getIngredientPrices: { prices: IngredientPrice[] };
  previewTraderOffer: OfferPreview;
  getTraderList: { traders: Trader[] };
  getTraderDetails: { trader: Details };
  getOfferFileList: { files: OfferFile[] };
  getOfferFileContent: Document;
  validateOfferFile: { valid: boolean; errors: string[] };
  getAllItems: Page<Item>;
  getAllRecipes: Page<Recipe>;
  updateTraderName: { trader: Details };
  updateTraderFile: { trader: Details };
  updateTraderOffer: { trader: Details };
  updateTraderClothing: { trader: Details };
  triggerTraderCycle: { results: Cycle[] };
  triggerAllTraderCycle: { results: Cycle[] };
  updateOfferFile: Document;
  createNewOfferFile: Document;
  duplicateOfferFile: Document;
}
interface Page<T> { entries: T[]; nextOffset: number | null; version: string }
export type Mutation = 'updateTraderFile' | 'updateTraderName' | 'updateTraderOffer' | 'updateTraderClothing'
  | 'triggerTraderCycle' | 'triggerAllTraderCycle' | 'createNewOfferFile' | 'duplicateOfferFile' | 'updateOfferFile';
export type Read = Exclude<keyof Results, Mutation>;
const writes = new Set<string>([
  'updateTraderFile', 'updateTraderName', 'updateTraderOffer', 'updateTraderClothing',
  'triggerTraderCycle', 'triggerAllTraderCycle', 'createNewOfferFile', 'duplicateOfferFile', 'updateOfferFile',
]);

export function endpoint(baseUrl: string, serverId: string) {
  return `${baseUrl.replace(/\/$/, '')}/api/storage/server/${encodeURIComponent(serverId)}/traders`;
}

export function isStatus(value: unknown): value is Status {
  return value === 'enabled' || value === 'disabled' || value === 'unavailable' || value === 'unsupported';
}

export async function capability(url: string, signal: AbortSignal): Promise<Status | undefined> {
  const response = await fetch(url + '/capability', { headers: authHeaders(), signal, cache: 'no-store' });
  if (response.status === 401) window.dispatchEvent(new CustomEvent('rwm:session-expired'));
  if (!response.ok) return;
  const { status } = await response.json();
  return isStatus(status) ? status : undefined;
}

function confirmed(operation: keyof Results, result: Record<string, unknown>, args: Record<string, unknown>) {
  if (operation.startsWith('trigger')) {
    return Array.isArray(result.results) && result.results.every(row => typeof row?.id === 'string'
      && typeof row.nextCycleAt === 'number' && typeof row.completedAt === 'number') && (!args.id || result.results.some(row => row.id === args.id));
  }
  if (operation.startsWith('updateTrader') || operation === 'getTraderDetails') {
    const trader = result.trader as Details;
    return trader?.id === args.id && typeof trader.revision === 'string' && !!trader.revision &&
      Array.isArray(trader.offers) && Array.isArray(trader.clothing);
  }
  if (operation === 'getIngredientPrices') return Array.isArray(result.prices) && result.prices.every(row =>
    typeof row?.file === 'string' && typeof row.itemName === 'string' && Number.isSafeInteger(row.itemVariant) &&
    Number.isFinite(row.basePrice) && typeof row.currency === 'string');
  if (operation === 'previewTraderOffer') {
    return Array.isArray(result.currencies) && result.currencies.every(code => typeof code === 'string') &&
      Array.isArray(result.prices) && result.prices.every(row => typeof row?.currency === 'string' &&
        (row.id === undefined || typeof row.id === 'string') && (row.name === undefined || typeof row.name === 'string') &&
        [row.stock, row.playerBuyPrice, row.playerSellPrice].every(Number.isFinite));
  }
  if (operation === 'getTraderList') return Array.isArray(result.traders);
  if (operation === 'getOfferFileList') return Array.isArray(result.files);
  if (operation === 'validateOfferFile') return typeof result.valid === 'boolean' && Array.isArray(result.errors);
  if (operation === 'getAllItems' || operation === 'getAllRecipes') {
    return Array.isArray(result.entries) && typeof result.version === 'string';
  }
  return result.file === args.file && typeof result.revision === 'string' && !!result.revision &&
    typeof result.content === 'string' && Array.isArray(result.traders) && typeof result.editable === 'boolean' &&
    (!writes.has(operation) || result.editable) && (args.content === undefined || result.content === args.content);
}

export async function traderRequest<K extends keyof Results>(
  url: string, operation: K, args: Record<string, unknown>, signal: AbortSignal,
): Promise<Results[K]> {
  const write = writes.has(operation);
  const requestId = crypto.randomUUID();
  const failure = write ? 'uncertain' : 'failed';
  let response: Response;
  let result: Record<string, unknown>;
  try {
    response = await fetch(url + '/request', {
      method: 'POST', headers: authHeaders(), signal, cache: 'no-store',
      body: JSON.stringify({ ...args, operation, requestId }),
    });
    result = await response.json();
  } catch {
    throw new Error(failure);
  }
  if (response.status === 401) window.dispatchEvent(new CustomEvent('rwm:session-expired'));
  if ([401, 403].includes(response.status)) throw new Error('denied');
  if (response.status === 409 || result?.error === 'revisionConflict') throw new Error('conflict');
  if (response.status === 504 || response.status === 500) throw new Error(failure);
  if (typeof result?.error === 'string') throw new Error(result.error);
  if (response.status >= 500) throw new Error(failure);
  if (!response.ok || !result || !confirmed(operation, result, args)) throw new Error(failure);
  return result as unknown as Results[K];
}

export async function gameData<K extends 'getAllItems' | 'getAllRecipes'>(
  url: string, operation: K, language: string, signal: AbortSignal,
): Promise<Results[K]['entries']> {
  const entries: (Item | Recipe)[] = [];
  let version: string | undefined;
  let offset = 0;
  for (let page = 0; page < 500; page++) {
    const data = await traderRequest(url, operation, { language, offset }, signal);
    if (version !== undefined && version !== data.version) throw new Error('changed');
    version = data.version;
    entries.push(...data.entries);
    if (data.nextOffset === null) return entries as Results[K]['entries'];
    if (!Number.isSafeInteger(data.nextOffset) || data.nextOffset <= offset) break;
    offset = data.nextOffset;
  }
  throw new Error('failed');
}
