import { pbkdf2, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { AuthUser } from "./auth";

const deriveKey = promisify(pbkdf2);
type SalesAccount = { id: string; name: string; email: string; salt: string; verifier: string };

function isAccount(value: unknown): value is SalesAccount {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string,unknown>;
  return typeof item.id === "string" && /^[a-z0-9-]{2,80}$/.test(item.id)
    && typeof item.email === "string" && /^[a-z0-9._+-]{1,64}@inetlte\.com$/.test(item.email)
    && typeof item.name === "string" && !!item.name.trim() && item.name.length <= 100
    && typeof item.salt === "string" && /^[0-9a-f]{32}$/.test(item.salt)
    && typeof item.verifier === "string" && /^[0-9a-f]{64}$/.test(item.verifier);
}

// The deployment contains only per-user salts and verifiers. Neither the
// request nor the directory can confer admin or cross-company permissions.
export async function verifySalesLogin(config: string | undefined, input: unknown): Promise<AuthUser | null> {
  if (!config || !input || typeof input !== "object") return null;
  const {email, password} = input as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string" || !/^RQ-[a-zA-Z0-9_-]{32}$/.test(password)) return null;
  let records: unknown;
  try { records = JSON.parse(config); } catch { return null; }
  if (!Array.isArray(records) || !records.every(isAccount) ||
      new Set(records.map(r => r.id)).size !== records.length ||
      new Set(records.map(r => r.email)).size !== records.length) return null;
  const candidate = records.find(r => r.email === email.trim().toLowerCase());
  const salt = Buffer.from(candidate?.salt ?? "00".repeat(16), "hex");
  const key = await deriveKey(password, salt, 600000, 32, "sha256");
  if (!candidate || !timingSafeEqual(key, Buffer.from(candidate.verifier, "hex"))) return null;
  return {
    id: candidate.id, name: candidate.name, email: candidate.email,
    title: "Sales", team: "Sales", role: "sales", status: "active", canManageUsers: false,
    initials: candidate.name.trim().split(/\s+/).slice(0, 2).map((word: string) => word[0].toUpperCase()).join(""),
  };
}
