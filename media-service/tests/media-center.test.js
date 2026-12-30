"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const m=require("../lib/media-telegram"),drafts=require("../lib/media-drafts");
const {handleWebhook,draftValues,dispatchDraft}=require("../api/media")._test;
const crypto=require("node:crypto");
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
test("dispatch signature is bounded to exact draft, revision and expiry",()=>{
 const secret="a".repeat(64),ts=1700000000,body={id,revision,issued_at:ts};
 const sign=b=>crypto.createHmac("sha256",secret).update("sc-media-dispatch-v1|"+b.id+"|"+b.revision+"|"+b.issued_at).digest("hex");
 const sig=sign(body);
 assert.equal(m.verifyDispatch(secret,sig,body,ts*1000),true);
 assert.equal(m.verifyDispatch(secret,sig,body,(ts+301)*1000),false);
 assert.equal(m.verifyDispatch(secret,sig,body,(ts-31)*1000),false);
 assert.equal(m.verifyDispatch("b".repeat(64),sig,body,ts*1000),false);
 assert.equal(m.verifyDispatch(undefined,sig,body,ts*1000),false);
 assert.equal(m.verifyDispatch(secret,"bad",body,ts*1000),false);
 assert.equal(m.verifyDispatch(secret,sig,{...body,revision:"b".repeat(16)},ts*1000),false);
 assert.equal(m.verifyDispatch(secret,sig,{...body,chat_id:channel},ts*1000),false);
 assert.equal(m.verifyDispatch(secret,sig,{...body,action:"publish"},ts*1000),false);
});
test("on-demand dispatch sends only the photo preview to the owner, never the channel",async()=>{
 const db=database({status:"draft",photo_file_id:"valid_file_id"}),calls=[];
 const tg=async (method,b)=>{calls.push({method,b});return {message_id:4,chat:{id:owner}}};
 const r=await dispatchDraft(db,tg,{id,revision});
 assert.deepEqual(r,{ok:true,status:"pending",delivery:"owner"});
 assert.equal(calls.length,1);assert.equal(calls[0].method,"sendPhoto");assert.equal(calls[0].b.chat_id,String(owner));
 assert.equal(calls[0].b.caption,"EN / RU");assert.equal(calls[0].b.reply_markup.inline_keyboard[0].length,2);
 assert.equal(db.rows.sc_media_posts[0].status,"pending");
 assert.notEqual(db.rows.sc_media_posts[0].revision,revision);
 await assert.rejects(dispatchDraft(db,tg,{id,revision}),/STALE_POST/);
 assert.equal(calls.length,1);
});
test("release-only, already-published and unpaired drafts cannot be dispatched",async()=>{
 let calls=0;const tg=async()=>{calls++;return {}};
 await assert.rejects(dispatchDraft(database({status:"draft",release_only:true}),tg,{id,revision}),/RELEASE_NOT_CONFIRMED/);
 await assert.rejects(dispatchDraft(database({status:"published"}),tg,{id,revision}),/STALE_POST/);
 await assert.rejects(dispatchDraft(database({status:"draft"},{owner_chat_id:null}),tg,{id,revision}),/PAIR_REQUIRED/);
 assert.equal(calls,0);
});
test("on-demand Telegram failure does not create an unsafe duplicate",async()=>{
 const db=database({status:"draft",review_after:null});
 await assert.rejects(dispatchDraft(db,async()=>{throw new Error("TELEGRAM_REJECTED")},{id,revision}),/TELEGRAM_REJECTED/);
 assert.equal(db.rows.sc_media_posts[0].status,"draft");
 assert.notEqual(db.rows.sc_media_posts[0].revision,revision);
 const rev2=db.rows.sc_media_posts[0].revision;
 await assert.rejects(dispatchDraft(db,async()=>{throw new Error("TELEGRAM_UNCERTAIN")},{id,revision:rev2}),/TELEGRAM_UNCERTAIN/);
 assert.equal(db.rows.sc_media_posts[0].status,"pending");
 await assert.rejects(dispatchDraft(db,async()=>{throw new Error("must not retry")},{id,revision:rev2}),/STALE_POST/);
});
test("queue paging keeps legacy response, returns exact bounded pages and no owner IDs",async()=>{
 const {readQueue,validQueuePage}=require("../api/media")._test;
 const posts=Array.from({length:121},(_,i)=>({id:String(i),title:"Post "+i}));
 const db={from(table){const q={select(){return q},eq(){return q},order(){return q},single:async()=>({data:{owner_chat_id:"secret",channel_id:"secret",pair_hash:"secret"}}),range:async(a,b)=>({data:posts.slice(a,b+1)}),limit:async(n)=>({data:posts.slice(0,n)})};return q}};
 assert.equal((await readQueue(db)).posts.length,121);
 assert.equal((await readQueue(db)).page,undefined);
 const a=await readQueue(db,"0"),b=await readQueue(db,"2");
 assert.equal(a.posts.length,50);assert.equal(a.has_more,true);
 assert.equal(b.posts.length,21);assert.equal(b.has_more,false);
 assert.equal(a.owner_chat_id,undefined);assert.equal(a.channel_id,undefined);
 assert.equal(validQueuePage("201"),false);assert.equal(validQueuePage(["0"]),false);
 await assert.rejects(readQueue(db,"-1"),/INVALID_PAGE/);
});
test("media locale is independent and only UI constants are translated",()=>{
 const {choose,translate}=require("../sc-i18n");
 assert.equal(choose({saved:"ru",browser:"en-US"}),"ru");
 assert.equal(choose({browser:"fi-FI"}),"en");
 assert.equal(translate("Черновики","en"),"Drafts");
 assert.equal(translate("Произвольный текст поста","en"),"Произвольный текст поста");
 assert.match(fs.readFileSync("media-center.html","utf8"),/data-sc-surface="media"/);
});

test("Telegram gateway, timeout, malformed success and rate-limit cannot become a safe retry",async()=>{
 for(const [status,body] of [[502,{ok:false,error_code:502}],[408,{ok:false,error_code:408}],[429,{ok:false,error_code:429}],[200,{ok:false}],[400,{ok:false,error_code:401}]]){
  const tg=m.makeTelegram(c,async()=>({ok:status===200,status,json:async()=>body}));
  await assert.rejects(tg("sendPhoto",{}),/TELEGRAM_UNCERTAIN/);
 }
 const rejected=m.makeTelegram(c,async()=>({ok:false,status:400,json:async()=>({ok:false,error_code:400})}));
 await assert.rejects(rejected("sendPhoto",{}),/TELEGRAM_REJECTED/);
});
test("an editorial seed without real screenshots is an announcement, never a demonstration",()=>{
 for(const key of ["creator","viewer","features"]){const post=drafts.find(d=>d.seed_key===key);assert.doesNotMatch(post.body,/демонстрация|feature preview/i);}
});
test("100 concurrent dispatches of the same draft send exactly one owner preview",async()=>{
 const db=database({status:"draft",photo_file_id:"valid_file_id"});
 let sent=0;const tg=async (method,b)=>{assert.equal(method,"sendPhoto");assert.equal(b.chat_id,String(owner));sent++;await new Promise(r=>setTimeout(r,5));return {message_id:4,chat:{id:owner}}};
 const attempts=await Promise.allSettled(Array.from({length:100},()=>dispatchDraft(db,tg,{id,revision})));
 assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);assert.equal(sent,1);
 assert.equal(db.rows.sc_media_posts[0].status,"pending");
});
test("1000 repeated approval callbacks publish once in the synthetic race",async()=>{
 const db=database(),t=telegram();
 await Promise.all(Array.from({length:1000},()=>handleWebhook(db,t.tg,c,callback())));
 assert.equal(t.count(),1);assert.equal(db.rows.sc_media_posts[0].status,"published");
});
test("large synthetic queue stays at 50 posts per request and retains legacy cap",async()=>{
 const {readQueue}=require("../api/media")._test;
 const posts=Array.from({length:10000},(_,i)=>({id:String(i),title:"Post "+i}));
 let selected=0;
 const db={from(){const q={select(){return q},eq(){return q},order(){return q},single:async()=>({data:{owner_chat_id:"secret",channel_id:"secret"}}),range:async(a,b)=>{selected=Math.max(selected,b-a+1);return{data:posts.slice(a,b+1)}},limit:async(n)=>({data:posts.slice(0,n)})};return q}};
 for(const page of ["0","50","199","200"]){const r=await readQueue(db,page);assert.ok(r.posts.length<=50);assert.equal(r.has_more,Number(page)<199);}
 assert.equal(selected,51);assert.equal((await readQueue(db)).posts.length,150);
});
test("1000 concurrent approvals run channel verification once before publication",async()=>{
 const db=database(),t=telegram();
 await Promise.all(Array.from({length:1000},()=>handleWebhook(db,t.tg,c,callback())));
 for(const name of ["getMe","getChat","getChatMember","editMessageReplyMarkup"])assert.equal(t.calls.filter(call=>call.method===name).length,1);
 assert.equal(t.count(),1);
});
test("failed verification does not post or consume approval; a later explicit retry can succeed",async()=>{
 const db=database(),t=telegram();let verified=0;
 const unavailable=async(method,b)=>{if(method==="getChat"){verified++;throw new Error("UNAVAILABLE")}return t.tg(method,b)};
 await handleWebhook(db,unavailable,c,callback());
 assert.equal(verified,1);assert.equal(db.rows.sc_media_posts[0].status,"pending");assert.equal(db.rows.sc_media_posts[0].revision,revision);assert.equal(t.count(),0);
 await handleWebhook(db,t.tg,c,callback());assert.equal(t.count(),1);
});
