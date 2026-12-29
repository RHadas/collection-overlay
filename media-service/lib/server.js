"use strict";
const {createClient}=require("@supabase/supabase-js");
const crypto=require("node:crypto");
let cachedDb=null,cachedKey=null;
function getSupabase(){
 const url=process.env.MEDIA_SUPABASE_URL,key=process.env.MEDIA_SUPABASE_SECRET_KEY;
 // Fixed media-only project. Never allow a fallback to the Twitch database.
 if(url!=="https://npdgmelpfwgghqkofqev.supabase.co"||!key)throw new Error("MEDIA_DB_CONFIG_MISSING");
 if(cachedDb&&cachedKey===key)return cachedDb;
 cachedDb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});cachedKey=key;return cachedDb;
}
function send(res,status,body){res.status(status).setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");return res.end(JSON.stringify(body))}
function method(req,res,allowed){if(!allowed.includes(req.method)){res.setHeader("Allow",allowed.join(", "));send(res,405,{error:"METHOD_NOT_ALLOWED"});return false;}return true;}
function requireSameOrigin(req,res){
 if(req.headers.origin!=="https://streamer-collection-media.vercel.app"||req.headers.host!=="streamer-collection-media.vercel.app"){
  send(res,403,{error:"ORIGIN_NOT_ALLOWED"});return false;
 }
 return true;
}
async function checkRateLimit(req,res,db,scope,limit,windowSeconds){
 const ip=String(req.headers["x-vercel-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim().slice(0,128);
 const key=crypto.createHmac("sha256",process.env.MEDIA_CENTER_ADMIN_SECRET).update(scope+"|"+ip).digest("hex");
 const {data,error}=await db.rpc("sc_media_consume_rate_limit",{p_key:key,p_limit:limit,p_window:windowSeconds});
 if(error||typeof data!=="boolean"){send(res,503,{error:"RATE_LIMIT_UNAVAILABLE"});return false;}
 if(!data){res.setHeader("Retry-After",String(windowSeconds));send(res,429,{error:"RATE_LIMIT_EXCEEDED"});return false;}
 return true;
}
module.exports={getSupabase,send,method,requireSameOrigin,checkRateLimit};
