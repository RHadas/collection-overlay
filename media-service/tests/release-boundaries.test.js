"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const server=require("../lib/server");
const media=require("../lib/media-telegram");
const config={VERCEL_ENV:"production",VERCEL_PROJECT_PRODUCTION_URL:"streamer-collection-media.vercel.app",
 TELEGRAM_BOT_TOKEN:"123456:"+"a".repeat(36),MEDIA_CENTER_ADMIN_SECRET:"fixture-not-a-real-admin-secret-0000",
 TELEGRAM_CHANNEL_ID:"@StreamerCollection",CRON_SECRET:"fixture-not-a-real-cron-secret-00000",MEDIA_DISPATCH_SIGNING_KEY:"a".repeat(64)};
for(const [k,v] of Object.entries(config))process.env[k]=v;
let reads=0,rateChecks=0,providerCalls=0,allow=true;
const db={
 async rpc(name){rateChecks++;assert.equal(name,"sc_media_consume_rate_limit");return {data:allow,error:null}},
 from(name){reads++;assert.equal(name,"sc_media_posts");const q={select(fields,opts){assert.equal(fields,"id");assert.deepEqual(opts,{count:"exact",head:true});return q},
 eq(){return q},lt(){return q},lte(){return q},abortSignal(){return Promise.resolve({count:0})}};return q}
};
server.getSupabase=()=>db;
global.fetch=async()=>{providerCalls++;throw new Error("FIXTURE_OUTBOUND_BLOCKED")};
const handler=require("../api/media");
function request(query={},headers={},method="GET",body={}){
 const req={method,query,headers:{host:"streamer-collection-media.vercel.app",origin:"https://streamer-collection-media.vercel.app",...headers},body,socket:{remoteAddress:"192.0.2.1"}};
 const res={code:200,headers:{},status(v){this.code=v;return this},setHeader(k,v){this.headers[k]=v;return this},end(b){this.body=JSON.parse(b);return this}};
 return handler(req,res).then(()=>res);
}
test("production Media API rejects foreign hosts, preview, wrong origin, wrong admin/cron/webhook/dispatch secrets and bad methods",async()=>{
 const auth={authorization:"Bearer "+config.MEDIA_CENTER_ADMIN_SECRET};
 assert.equal((await request({health:"1"},{...auth,host:"bad.invalid"})).code,404);
 process.env.VERCEL_ENV="preview";
 assert.equal((await request({health:"1"},auth)).code,404);
 process.env.VERCEL_ENV="production";
 assert.equal((await request({},{...auth,origin:"https://bad.invalid"},"POST",{action:"seed"})).code,403);
 assert.equal((await request({health:"1"})).code,401);
 assert.equal((await request({health:"1"},{authorization:"Bearer wrong"})).code,401);
 assert.equal((await request({cron:"1"},auth)).code,403);
 assert.equal((await request({webhook:"1"},auth,"POST")).code,403);
 assert.equal((await request({dispatch:"1"},auth,"POST")).code,403);
 assert.equal((await request({dispatch:"1"},auth,"GET")).code,405);
 assert.equal(reads,0);assert.equal(providerCalls,0);
});
test("queue health requires owner auth and rate admission, returns only sanitized counters with no Telegram call",async()=>{
 const auth={authorization:"Bearer "+config.MEDIA_CENTER_ADMIN_SECRET};
 allow=false;
 const rejected=await request({health:"1"},auth);assert.equal(rejected.code,429);assert.equal(reads,0);
 allow=true;
 const good=await request({health:"1"},auth);
 assert.equal(good.code,200);assert.deepEqual(good.body,{ready:true,uncertain:0,stuck_sending:0,due_review:0,manual_review_required:false});
 assert.equal(good.headers["Cache-Control"],"no-store");assert.equal(reads,3);assert.equal(providerCalls,0);assert.ok(rateChecks>=4);
});
