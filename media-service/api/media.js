"use strict";
const crypto=require("node:crypto");
const server=require("../lib/server");
const media=require("../lib/media-telegram");
const seed=require("../lib/media-drafts");
const {readQueueHealth}=require("../lib/media-queue-health");
const {send,method,requireSameOrigin,checkRateLimit}=server;
const settings="sc_media_settings", posts="sc_media_posts";
const publicFields="id,title,body,photo_file_id,revision,status,release_only,release_confirmed,telegram_message_id,published_at,created_at,updated_at,seed_key,review_after";
const rev=()=>crypto.randomBytes(8).toString("hex");
const now=()=>new Date().toISOString();
const validId=id=>typeof id==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
function result(r){if(r.error)throw new Error(r.error.code==="23505"?"DUPLICATE_POST":"DATABASE_ERROR");return r.data}
async function loadSettings(db){const s=result(await db.from(settings).select("*").eq("id",1).single());if(!s)throw new Error("DATABASE_ERROR");return s}
function validQueuePage(page){return page===undefined||typeof page==="string"&&/^\d{1,3}$/.test(page)&&Number(page)<=200;}
async function readQueue(db,page){
 if(!validQueuePage(page))throw new Error("INVALID_PAGE");
 const paging=page!==undefined,n=paging?Number(page):0,size=paging?50:150;
 const query=db.from(posts).select(publicFields).order("created_at",{ascending:!paging}).order("id",{ascending:!paging});
 const [s,rows]=await Promise.all([loadSettings(db),paging?query.range(n*size,n*size+size):query.limit(size)]);
 const data=result(rows);
 return {paired:!!s.owner_chat_id,connected:!!s.channel_id,posts:paging?data.slice(0,size):data,...(paging?{page:n,has_more:data.length>size}: {})};
}
function photoId(v){if(v===null||v===undefined||v==="")return null;if(typeof v!=="string"||!/^[-_A-Za-z0-9]{10,512}$/.test(v))throw new Error("INVALID_PHOTO");return v}
function draftValues(b){
 const title=typeof b.title==="string"?b.title.trim():"";
 if(!title||title.length>120)throw new Error("INVALID_TITLE");
 const body=media.cleanText(b.body), photo=photoId(b.photo_file_id);
 if(photo&&body.length>1024)throw new Error("PHOTO_CAPTION_TOO_LONG");
 return {title,body,photo_file_id:photo,fingerprint:media.hash(body),revision:rev()};
}
async function change(db,id,revision,from,values){
 return result(await db.from(posts).update({...values,updated_at:now()}).eq("id",id).eq("revision",revision).eq("status",from).select(publicFields).maybeSingle());
}
async function telegramPost(tg,chatId,post,markup){
 const extra=markup?{reply_markup:markup}:{};
 return post.photo_file_id?tg("sendPhoto",{chat_id:chatId,photo:post.photo_file_id,caption:post.body,...extra}):
 tg("sendMessage",{chat_id:chatId,text:post.body,link_preview_options:{is_disabled:true},...extra});
}
async function privateNotice(tg,s,text){if(s.owner_chat_id)await tg("sendMessage",{chat_id:s.owner_chat_id,text});}
async function requestReview(db,tg,s,p,confirmed=false){
 if(!s.owner_chat_id||!s.channel_id)throw new Error("PAIR_REQUIRED");
 if(p.release_only&&!confirmed)throw new Error("RELEASE_NOT_CONFIRMED");
 media.cleanText(p.body);
 const pending=await change(db,p.id,p.revision,p.status,{status:"pending",release_confirmed:p.release_only&&confirmed,revision:rev(),review_after:null});
 if(!pending)throw new Error("STALE_POST");
 try{
   const sent=await telegramPost(tg,s.owner_chat_id,pending,{inline_keyboard:[[
     {text:"✓ Опубликовать",callback_data:media.approvalData("a",pending.id,pending.revision)},
     {text:"✕ Отклонить",callback_data:media.approvalData("r",pending.id,pending.revision)}
   ]]});
   if(!Number.isSafeInteger(sent?.message_id)||String(sent.chat?.id)!==s.owner_chat_id)throw new Error("TELEGRAM_UNCERTAIN");
 }catch(e){
   // Only a definitive Telegram rejection is safe to restore. A network timeout
   // may already have delivered the preview, so leave it pending, never auto-retry.
   if(e.message==="TELEGRAM_REJECTED"){
     try{await change(db,pending.id,pending.revision,"pending",{status:p.status,release_confirmed:p.release_confirmed===true,revision:p.status==="pending"?p.revision:rev(),review_after:p.review_after||null})}catch{}
   }
   throw e;
 }
 return pending;
}
async function notifyDue(db,tg){
 const s=await loadSettings(db);
 if(!s.owner_chat_id||!s.channel_id)return false;
 const rows=result(await db.from(posts).select(publicFields).eq("status","draft").eq("release_only",false).lte("review_after",now()).order("review_after",{ascending:true}).limit(1));
 if(!rows?.length)return false;
 await requestReview(db,tg,s,rows[0]);return true;
}
async function dispatchDraft(db,tg,b){
 const s=await loadSettings(db);
 if(!s.owner_chat_id||!s.channel_id)throw new Error("PAIR_REQUIRED");
 const post=result(await db.from(posts).select(publicFields).eq("id",b.id).eq("revision",b.revision).eq("status","draft").maybeSingle());
 if(!post)throw new Error("STALE_POST");
 // Explicit launch approval remains exclusively in the password-protected UI.
 // The dispatch signature is only valid for a non-release draft.
 if(post.release_only||post.release_confirmed)throw new Error("RELEASE_NOT_CONFIRMED");
 if(post.photo_file_id&&post.body.length>1024)throw new Error("PHOTO_CAPTION_TOO_LONG");
 const pending=await requestReview(db,tg,s,post,false);
 return {ok:true,status:pending.status,delivery:"owner"};
}
async function handleWebhook(db,tg,c,update){
 const s=await loadSettings(db);
 const msg=update?.message, sender=media.privateSender(msg);
 if(sender){
   const code=/^\/start\s+([A-Za-z0-9_-]{32})$/.exec(msg.text||"");
   if(code&&!s.owner_chat_id&&s.pair_hash&&Date.parse(s.pair_expires_at)>Date.now()&&media.equal(media.hash(code[1]),s.pair_hash)){
     const bound=result(await db.from(settings).update({owner_chat_id:sender,pair_hash:null,pair_expires_at:null}).eq("id",1).is("owner_chat_id",null).eq("pair_hash",s.pair_hash).gt("pair_expires_at",now()).select("id").maybeSingle());
     if(bound) await tg("sendMessage",{chat_id:sender,text:"SC // Media Center\nВладелец привязан. Посты будут публиковаться только после вашего подтверждения."});
     return;
   }
   if(sender!==s.owner_chat_id)return;
   if(Array.isArray(msg.photo)&&msg.photo.length){
     const f=photoId(msg.photo.at(-1)?.file_id);
     if(f)await tg("sendMessage",{chat_id:sender,text:"SC // Фото получено. Вставьте этот идентификатор в поле «Фото из бота» при редактировании черновика:\n"+f});
   }else if(/^\/start(?:\s|$)/.test(msg.text||"")){
     await privateNotice(tg,s,"SC // Media Center\nВы подключены. Новые черновики придут сюда с кнопками подтверждения. Для изображения отправьте фото в этот чат.");
   }
   return;
 }
 const cb=update?.callback_query;
 if(!cb||!s.owner_chat_id||cb.from?.is_bot||String(cb.from?.id)!==s.owner_chat_id||
    cb.message?.chat?.type!=="private"||String(cb.message.chat.id)!==s.owner_chat_id)return;
 const request=media.parseApproval(cb.data);
 if(!request||typeof cb.id!=="string")return;
 const ack=async text=>{try{await tg("answerCallbackQuery",{callback_query_id:cb.id,text})}catch{}};
 const hide=async()=>{try{await tg("editMessageReplyMarkup",{chat_id:s.owner_chat_id,message_id:cb.message.message_id,reply_markup:{inline_keyboard:[]}})}catch{}};
 if(request.action==="r"){
   const p=await change(db,request.id,request.revision,"pending",{status:"rejected",revision:rev()});
   await ack(p?"Отклонено":"Этот черновик уже обработан");if(p)await hide();return;
 }
 const original=result(await db.from(posts).select(publicFields).eq("id",request.id).eq("revision",request.revision).eq("status","pending").maybeSingle());
 if(!original||original.release_only&&!original.release_confirmed||!s.channel_id){await ack("Публикация недоступна");return;}
 // Win the conditional claim before calling Telegram verification. Duplicate
 // callbacks cannot produce a stampede of getMe/getChat/getChatMember.
 media.cleanText(original.body);
 const claimed=await change(db,request.id,request.revision,"pending",{status:"sending"});
 if(!claimed){await ack("Этот черновик уже обработан");return;}
 try{
   const verified=await media.verifyBot(tg,c);
   if(verified.channelId!==s.channel_id)throw new Error("CHANNEL_CHANGED");
 }catch{
   // No send was attempted. Restore the same approval revision if possible.
   // If the DB is unavailable, the sending state prevents automatic reposts.
   try{await change(db,claimed.id,claimed.revision,"sending",{status:"pending"})}catch{}
   await ack("Проверка канала не пройдена. Публикация остановлена.");return;
 }
 await ack("Публикуем…");await hide();
 try{
   const sent=await telegramPost(tg,s.channel_id,claimed);
   if(!Number.isSafeInteger(sent?.message_id)||String(sent.chat?.id)!==s.channel_id)throw new Error("TELEGRAM_UNCERTAIN");
   const saved=await change(db,claimed.id,claimed.revision,"sending",{status:"published",telegram_message_id:sent.message_id,published_at:now()});
   if(!saved)throw new Error("DATABASE_ERROR");
   try{await privateNotice(tg,s,"Опубликовано: "+claimed.title+"\nhttps://t.me/StreamerCollection/"+sent.message_id)}catch{}
 }catch{
   // A timeout may mean Telegram accepted the message. Never retry automatically.
   try{await change(db,claimed.id,claimed.revision,"sending",{status:"uncertain"})}catch{}
   try{await privateNotice(tg,s,"Не удалось подтвердить результат: "+claimed.title+". Проверьте канал вручную. Автоповтор заблокирован.")}catch{}
 }
}
const clientErrors=new Set(["INVALID_TEXT","INTERNAL_DATA_BLOCKED","INVALID_TITLE","INVALID_PHOTO","PHOTO_CAPTION_TOO_LONG","DUPLICATE_POST","INVALID_ACTION","STALE_POST","RELEASE_NOT_CONFIRMED","PAIR_REQUIRED","WRONG_BOT","WRONG_CHANNEL","BOT_NOT_ADMIN","CHANNEL_CHANGED","ALREADY_PAIRED","INVALID_MEDIA_HOST"]);
module.exports=async function handler(req,res){
 const c=media.config();
 if(req.headers.host!=="streamer-collection-media.vercel.app"&&!(req.query?.cron==="1"&&req.headers.host===process.env.VERCEL_URL))return send(res,404,{error:"MEDIA_DISABLED"});
 if(!c)return send(res,404,{error:"MEDIA_DISABLED"});
 const tg=media.makeTelegram(c);
 if(req.query?.dispatch==="1"){
   if(!method(req,res,["POST"]))return;
   if(req.headers.host!=="streamer-collection-media.vercel.app"||req.query.cron!==undefined||req.query.webhook!==undefined||
      !media.verifyDispatch(process.env.MEDIA_DISPATCH_SIGNING_KEY,req.headers["x-sc-dispatch-signature"],req.body))return send(res,403,{error:"FORBIDDEN"});
   try{return send(res,200,await dispatchDraft(server.getSupabase(),tg,req.body));}
   catch(e){
     const safeCodes=["PAIR_REQUIRED","STALE_POST","RELEASE_NOT_CONFIRMED","INVALID_TEXT","INTERNAL_DATA_BLOCKED","PHOTO_CAPTION_TOO_LONG","TELEGRAM_REJECTED","TELEGRAM_UNCERTAIN","DATABASE_ERROR"];
     const code=safeCodes.includes(e.message)?e.message:"DISPATCH_UNAVAILABLE";
     return send(res,["PAIR_REQUIRED","STALE_POST","RELEASE_NOT_CONFIRMED","INVALID_TEXT","INTERNAL_DATA_BLOCKED","PHOTO_CAPTION_TOO_LONG"].includes(code)?409:503,{error:code});
   }
 }
 if(req.query?.cron==="1"){
   if(!method(req,res,["GET"]))return;
   const secret=process.env.CRON_SECRET;
   if(!secret||secret.length<32||!media.equal(req.headers.authorization,"Bearer "+secret))return send(res,403,{error:"FORBIDDEN"});
   try{return send(res,200,{notified:await notifyDue(server.getSupabase(),tg)});}
   catch{return send(res,503,{error:"REVIEW_QUEUE_UNAVAILABLE"});}
 }
 if(req.query?.webhook==="1"){
   if(!method(req,res,["POST"]))return;
   if(!media.equal(req.headers["x-telegram-bot-api-secret-token"],media.webhookSecret(c)))return send(res,403,{error:"FORBIDDEN"});
   try{await handleWebhook(server.getSupabase(),tg,c,req.body);return send(res,200,{ok:true});}
   catch{return send(res,503,{error:"WEBHOOK_TEMPORARY_ERROR"});}
 }
 if(!method(req,res,["GET","POST"]))return;
 if(req.method==="POST"&&!requireSameOrigin(req,res))return;
 let db;
 try{
   db=server.getSupabase();
   if(!(await checkRateLimit(req,res,db,"media_center",40,60)))return;
   if(!media.equal(req.headers.authorization,"Bearer "+c.secret))return send(res,401,{error:"MEDIA_AUTH_REQUIRED"});
   if(req.method==="GET"){
     if(req.query?.health==="1"){
       const report=await readQueueHealth(db);
       return send(res,report.ready?200:503,report);
     }
     const page=req.query?.page;
     if(!validQueuePage(page))return send(res,400,{error:"INVALID_PAGE"});
     return send(res,200,await readQueue(db,page));
   }
   const s=await loadSettings(db);
   const b=req.body;
   if(!b||typeof b!=="object"||Array.isArray(b))throw new Error("INVALID_ACTION");
   if(b.action==="setup"){
     const v=await media.verifyBot(tg,c);
     if(s.channel_id&&s.channel_id!==v.channelId)throw new Error("CHANNEL_CHANGED");
     const url=media.webhookUrl(c);
     await tg("setWebhook",{url,secret_token:media.webhookSecret(c),allowed_updates:["message","callback_query"],max_connections:2,drop_pending_updates:false});
     const info=await tg("getWebhookInfo");
     if(info.url!==url)throw new Error("TELEGRAM_UNCERTAIN");
     result(await db.from(settings).update({channel_id:v.channelId}).eq("id",1));
     return send(res,200,{ok:true,bot:v.bot,webhookConfigured:true});
   }
   if(b.action==="pair"){
     if(s.owner_chat_id)throw new Error("ALREADY_PAIRED");
     if(!s.channel_id)throw new Error("PAIR_REQUIRED");
     const code=crypto.randomBytes(24).toString("base64url");
     const r=result(await db.from(settings).update({pair_hash:media.hash(code),pair_expires_at:new Date(Date.now()+600000).toISOString()}).eq("id",1).is("owner_chat_id",null).select("id").maybeSingle());
     if(!r)throw new Error("ALREADY_PAIRED");
     return send(res,200,{command:"/start "+code,expiresIn:600});
   }
   if(b.action==="seed"){
     const rows=seed.map(d=>({...d,...draftValues(d)}));
     // Seed once, retain any edits and publication history.
     result(await db.from(posts).upsert(rows,{onConflict:"seed_key",ignoreDuplicates:true}));
     return send(res,200,{ok:true});
   }
   if(b.action==="create"){
     const p=result(await db.from(posts).insert({...draftValues(b),release_only:b.release_only===true}).select(publicFields).single());
     return send(res,200,{post:p});
   }
   if(!validId(b.id)||typeof b.revision!=="string"||!(/^[a-f0-9]{16}$/).test(b.revision))throw new Error("INVALID_ACTION");
   const p=result(await db.from(posts).select(publicFields).eq("id",b.id).eq("revision",b.revision).maybeSingle());
   if(!p)throw new Error("STALE_POST");
   if(b.action==="edit"&&["draft","rejected","pending"].includes(p.status)){
     const edited=await change(db,p.id,p.revision,p.status,{...draftValues(b),status:"draft",release_confirmed:false,review_after:null,release_only:p.release_only||b.release_only===true});
     if(!edited)throw new Error("STALE_POST");
     return send(res,200,{post:edited});
   }
   if(b.action==="request"&&["draft","pending","rejected"].includes(p.status)){
     const pending=await requestReview(db,tg,s,p,b.release_confirmed===true);
     return send(res,200,{ok:true,post:pending});
   }
   throw new Error("INVALID_ACTION");
 }catch(e){
   const error=clientErrors.has(e.message)?e.message:["TELEGRAM_REJECTED","TELEGRAM_UNCERTAIN","DATABASE_ERROR"].includes(e.message)?e.message:"MEDIA_UNAVAILABLE";
   return send(res,clientErrors.has(error)?400:503,{error});
 }
};
module.exports._test={readQueue,validQueuePage,handleWebhook,change,draftValues,telegramPost,requestReview,notifyDue,dispatchDraft};
