"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const m=require("../lib/media-telegram"),drafts=require("../lib/media-drafts");
const {handleWebhook,draftValues}=require("../api/media")._test;
const env={VERCEL_ENV:"production",VERCEL_PROJECT_PRODUCTION_URL:"streamer-collection-media.vercel.app",TELEGRAM_BOT_TOKEN:"123456:"+"a".repeat(36),MEDIA_CENTER_ADMIN_SECRET:"z".repeat(40),TELEGRAM_CHANNEL_ID:"@StreamerCollection"};
const c=m.config(env);
const id="00000000-0000-4000-8000-000000000001",revision="a".repeat(16);
const owner=12345678,channel=-10012345678;
function database(post={},setting={}){
 const rows={sc_media_settings:[{id:1,owner_chat_id:String(owner),channel_id:String(channel),...setting}],sc_media_posts:[{id,revision,title:"Title",body:"EN / RU",status:"pending",release_only:false,release_confirmed:false,...post}]};
 return {rows,from(name){let filters=[],values=null;const q={
  select(){return q},update(v){values=v;return q},eq(k,v){filters.push(r=>r[k]===v);return q},is(k,v){filters.push(r=>r[k]===v);return q},gt(k,v){filters.push(r=>r[k]>v);return q},
  async maybeSingle(){const r=rows[name].find(r=>filters.every(f=>f(r)));if(!r)return {data:null,error:null};if(values)Object.assign(r,values);return {data:{...r},error:null}},single(){return q.maybeSingle()}};return q;}};
}
function telegram({fail=false}={}){
 const calls=[];let count=0;
 const tg=async (method,b)=>{
  calls.push({method,b});
  if(method==="getMe")return {id:123456,username:"StreamerCollectionMediaBot"};
  if(method==="getChat")return {id:channel,type:"channel",username:"StreamerCollection"};
  if(method==="getChatMember")return {status:"administrator",can_post_messages:true};
  if((method==="sendMessage"||method==="sendPhoto")&&b.chat_id===String(channel)){
    count++;if(fail)throw new Error("TELEGRAM_UNCERTAIN");return {message_id:7,chat:{id:channel}};
  }
  return {};
 };
 return {tg,calls,count:()=>count};
}
function callback(action="a",who=owner,rev=revision){return {callback_query:{id:"query",from:{id:who},message:{chat:{type:"private",id:who},message_id:5},data:m.approvalData(action,id,rev)}}}
test("media service is disabled outside the dedicated production project",()=>{
 assert.ok(c);assert.equal(m.config({...env,VERCEL_ENV:"preview"}),null);
 assert.equal(m.config({...env,VERCEL_PROJECT_PRODUCTION_URL:"collection-overlay.vercel.app"}),null);
 assert.equal(m.config({...env,MEDIA_CENTER_ADMIN_SECRET:"short"}),null);
 assert.equal(m.config({...env,TELEGRAM_CHANNEL_ID:"@other"}),null);
});
test("webhook secret and exact deployment URL are validated",()=>{
 assert.match(m.webhookSecret(c),/^[a-f0-9]{64}$/);assert.notEqual(m.webhookSecret(c),c.secret);
 assert.equal(m.equal(m.webhookSecret(c),m.webhookSecret(c)),true);
 assert.equal(m.equal("wrong",m.webhookSecret(c)),false);
 const url=new URL(m.webhookUrl(c));assert.equal(url.host,"streamer-collection-media.vercel.app");assert.equal(url.searchParams.get("webhook"),"1");assert.equal(url.searchParams.get("x-vercel-protection-bypass"),null);
 assert.throws(()=>m.webhookUrl({...c,deployment:"evil.example"}),/INVALID_MEDIA_HOST/);
});
test("public drafts and validation protect internal content and release-only posts",()=>{
 assert.equal(drafts.length,8);assert.equal(drafts.filter(d=>d.release_only).length,4);
 for(const d of drafts)assert.ok(draftValues(d).fingerprint);
 assert.throws(()=>m.cleanText("SESSION_SECRET: fake"),/INTERNAL_DATA_BLOCKED/);
 assert.throws(()=>m.cleanText("https://collection-overlay.vercel.app"),/INTERNAL_DATA_BLOCKED/);
 assert.throws(()=>draftValues({title:"a",body:"x".repeat(1025),photo_file_id:"a".repeat(20)}),/PHOTO_CAPTION_TOO_LONG/);
});
test("external account and stale callback cannot publish",async()=>{
 const db=database(),t=telegram();
 await handleWebhook(db,t.tg,c,callback("a",owner+1));
 await handleWebhook(db,t.tg,c,callback("a",owner,"b".repeat(16)));
 assert.equal(t.count(),0);assert.equal(db.rows.sc_media_posts[0].status,"pending");
});
test("simultaneous duplicate approval posts once only",async()=>{
 const db=database(),t=telegram();
 await Promise.all([handleWebhook(db,t.tg,c,callback()),handleWebhook(db,t.tg,c,callback())]);
 await handleWebhook(db,t.tg,c,callback());
 assert.equal(t.count(),1);assert.equal(db.rows.sc_media_posts[0].status,"published");
 assert.equal(db.rows.sc_media_posts[0].telegram_message_id,7);
});
test("release-only post without explicit confirmation cannot publish",async()=>{
 const db=database({release_only:true}),t=telegram();await handleWebhook(db,t.tg,c,callback());
 assert.equal(t.count(),0);assert.equal(db.rows.sc_media_posts[0].status,"pending");
});
test("rejection invalidates old approval",async()=>{
 const db=database(),t=telegram();await handleWebhook(db,t.tg,c,callback("r"));await handleWebhook(db,t.tg,c,callback());
 assert.equal(t.count(),0);assert.equal(db.rows.sc_media_posts[0].status,"rejected");
});
test("uncertain Telegram result is never retried",async()=>{
 const db=database(),t=telegram({fail:true});await handleWebhook(db,t.tg,c,callback());await handleWebhook(db,t.tg,c,callback());
 assert.equal(t.count(),1);assert.equal(db.rows.sc_media_posts[0].status,"uncertain");
});
test("owner pairing uses a private, expiring, single-use code",async()=>{
 const code="z".repeat(32),db=database({}, {owner_chat_id:null,pair_hash:m.hash(code),pair_expires_at:new Date(Date.now()+60000).toISOString()}),t=telegram();
 const msg=(from,text,type="private")=>({message:{chat:{type,id:from},from:{id:from},text}});
 await handleWebhook(db,t.tg,c,msg(owner,"/start wrong"));await handleWebhook(db,t.tg,c,msg(owner,"/start "+code,"group"));
 assert.equal(db.rows.sc_media_settings[0].owner_chat_id,null);
 await handleWebhook(db,t.tg,c,msg(owner,"/start "+code));assert.equal(db.rows.sc_media_settings[0].owner_chat_id,String(owner));assert.equal(db.rows.sc_media_settings[0].pair_hash,null);
 await handleWebhook(db,t.tg,c,msg(owner+1,"/start "+code));assert.equal(db.rows.sc_media_settings[0].owner_chat_id,String(owner));
});
test("only service role has access to new isolated database tables",()=>{
 const sql=fs.readFileSync("supabase/migrations/20261229143207_media_center_isolated.sql","utf8");
 for(const table of ["sc_media_settings","sc_media_posts"])assert.match(sql,new RegExp("alter table public\\."+table+" enable row level security","i"));
 assert.match(sql,/revoke all .* from public,anon,authenticated/);assert.doesNotMatch(sql,/alter table public\.(streamers|collection_items)/);
});
