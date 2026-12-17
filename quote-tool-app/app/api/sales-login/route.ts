import { RAPIDQUOTE_DEPLOYMENT_KEY } from "@/app/lib/app-environment";
import { verifySalesLogin } from "@/app/lib/sales-login";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const reject = (status: number) => Response.json({ error: "Unable to sign in." }, { status, headers });
let inFlight = 0;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const target = new URL(request.url);
  // Next normalizes the numeric loopback address in the URL, but the
  // browser keeps the original numeric address in Host and Origin.
  const numericLoopback = target.hostname === "localhost" &&
    request.headers.get("host") === target.host.replace("localhost", "127.0.0.1") &&
    origin === target.origin.replace("localhost", "127.0.0.1");
  const size = Number(request.headers.get("content-length"));
  if (RAPIDQUOTE_DEPLOYMENT_KEY !== "inet" || !origin ||
      (origin !== target.origin && !numericLoopback) ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return reject(403);
  if (!Number.isSafeInteger(size) || size <= 0 || size > 1024) return reject(400);
  if (inFlight >= 4) return reject(429);
  inFlight++;
  try {
    const user = await verifySalesLogin(process.env.RAPIDQUOTE_SALES_CREDENTIALS, await request.json());
    return user ? Response.json({user}, {headers}) : reject(401);
  } catch {
    return reject(400);
  } finally {
    inFlight--;
  }
}
