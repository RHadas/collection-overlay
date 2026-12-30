// Stable, bounded paging: PostgREST may enforce a row cap smaller than the
// requested range. Ask for the exact total on the first request only, and use
// received lengths as offsets, never assume that a short page is the last one.
async function readPages(makeQuery,{pageSize=500,maxRows=10000}={}){
 const fail=code=>({data:null,error:new Error(code)});
 if(!Number.isSafeInteger(pageSize)||pageSize<1||!Number.isSafeInteger(maxRows)||maxRows<0)return fail("INVALID_PAGE_LIMIT");
 const data=[];let total=null;
 for(let page=0;page<128;page++){
   const offset=data.length;
   const response=await makeQuery(page===0?{count:"exact"}:{}).range(offset,offset+pageSize-1);
   if(response.error)return {data:null,error:response.error};
   if(!Array.isArray(response.data)||response.data.length>pageSize)return fail("INVALID_PAGE");
   if(page===0&&Number.isSafeInteger(response.count)&&response.count>=0)total=response.count;
   if(total!==null&&total>maxRows)return fail("COLLECTION_LIMIT_EXCEEDED");
   data.push(...response.data);
   if(data.length>maxRows)return fail("COLLECTION_LIMIT_EXCEEDED");
   if(total!==null){
     if(data.length===total)return {data,error:null};
     if(data.length>total||!response.data.length)return fail("COLLECTION_CHANGED_DURING_READ");
   }else if(!response.data.length)return {data,error:null};
   // A missing count still gets bounded, exhaustive paging to avoid data loss.
 }
 return fail("COLLECTION_PAGE_LIMIT_EXCEEDED");
}
module.exports={readPages};
