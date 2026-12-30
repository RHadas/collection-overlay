"use strict";
// One bounded run, explicitly authorized in the isolated PR job. Do not feed
// production API keys. Only audited fixed probes, never arbitrary queries/URLs.
const {smoke}=require("./live-catalog-smoke.cjs");
const SOURCES=["rawg","igdb","steam","tmdb","omdb"];
async function main(){
 if(process.env.SC_TEST_LIVE_CATALOG!=="yes"){console.log(JSON.stringify({status:"not_authorized"}));process.exitCode=2;return}
 const results=[];
 for(const source of SOURCES){
  let requests=0;
  const fetch=async(url,options)=>{
   if(requests>=4)throw new Error("PROVIDER_PROBE_BUDGET_EXHAUSTED");
   requests++;
   return global.fetch(url,options);
  };
  for(const name of [source,source+"-search"]){
   const r=await smoke(name,process.env,fetch);results.push(r);console.log(JSON.stringify(r));
  }
 }
 const passed=results.filter(r=>r.status==="pass").length;
 const blocked=results.filter(r=>r.status==="missing_test_credential").length;
 const failed=results.length-passed-blocked;
 console.log(JSON.stringify({passed,blocked,failed,ready:passed===SOURCES.length*2}));
 // The live job may not be green when a required contract has not been tested.
 if(blocked||failed)process.exitCode=1;
}
main().catch(()=>{console.error("Live contract suite failed");process.exitCode=1});
