"use strict";
// Local generated artifact format; never fetch or trust a file merely because
// it exists. Keep the existing JSON array format for compatibility.
const MAX_ROWS=500000,MAX_BYTES=64*1024*1024;
function validateRows(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>MAX_ROWS)throw new Error("STEAM_INDEX_NOT_READY");
 let previous=0;
 for(const row of rows){
  if(!Number.isSafeInteger(row?.appid)||row.appid<=previous||row.appid>4294967295||typeof row.name!=="string"||!row.name.trim()||row.name.length>200)throw new Error("STEAM_INDEX_NOT_READY");
  previous=row.appid;
 }
 return rows;
}
function parseIndex(input){
 if(typeof input!=="string"||Buffer.byteLength(input)>MAX_BYTES)throw new Error("STEAM_INDEX_NOT_READY");
 try{return validateRows(JSON.parse(input))}catch(_){throw new Error("STEAM_INDEX_NOT_READY")}
}
module.exports={MAX_ROWS,MAX_BYTES,validateRows,parseIndex};
