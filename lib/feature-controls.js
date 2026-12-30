// Runtime switches can only disable providers; environment/license gates remain mandatory.
const {boundedRead}=require("./bounded-db-read");
const {enabled}=require("./catalog-providers");
const FLAGS=Object.freeze({catalog_v2:"CATALOG_V2_ENABLED",igdb:"IGDB_ENABLED",steam:"STEAM_CATALOG_ENABLED",omdb:"OMDB_ENABLED",wikidata:"WIKIDATA_ENABLED"});
const names=Object.keys(FLAGS);
function validFlags(flags){
 return !!flags&&typeof flags==="object"&&!Array.isArray(flags)&&Object.keys(flags).length===names.length&&names.every(k=>Object.hasOwn(flags,k)&&typeof flags[k]==="boolean");
}
async function inspectControls(db,env=process.env){
 const available=new Set([...enabled("game",env),...enabled("movie",env)]);
 const runtime=env.CATALOG_RUNTIME_CONTROLS==="true";
 if(env.CATALOG_V2_ENABLED==="true")available.add("catalog_v2");
 let row=null;
 if(runtime){
   try{
     const r=await boundedRead(()=>db.from("sc_catalog_controls").select("enabled,revision,updated_at").eq("id",1).maybeSingle());
     if(!r.error&&r.data&&Number.isSafeInteger(r.data.revision)&&r.data.revision>=0&&r.data.revision<2147483647&&validFlags(r.data.enabled))row=r.data;
   }catch(_){}
 }
 const master=!runtime||row?.enabled.catalog_v2===true;
 return {runtime,ready:!!row,revision:row?.revision??null,providers:names.map(name=>({name,available:available.has(name),requested:runtime?row?.enabled[name]===true:available.has(name),enabled:available.has(name)&&(!runtime||row?.enabled[name]===true)&&(name==="catalog_v2"||master)}))};
}
async function effectiveEnv(db,env=process.env){
 if(env.CATALOG_RUNTIME_CONTROLS!=="true")return env;
 const state=await inspectControls(db,env),effective={...env};
 for(const p of state.providers)if(!p.enabled)effective[FLAGS[p.name]]="false";
 return effective;
}
async function setControl(db,body,actor,env=process.env){
 if(!Object.hasOwn(FLAGS,body.name)||typeof body.enabled!=="boolean"||!Number.isSafeInteger(body.revision)||(body.revision<0||body.revision>=2147483647))return {status:400,error:"INVALID_FEATURE_CONTROL"};
 const state=await inspectControls(db,env);
 if(!state.ready)return {status:503,error:"FEATURE_CONTROLS_NOT_READY"};
 if(state.revision!==body.revision)return {status:409,error:"FEATURE_CONTROL_CONFLICT"};
 if(body.enabled&&!state.providers.find(p=>p.name===body.name).available)return {status:409,error:"PROVIDER_NOT_CONFIGURED"};
 const flags=Object.fromEntries(state.providers.map(p=>[p.name,p.requested]));flags[body.name]=body.enabled;
 const result=await db.from("sc_catalog_controls").update({enabled:flags,revision:body.revision+1,updated_at:new Date().toISOString(),updated_by:actor}).eq("id",1).eq("revision",body.revision).select("revision").maybeSingle();
 if(result.error)return {status:500,error:"DATABASE_ERROR"};
 if(!result.data)return {status:409,error:"FEATURE_CONTROL_CONFLICT"};
 return {status:200,state:await inspectControls(db,env)};
}
module.exports={inspectControls,effectiveEnv,setControl,validFlags};
