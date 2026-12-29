const test = require("node:test");
const assert = require("node:assert/strict");
const { checkRateLimit } = require("../lib/server");

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name] = value; },
    end(value) { this.body = value; }
  };
}

test("rate limit keys are HMACed and never store the raw client IP", async () => {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "test-secret-with-at-least-32-characters";
  let called;
  const db = { async rpc(name, args) { called = { name, args }; return { data: true, error: null }; } };
  const res = response();
  try {
    assert.equal(await checkRateLimit({
      headers: { "x-vercel-forwarded-for": "203.0.113.8, 10.0.0.1" }
    }, res, db, "test_scope", 7, 60, "twitch-user-1"), true);
    assert.equal(called.name, "consume_api_rate_limit");
    assert.equal(called.args.p_limit, 7);
    assert.equal(called.args.p_window_seconds, 60);
    assert.match(called.args.p_bucket_key, /^test_scope:[a-f0-9]{64}$/);
    assert.equal(called.args.p_bucket_key.includes("203.0.113.8"), false);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("rate limit rejection returns HTTP 429 and Retry-After", async () => {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "test-secret-with-at-least-32-characters";
  const db = { async rpc() { return { data: false, error: null }; } };
  const res = response();
  try {
    assert.equal(await checkRateLimit({ headers: {} }, res, db, "test_scope", 2, 60), false);
    assert.equal(res.statusCode, 429);
    assert.equal(res.headers["Retry-After"], "60");
    assert.equal(JSON.parse(res.body).error, "RATE_LIMIT_EXCEEDED");
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("rate limiter fails closed if database protection is unavailable", async () => {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "test-secret-with-at-least-32-characters";
  const db = { async rpc() { return { data: null, error: new Error("offline") }; } };
  const res = response();
  try {
    assert.equal(await checkRateLimit({ headers: {} }, res, db, "test_scope", 2, 60), false);
    assert.equal(res.statusCode, 503);
    assert.equal(JSON.parse(res.body).error, "RATE_LIMIT_UNAVAILABLE");
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("signed-in account limits remain stable across IP changes",async()=>{
 const previous=process.env.SESSION_SECRET;process.env.SESSION_SECRET="test-secret-with-at-least-32-characters";const keys=[];
 const db={async rpc(_n,p){keys.push(p.p_bucket_key);return {data:true,error:null}}};
 try{for(const ip of ["203.0.113.8","203.0.113.9"])await checkRateLimit({headers:{"x-vercel-forwarded-for":ip}},response(),db,"search",60,60,"123");assert.equal(keys[0],keys[1]);await checkRateLimit({headers:{}},response(),db,"search",60,60,"456");assert.notEqual(keys[0],keys[2]);}finally{if(previous===undefined)delete process.env.SESSION_SECRET;else process.env.SESSION_SECRET=previous}
});
