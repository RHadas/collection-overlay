// Stable, bounded paging: PostgREST otherwise silently truncates large collections.
async function readPages(makeQuery,{pageSize=500,maxRows=10000}={}){
 const data=[];
 for(let offset=0;offset<=maxRows;offset+=pageSize){
   const query=makeQuery();
   const response=await query.range(offset,offset+pageSize-1);
   if(response.error)return {data:null,error:response.error};
   if(!Array.isArray(response.data))return {data:null,error:new Error("INVALID_PAGE")};
   data.push(...response.data);
   if(data.length>maxRows)return {data:null,error:new Error("COLLECTION_LIMIT_EXCEEDED")};
   if(response.data.length<pageSize)return {data,error:null};
 }
 return {data:null,error:new Error("COLLECTION_LIMIT_EXCEEDED")};
}
module.exports={readPages};
