import { playbookIndex } from "./playbook-index";

// Only the fingerprint belongs in source control. The reviewed rates are loaded
// from a file in the rep's browser, never from the public application bundle.
export const rateVersion = "2026-12-01";
const previousKey = "inet-sales-playbook:00326b562fa22880a0108c3aecc91575e05f7808c5f04170ad825ef4f37f487c";
const legacyKey = "inet-sales-playbook:532bd99e912d2e52e1503244db6d0bfee38efedce34a8112101bfc7c9d461f73";
const fingerprint = "3dc6468f3e629ea4e22219a54c33b6318b16dbd5b2b69cac33433573bb7c90a9";
const storageKey = "inet-sales-playbook:" + fingerprint;
export type Band = { id: string; label: string; min: number; max: number; key: string };
export type Kit = "Mini" | "Standard V4" | "Performance Gen 3";
export type PracticeRow = {
  k: string; name: string; q: number; r: number | null; cycle: "month" | "once" | "annual"; opt: boolean;
};
export type PracticeCase = {
  account?: string; over?: number | null; group?: string; code: string; name: string; ask: string; build: string; trap: string; scope: string; answer: string; quiz: string;
  rows: PracticeRow[]; count: number; hold: boolean; usage: string; mode: string;
};
export type PrivateRates = {
  version: string; bands: Band[]; support: Record<Kit, number[]>; mapping: Record<string, string>;
  fixed: Record<string, number>; cases: PracticeCase[]; validThrough?: string;
};
// Templates are read-only. Practice and customer drafts always get their own rows.
export function lockTemplates<T extends object>(source:T):T {
  for (const value of Object.values(source)) {
    if (value && typeof value === "object") lockTemplates(value);
  }
  return Object.freeze(source);
}
// A browser can still have a full earlier edition. Keep the current IDs and
// their order even if the stored file has retired samples or a different order.
export function publishedCases(cases: PracticeCase[]): PracticeCase[] {
  const byCode = new Map(cases.map(item => [item.code, item]));
  return playbookIndex.flatMap(([id]) => byCode.get(id) ?? []);
}

let current: PrivateRates | null = null;
let lastRaw: string | null = null;
export function loadRates() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey) ?? window.localStorage.getItem(legacyKey) ?? window.localStorage.getItem(previousKey);
    if (raw === lastRaw) return current;
    const data = raw && JSON.parse(raw);
    current = data?.version === rateVersion && Array.isArray(data.bands) && Array.isArray(data.cases) ? lockTemplates<PrivateRates>({ ...data, cases: publishedCases(data.cases) }) : null;
    lastRaw = raw;
    return current;
  } catch { return null; }
}
export async function installRates(file: Blob) {
  if (file.size > 1024 * 1024) throw new Error("Choose the private pricing JSON from the extracted sales playbook.");
  const bytes = await file.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(hash, n => n.toString(16).padStart(2,"0")).join("") !== fingerprint) {
    throw new Error("This file does not match this playbook. Select the original private pricing JSON. Existing rates are unchanged.");
  }
  window.localStorage.setItem(storageKey, new TextDecoder().decode(bytes));
  return loadRates();
}
export function removeRates() {
  window.localStorage.removeItem(storageKey);
  window.localStorage.removeItem(legacyKey);
  window.localStorage.removeItem(previousKey);
  current = null;
  lastRaw = null;
}
export function supportRate(kit: Kit, count: number, rates: PrivateRates) {
  if (!Number.isSafeInteger(count) || count < 1) throw new Error("Enter the total active terminal count.");
  return rates.support[kit][count >= 250 ? 3 : count >= 100 ? 2 : count >= 51 ? 1 : 0] / 100;
}
export const kits: Record<string, Kit> = { M: "Mini", S: "Standard V4", P: "Performance Gen 3" };
