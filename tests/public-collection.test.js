const test = require("node:test");
const assert = require("node:assert/strict");
const { createExtensionCollectionHandler } = require("../lib/public-collection-handler");

function response() {
  return {
    statusCode: 200, headers: {}, body: null,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    end(body) { this.body = body || ""; return this; }
  };
}
function depsFor({ streamer, items = [] } = {}) {
  const calls = [];
  const deps = {
    calls,
    send(res, status, body) {
      res.status(status).setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
      return res;
    },
    method(req, res, allowed) {
      if (allowed.includes(req.method)) return true;
      deps.send(res, 405, { error: "METHOD_NOT_ALLOWED" });
      return false;
    },
    setCors() {},
    toOverlayItem: row => ({ id: row.id, title: row.title, type: row.item_type }),
    getSupabase() {
      return {
        from(table) {
          calls.push({ table });
          const result = table === "streamers"
            ? { data: streamer || null, error: null }
            : { data: items, error: null };
          const builder = {
            select() { return this; },
            eq(key, value) { calls[calls.length - 1][key] = value; return this; },
            order() { return this; },
            range(from,to) { return Promise.resolve({...result,data:result.data.slice(from,to+1)}); },
            maybeSingle() { return Promise.resolve(result); },
            then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
          };
          return builder;
        }
      };
    }
  };
  return deps;
}

test("rejects malformed channel IDs before database access", async () => {
  const deps = depsFor();
  const res = response();
  await createExtensionCollectionHandler(deps)({ method: "GET", query: { channel_id: "abc" }, headers: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(JSON.parse(res.body).error, "INVALID_CHANNEL_ID");
  assert.equal(deps.calls.length, 0);
});

test("does not expose collections for pending or unknown channels", async () => {
  const deps = depsFor({ streamer: { twitch_user_id: "222", access_status: "pending" } });
  const res = response();
  await createExtensionCollectionHandler(deps)({ method: "GET", query: { channel_id: "222" }, headers: {} }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(JSON.parse(res.body).error, "CHANNEL_NOT_APPROVED");
  assert.equal(deps.calls.length, 1);
});

test("returns only the approved channel's own games and movies", async () => {
  const deps = depsFor({
    streamer: { twitch_user_id: "222", access_status: "approved" },
    items: [
      { id: "g1", item_type: "game", title: "Game A" },
      { id: "m1", item_type: "movie", title: "Film A" }
    ]
  });
  const res = response();
  await createExtensionCollectionHandler(deps)({ method: "GET", query: { channel_id: "222" }, headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), {
    channel_id: "222",
    games: [{ id: "g1", title: "Game A", type: "game" }],
    movies: [{ id: "m1", title: "Film A", type: "movie" }]
  });
  assert.equal(deps.calls[1].twitch_user_id, "222");
});

test("answers CORS preflight without querying the database", async () => {
  const deps = depsFor();
  const res = response();
  await createExtensionCollectionHandler(deps)({ method: "OPTIONS", query: {}, headers: {} }, res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers["Access-Control-Allow-Methods"], "GET, OPTIONS");
  assert.equal(deps.calls.length, 0);
});

test("count-only configuration response is available only for approved channels and does not fetch full items",async()=>{
 const deps=depsFor({streamer:{access_status:"approved"}});
 const calls=[];
 deps.getSupabase=()=>({from(table){
   let type;
   return {select(fields,options){calls.push({table,fields,options});return this},eq(k,v){if(k==="item_type")type=v;return this},maybeSingle:async()=>({data:{access_status:"approved"},error:null}),then(resolve,reject){return Promise.resolve({count:type==="game"?45:9,error:null}).then(resolve,reject)}};
 }});
 const res=response();
 await createExtensionCollectionHandler(deps)({method:"GET",query:{channel_id:"123",summary:"1"},headers:{}},res);
 assert.equal(res.statusCode,200);assert.deepEqual(JSON.parse(res.body).counts,{games:45,movies:9});
 assert.equal(calls.filter(x=>x.table==="collection_items").length,2);
 assert.ok(calls.filter(x=>x.table==="collection_items").every(x=>x.options.head===true&&x.options.count==="exact"));
 const denied=response();
 await createExtensionCollectionHandler(depsFor({streamer:{access_status:"suspended"}}))({method:"GET",query:{channel_id:"123",summary:"1"},headers:{}},denied);
 assert.equal(denied.statusCode,403);
});
