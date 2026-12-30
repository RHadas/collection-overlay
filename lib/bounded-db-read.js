// Prevent read-only monitoring/control status from hanging a request. No retries;
// a late response is ignored even if a custom client ignores cancellation.
async function boundedRead(makeQuery,timeout=750){
 const controller=new AbortController();let timer;
 try{
  const query=makeQuery();
  const work=typeof query?.abortSignal==="function"?query.abortSignal(controller.signal):query;
  return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error("DATABASE_READ_TIMEOUT"))},timeout)})]);
 }finally{clearTimeout(timer)}
}
module.exports={boundedRead};
