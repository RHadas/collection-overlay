const test=require("node:test"),assert=require("node:assert/strict");
const {readQueueHealth}=require("../lib/media-queue-health");
const now=Date.parse("2026-12-30T12:00:00Z");
test("owner queue diagnostic counts only and detects uncertain/stale deliveries without modifying or publishing",async()=>{
 const matches=[];
 const db={from(name){assert.equal(name,"sc_media_posts");const filters=[];matches.push(filters);
  const q={select(fields,opts){assert.equal(fields,"id");assert.deepEqual(opts,{count:"exact",head:true});return q},
   eq(k,v){filters.push([k,"eq",v]);return q},lt(k,v){filters.push([k,"lt",v]);return q},lte(k,v){filters.push([k,"lte",v]);return q},
   abortSignal(){return Promise.resolve({count:filters[0][2]==="uncertain"?2:filters[0][2]==="sending"?1:4})}};
  return q;
 }};
 assert.deepEqual(await readQueueHealth(db,now),{ready:true,uncertain:2,stuck_sending:1,due_review:4,manual_review_required:true});
 assert.deepEqual(matches,[[["status","eq","uncertain"]],[["status","eq","sending"],["updated_at","lt","2026-12-30T11:55:00.000Z"]],[["status","eq","draft"],["release_only","eq",false],["review_after","lte","2026-12-30T12:00:00.000Z"]]]);
});
test("queue monitoring fails closed and never leaks provider errors",async()=>{
 const db={from(){const q={select(){return q},eq(){return q},lt(){return q},lte(){return q},abortSignal(){return new Promise(()=>{})}};return q}};
 assert.deepEqual(await readQueueHealth(db,now,15),{ready:false});
 assert.deepEqual(await readQueueHealth({from(){throw new Error("private secret")}},now),{ready:false});
});
