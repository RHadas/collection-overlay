const test=require("node:test");
const assert=require("node:assert/strict");
const {provisionReviewers,REVIEW_LOGINS}=require("../lib/twitch-reviewers");
const crypto=require("node:crypto");
const server=require("../lib/server");
const twitch=require("../lib/twitch-moderators");
const owner=server.OWNER_ID;
const fakeIds=["90001","90002"];
const profile=async login=>({id:fakeIds[REVIEW_LOGINS.indexOf(login)],login,display_name:login});
function fixture(initial=[]){
  let rows=initial.map(x=>({...x})),writes=0;
  const db={
    async rpc(){return {data:true,error:null}},
    from(table){
      assert.equal(table,"streamers");
      return {
        async upsert(values,opts){writes++;assert.deepEqual(opts,{onConflict:"twitch_user_id",ignoreDuplicates:true});for(const v of values)if(!rows.some(x=>x.twitch_user_id===v.twitch_user_id))rows.push({...v});return {error:null}},
        select(){return this},
        eq(key,value){this.filter=[key,value];return this},
        async maybeSingle(){return {data:rows.find(x=>x[this.filter[0]]===this.filter[1])||null,error:null}},
        async in(key,values){return {data:rows.filter(x=>values.includes(x[key])),error:null}}
      };
    }
  };
  return {db,rows, get writes(){return writes}};
}
test("official reviewers resolve both Twitch identities before provisioning ordinary scoped streamer rows",async()=>{
 const f=fixture([{twitch_user_id:"123",access_status:"pending",account_role:"streamer"}]);
 let requested=[];
 const result=await provisionReviewers(f.db,owner,async login=>{requested.push(login);return profile(login)});
 assert.deepEqual(requested,["qa_moderation","qa_moderation3"]);
 assert.deepEqual(result.map(x=>[x.twitch_user_id,x.account_role,x.access_status]),fakeIds.map(id=>[id,"streamer","approved"]));
 assert.equal(f.rows[0].access_status,"pending");assert.equal(f.writes,1);
});
test("provisioning is idempotent and preserves suspended, revoked, rejected, and pending accounts",async()=>{
 for(const access_status of ["suspended","revoked","rejected","pending"]){
  const f=fixture([{twitch_user_id:fakeIds[0],twitch_login:REVIEW_LOGINS[0],account_role:"streamer",access_status}]);
  await provisionReviewers(f.db,owner,profile);await provisionReviewers(f.db,owner,profile);
  assert.equal(f.rows.length,2);assert.equal(f.rows[0].access_status,access_status);
 }
});
test("unverified account, duplicate ID, owner ID and Helix outage fail before any write",async()=>{
 const f=fixture();
 for(const resolver of [
  async login=>({...await profile(login),login:"wrong"}),
  async login=>({...await profile(login),id:owner}),
  async login=>({...await profile(login),id:"90001"}),
  async login=>({...await profile(login),id:"invalid"}),
  async login=>{if(login===REVIEW_LOGINS[1])throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");return profile(login)}
 ])await assert.rejects(provisionReviewers(f.db,owner,resolver));
 assert.equal(f.writes,0);assert.equal(f.rows.length,0);
});
test("review provisioning endpoint is unavailable to unauthenticated, non-owner and cross-origin callers",async()=>{
 const f=fixture([{twitch_user_id:owner,account_role:"owner",access_status:"approved"},{twitch_user_id:"123",account_role:"streamer",access_status:"approved"}]);
 process.env.SESSION_SECRET="reviewer-test-session-secret-32-characters";
 server.getSupabase=()=>f.db;
 const handler=require("../api/admin");
 const sign=sub=>{if(!sub)return "";const v=Buffer.from(JSON.stringify({sid:"a".repeat(43),sub,login:"tester",exp:Math.floor(Date.now()/1000)+60})).toString("base64url");return "__Host-sc_session="+v+"."+crypto.createHmac("sha256",process.env.SESSION_SECRET).update(v).digest("base64url")};
 for(const [sub,origin,expected] of [[null,"https://sc.example",401],["123","https://sc.example",403],[owner,"https://evil.example",403]]){
  const res={code:200,status(c){this.code=c;return this},setHeader(){},end(b){this.body=b}};
  await handler({method:"POST",query:{},body:{action:"provision_twitch_reviewers",login:"evil",account_role:"owner"},headers:{cookie:sign(sub),origin,host:"sc.example"}},res);
  assert.equal(res.code,expected);
 }
 assert.equal(f.writes,0);
});
test("owner can provision only official reviewer IDs; forged account fields are ignored",async()=>{
 const f=fixture([{twitch_user_id:owner,account_role:"owner",access_status:"approved"},{twitch_user_id:"123",account_role:"streamer",access_status:"pending"}]);
 process.env.SESSION_SECRET="reviewer-test-session-secret-32-characters";
 server.getSupabase=()=>f.db;
 const moduleRef=require("../lib/twitch-reviewers"),original=moduleRef.provisionReviewers;
 moduleRef.provisionReviewers=(db,id)=>original(db,id,profile);
 try{
  const v=Buffer.from(JSON.stringify({sid:"a".repeat(43),sub:owner,login:"tester",exp:Math.floor(Date.now()/1000)+60})).toString("base64url");
  const cookie="__Host-sc_session="+v+"."+crypto.createHmac("sha256",process.env.SESSION_SECRET).update(v).digest("base64url");
  const res={code:200,status(c){this.code=c;return this},setHeader(){},end(b){this.body=JSON.parse(b)}};
  await require("../api/admin")({method:"POST",query:{},body:{action:"provision_twitch_reviewers",login:"evil",twitch_user_id:"123",account_role:"owner"},headers:{cookie,origin:"https://sc.example",host:"sc.example"}},res);
  assert.equal(res.code,200);assert.deepEqual(res.body.reviewers.map(x=>x.twitch_user_id),fakeIds);
  assert.equal(f.rows.find(x=>x.twitch_user_id==="123").access_status,"pending");
  assert.ok(f.rows.filter(x=>fakeIds.includes(x.twitch_user_id)).every(x=>x.account_role==="streamer"));
 }finally{moduleRef.provisionReviewers=original}
});
