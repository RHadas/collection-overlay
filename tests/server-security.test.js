const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { getSession, requireSameOrigin, requireUser, requireOwner } = require("../lib/server");

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name] = value; return this; },
    end(value) { this.body = value; return this; }
  };
}

function signedCookie(payload, secret) {
  const encoded = Buffer.from(JSON.stringify({sid:"a".repeat(43), ...payload})).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return "__Host-sc_session=" + encodeURIComponent(encoded + "." + signature);
}

test("accepts a correctly signed, unexpired session and returns only its claims", () => {
  const previous = process.env.SESSION_SECRET;
  const secret = "server-security-test-secret-at-least-32-characters";
  process.env.SESSION_SECRET = secret;
  try {
    const token = signedCookie({ sub: "12345", login: "tester", name: "Tester", exp: Math.floor(Date.now() / 1000) + 60 }, secret);
    const session = getSession({ headers: { cookie: token } });
    assert.equal(session.sub, "12345");
    assert.equal(session.login, "tester");
    assert.equal(session.exp > Math.floor(Date.now() / 1000), true);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("rejects altered, expired, malformed and unsigned sessions", () => {
  const previous = process.env.SESSION_SECRET;
  const secret = "server-security-test-secret-at-least-32-characters";
  process.env.SESSION_SECRET = secret;
  try {
    const valid = signedCookie({ sub: "12345", exp: Math.floor(Date.now() / 1000) + 60 }, secret);
    const token = decodeURIComponent(valid.slice("__Host-sc_session=".length));
    const [payload, signature] = token.split(".");
    const altered = Buffer.from(JSON.stringify({ sub: "99999", exp: Math.floor(Date.now() / 1000) + 60 })).toString("base64url");
    assert.equal(getSession({ headers: { cookie: "__Host-sc_session=" + altered + "." + signature } }), null);
    assert.equal(getSession({ headers: { cookie: signedCookie({ sub: "12345", exp: Math.floor(Date.now() / 1000) - 1 }, secret) } }), null);
    assert.equal(getSession({ headers: { cookie: "__Host-sc_session=" + payload + ".invalid" } }), null);
    assert.equal(getSession({ headers: { cookie: "__Host-sc_session=" + payload } }), null);
    assert.equal(getSession({ headers: {} }), null);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("same-origin guard accepts only the exact HTTPS request origin", () => {
  const res = response();
  assert.equal(requireSameOrigin({
    headers: { origin: "https://collection-overlay.example", host: "collection-overlay.example", "x-forwarded-proto": "https" }
  }, res), true);
  assert.equal(res.statusCode, 200);
});

test("same-origin guard rejects missing, foreign, downgraded and port-mismatched origins", () => {
  const cases = [
    { headers: { host: "collection-overlay.example" } },
    { headers: { origin: "https://evil.example", host: "collection-overlay.example", "x-forwarded-proto": "https" } },
    { headers: { origin: "http://collection-overlay.example", host: "collection-overlay.example", "x-forwarded-proto": "https" } },
    { headers: { origin: "https://collection-overlay.example:444", host: "collection-overlay.example", "x-forwarded-proto": "https" } }
  ];
  for (const req of cases) {
    const res = response();
    assert.equal(requireSameOrigin(req, res), false);
    assert.equal(res.statusCode, 403);
    assert.equal(JSON.parse(res.body).error, "ORIGIN_NOT_ALLOWED");
  }
});


function authDatabase(streamer) {
  return {
    async rpc(name){assert.equal(name,"sc_session_active");return {data:true,error:null}},
    from(table) {
      assert.equal(table, "streamers");
      return {
        select() { return this; },
        eq() { return this; },
        maybeSingle() { return Promise.resolve({ data: streamer, error: null }); }
      };
    }
  };
}

test("requireUser allows only a registered approved streamer", async () => {
  const previous = process.env.SESSION_SECRET;
  const secret = "server-security-test-secret-at-least-32-characters";
  process.env.SESSION_SECRET = secret;
  try {
    const req = { headers: { cookie: signedCookie({ sub: "12345", exp: Math.floor(Date.now() / 1000) + 60 }, secret) } };
    const res = response();
    const result = await requireUser(req, res, authDatabase({
      twitch_user_id: "12345", access_status: "approved", account_role: "streamer"
    }));
    assert.equal(result.streamer.access_status, "approved");
    assert.equal(res.statusCode, 200);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("requireUser denies pending accounts without returning streamer data", async () => {
  const previous = process.env.SESSION_SECRET;
  const secret = "server-security-test-secret-at-least-32-characters";
  process.env.SESSION_SECRET = secret;
  try {
    const req = { headers: { cookie: signedCookie({ sub: "12345", exp: Math.floor(Date.now() / 1000) + 60 }, secret) } };
    const res = response();
    const result = await require("../lib/server").requireUser(req, res, authDatabase({
      twitch_user_id: "12345", access_status: "pending", account_role: "streamer"
    }));
    assert.equal(result, null);
    assert.equal(res.statusCode, 403);
    assert.equal(JSON.parse(res.body).error, "ACCESS_PENDING");
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("requireOwner rejects an approved non-owner account", async () => {
  const previous = process.env.SESSION_SECRET;
  const secret = "server-security-test-secret-at-least-32-characters";
  process.env.SESSION_SECRET = secret;
  try {
    const req = { headers: { cookie: signedCookie({ sub: "12345", exp: Math.floor(Date.now() / 1000) + 60 }, secret) } };
    const res = response();
    const result = await requireOwner(req, res, authDatabase({
      twitch_user_id: "12345", access_status: "approved", account_role: "streamer"
    }));
    assert.equal(result, null);
    assert.equal(res.statusCode, 403);
    assert.equal(JSON.parse(res.body).error, "OWNER_ONLY");
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});


test("requireOwner allows the configured owner with owner role", async () => {
  const previous = process.env.SESSION_SECRET;
  const secret = "server-security-test-secret-at-least-32-characters";
  process.env.SESSION_SECRET = secret;
  try {
    const req = { headers: { cookie: signedCookie({ sub: "461390249", exp: Math.floor(Date.now() / 1000) + 60 }, secret) } };
    const res = response();
    const result = await requireOwner(req, res, authDatabase({
      twitch_user_id: "461390249", access_status: "approved", account_role: "owner"
    }));
    assert.equal(result.streamer.account_role, "owner");
    assert.equal(res.statusCode, 200);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("issued session is revocable, hashed in storage, and rejects replay after logout",async()=>{
 const {setSession,activeSession,revokeSession}=require("../lib/server");
 const prev=process.env.SESSION_SECRET;process.env.SESSION_SECRET="revocable-session-test-secret-at-least-32";
 const rows=new Map(),res=response();res.getHeader=k=>res.headers[k];
 const db={async rpc(name,p){const key=p.p_session_hash;assert.match(key,/^[0-9a-f]{64}$/);if(name==="sc_session_open"){rows.set(key,p.p_user_id);return {error:null}}if(name==="sc_session_active")return {data:rows.get(key)===p.p_user_id,error:null};if(name==="sc_session_revoke"){if(rows.get(key)===p.p_user_id)rows.delete(key);return {error:null}}throw Error(name)}};
 try{
 await setSession(res,{id:"12345",login:"tester",display_name:"Tester"},"streamer",db);
 const header=res.headers["Set-Cookie"];assert.match(header,/^__Host-sc_session=/);assert.match(header,/HttpOnly; Secure; SameSite=Lax/);
 const req={headers:{cookie:header.split(';')[0]}};const session=await activeSession(req,db);assert.equal(session.sub,"12345");assert.equal(rows.has(session.sid),false);
 await revokeSession(req,db);assert.equal(await activeSession(req,db),null);
 const denied=response();assert.equal(await requireUser(req,denied,db),null);assert.equal(denied.statusCode,401);
 const offline=response();assert.equal(await requireUser(req,offline,{rpc:async()=>({data:null,error:new Error('offline')})}),null);assert.equal(offline.statusCode,503);
 }finally{if(prev===undefined)delete process.env.SESSION_SECRET;else process.env.SESSION_SECRET=prev}
});
