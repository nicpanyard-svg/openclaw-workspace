import { randomBytes, pbkdf2Sync } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { verifySalesLogin } from "./sales-login";
import { deserializeDirectoryUsers, normalizeDirectoryUser } from "./auth";
import { POST } from "../api/sales-login/route";

const password = "RQ-" + randomBytes(24).toString("base64url");
const salt = randomBytes(16).toString("hex");
const email = "training.person@inetlte.com";
const record = { id:"training-person", name: "Training Person", email, salt,
  verifier: pbkdf2Sync(password, Buffer.from(salt,"hex"), 600000, 32, "sha256").toString("hex") };
const config = JSON.stringify([record]);

test("assigned Sales users have no client password, admin scope or exposed verifier", async () => {
  const profile = await verifySalesLogin(config, { email: email.toUpperCase(), password, role:"admin" });
  assert.ok(profile);
  assert.deepEqual(profile, { name: record.name, id: record.id, email, status:"active", title:"Sales", team:"Sales",
    role:"sales", canManageUsers:false, initials:"TP" });
  const user = normalizeDirectoryUser({...profile, password: null});
  assert.equal(deserializeDirectoryUsers(JSON.stringify([user])).find(u=>u.id===record.id)?.password, null);
});

test("Sales login rejects incorrect credentials and misconfigured directories", async () => {
  assert.equal(await verifySalesLogin(config, {email,password:"RQ-" + randomBytes(24).toString("base64url")}), null);
  assert.equal(await verifySalesLogin(config, {email:"unassigned@inetlte.com",password}), null);
  for (const directory of [undefined, "{", JSON.stringify([record,record]), JSON.stringify([{...record,salt:""}])]) {
    assert.equal(await verifySalesLogin(directory,{email,password}), null);
  }
});

test("Sales login endpoint rejects off-origin requests and never caches a profile", async () => {
  const base = "https://example.test";
  const original = process.env.RAPIDQUOTE_SALES_CREDENTIALS;
  process.env.RAPIDQUOTE_SALES_CREDENTIALS = config;
  try {
    const req = (origin: string) => {
      const body=JSON.stringify({email,password});
      return new Request(base+"/api/sales-login",{method:"POST", body,
        headers:{origin, "content-length":String(body.length), "content-type":"application/json"}});
    };
    assert.equal((await POST(req("https://other.test"))).status,403);
    const response = await POST(req(base));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control") || "", /no-store/);
    const content=await response.text();
    assert.equal(content.includes(password),false);
    assert.equal(content.includes(record.verifier),false);
    assert.equal(JSON.parse(content).user.role,"sales");
  } finally {
    if (original === undefined) delete process.env.RAPIDQUOTE_SALES_CREDENTIALS;
    else process.env.RAPIDQUOTE_SALES_CREDENTIALS = original;
  }
});
