"use strict";
const crypto = require("node:crypto");
const CHANNEL = "@StreamerCollection";
const BOT = "StreamerCollectionMediaBot";
const MAX_TEXT = 3500;

function config(env = process.env) {
  // Only the dedicated media project may use the live bot; fail closed elsewhere.
  if (env.VERCEL_ENV !== "production" || env.VERCEL_PROJECT_PRODUCTION_URL !== "streamer-collection-media.vercel.app") return null;
  const token = env.TELEGRAM_BOT_TOKEN;
  const secret = env.MEDIA_CENTER_ADMIN_SECRET;
  if (!/^\d{5,20}:[A-Za-z0-9_-]{20,}$/.test(token || "") || typeof secret !== "string" ||
      secret.length < 32 || secret.length > 256 || env.TELEGRAM_CHANNEL_ID !== CHANNEL) return null;
  return { token, secret, channel: CHANNEL, deployment: env.VERCEL_PROJECT_PRODUCTION_URL };
}
function equal(a, b) {
  return typeof a === "string" && typeof b === "string" && a.length <= 512 &&
    crypto.timingSafeEqual(crypto.createHash("sha256").update(a).digest(), crypto.createHash("sha256").update(b).digest());
}
function webhookSecret(c) {
  return crypto.createHmac("sha256", c.secret).update("sc-media-webhook-v1|" + c.token).digest("hex");
}
function hash(value){return crypto.createHash("sha256").update(value).digest("hex")}
function cleanText(value) {
  if(typeof value !== "string") throw new Error("INVALID_TEXT");
  const t = value.trim();
  if(!t || t.length > MAX_TEXT || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(t)) throw new Error("INVALID_TEXT");
  // Deliberately conservative; not a substitute for an owner's review.
  if(/(?:https?:\/\/[^\s]*\.vercel\.app|https?:\/\/github\.com\/RHadas\/collection-overlay|\b(?:TELEGRAM_BOT_TOKEN|SESSION_SECRET|SUPABASE_SERVICE_ROLE_KEY|TWITCH_CLIENT_SECRET|MEDIA_CENTER_ADMIN_SECRET)\b|\b\d{5,20}:[A-Za-z0-9_-]{30,}\b)/i.test(t)) throw new Error("INTERNAL_DATA_BLOCKED");
  return t;
}
function privateSender(message) {
  if(message?.chat?.type !== "private" || !Number.isSafeInteger(message.from?.id) ||
     message.from.id <= 0 || message.chat.id !== message.from.id || message.from.is_bot) return null;
  return String(message.from.id);
}
function approvalData(action, id, revision) {
  // uuid (36) + 16 hex revision + 2 separators + 1 action = 55 bytes
  return action + ":" + id + ":" + revision;
}
function parseApproval(value) {
  if(typeof value !== "string") return null;
  const m = /^([ar]):([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}):([a-f0-9]{16})$/.exec(value);
  return m ? { action:m[1],id:m[2],revision:m[3] } : null;
}
// A short-lived, purpose-bound signature from the isolated database. It cannot
// authorize an admin action, a webhook callback, a different draft or a channel.
function verifyDispatch(secret, signature, body, time=Date.now()) {
  if(typeof secret!=="string"||! /^[a-f0-9]{64}$/.test(secret)||
     typeof signature!=="string"||! /^[a-f0-9]{64}$/.test(signature)||
     !body||typeof body!=="object"||Array.isArray(body)||
     Object.keys(body).sort().join(",")!=="id,issued_at,revision"||
     typeof body.id!=="string"||! /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.id)||
     typeof body.revision!=="string"||! /^[a-f0-9]{16}$/.test(body.revision)||
     !Number.isSafeInteger(body.issued_at))return false;
  const age=Math.floor(time/1000)-body.issued_at;
  if(age>300||age< -30)return false;
  const payload="sc-media-dispatch-v1|"+body.id+"|"+body.revision+"|"+body.issued_at;
  return equal(signature,crypto.createHmac("sha256",secret).update(payload,"utf8").digest("hex"));
}
function makeTelegram(c, fetchImpl=fetch) {
  return async(method, body={})=>{
    if(!/^(getMe|getChat|getChatMember|getWebhookInfo|setWebhook|sendMessage|sendPhoto|answerCallbackQuery|editMessageReplyMarkup)$/.test(method)) throw new Error("INVALID_TELEGRAM_METHOD");
    let r, json;
    try {
      r=await fetchImpl("https://api.telegram.org/bot"+c.token+"/"+method,{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
        redirect:"error",signal:AbortSignal.timeout(12000)
      });
      json=await r.json();
    } catch { throw new Error("TELEGRAM_UNCERTAIN"); }
    // A gateway/server error or malformed success does not prove that a send
    // failed. The caller must not reset a pending draft and auto-retry it.
    if(!r.ok||json?.ok!==true){
      if(Number.isInteger(r.status)&&r.status>=400&&r.status<500&&r.status!==408&&r.status!==429&&json?.ok===false&&json.error_code===r.status)throw new Error("TELEGRAM_REJECTED");
      throw new Error("TELEGRAM_UNCERTAIN");
    }
    return json.result;
  };
}
async function verifyBot(tg,c){
  const [me,chat]=await Promise.all([tg("getMe"),tg("getChat",{chat_id:c.channel})]);
  if(me?.username?.toLowerCase()!==BOT.toLowerCase()||!Number.isSafeInteger(me.id))throw new Error("WRONG_BOT");
  if(chat?.type!=="channel"||chat.username?.toLowerCase()!==CHANNEL.slice(1).toLowerCase()||!Number.isSafeInteger(chat.id)||chat.id>=0)throw new Error("WRONG_CHANNEL");
  const member=await tg("getChatMember",{chat_id:chat.id,user_id:me.id});
  if(member?.status!=="administrator"||member.can_post_messages!==true)throw new Error("BOT_NOT_ADMIN");
  return {channelId:String(chat.id),bot:me.username};
}
function webhookUrl(c){
  if(c.deployment!=="streamer-collection-media.vercel.app")throw new Error("INVALID_MEDIA_HOST");
  return "https://"+c.deployment+"/api/media?webhook=1";
}
module.exports={config,equal,hash,webhookSecret,webhookUrl,cleanText,privateSender,approvalData,parseApproval,verifyDispatch,makeTelegram,verifyBot};
