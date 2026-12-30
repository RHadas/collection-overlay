// Explicit owner-only, read-only snapshot. No titles, post IDs, chat IDs,
// external operations or automatic recovery of uncertain deliveries.
const STUCK_MS=5*60*1000;
async function readQueueHealth(db,now=Date.now(),timeout=1000){
 const controller=new AbortController();let timer;
 try{
  const count=()=>db.from("sc_media_posts").select("id",{count:"exact",head:true});
  const queries=[
   count().eq("status","uncertain"),
   count().eq("status","sending").lt("updated_at",new Date(now-STUCK_MS).toISOString()),
   count().eq("status","draft").eq("release_only",false).lte("review_after",new Date(now).toISOString())
  ];
  const rows=await Promise.race([Promise.all(queries.map(q=>typeof q.abortSignal==="function"?q.abortSignal(controller.signal):q)),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error("QUEUE_HEALTH_TIMEOUT"))},timeout)})]);
  if(rows.some(r=>r.error||!Number.isSafeInteger(r.count)||r.count<0))return {ready:false};
  const [uncertain,stuck_sending,due_review]=rows.map(r=>r.count);
  return {ready:true,uncertain,stuck_sending,due_review,manual_review_required:uncertain>0||stuck_sending>0};
 }catch{return {ready:false}}finally{clearTimeout(timer)}
}
module.exports={readQueueHealth};
