const test=require("node:test"),assert=require("node:assert/strict");
const {run,parseJobs,formatReport}=require("../bulk-import");
const ok=jobs=>({added:jobs.length,updated:0,skipped:0,failed:0,results:jobs.map(j=>({title:j.name,status:"ADDED"}))});
test("71 titles are processed in three sequential requests with accurate totals",async()=>{
 const names=Array.from({length:71},(_,i)=>"Title "+i),calls=[],progress=[];
 let active=0;
 const d=await run({text:names.join("\n"),format:"txt",send:async p=>{assert.equal(active++,0);const jobs=parseJobs(p.text,p.format);calls.push(jobs);await Promise.resolve();active--;return ok(jobs)},onProgress:p=>progress.push(p.processed)});
 assert.deepEqual(calls.map(x=>x.length),[25,25,21]);assert.deepEqual(calls.flat().map(j=>j.name),names);assert.equal(d.added,71);assert.equal(d.processed,71);assert.equal(d.stopped,false);assert.equal(progress.at(-1),71);
});
test("batch conversion preserves typed sections, quoted CSV titles and untyped records",async()=>{
 const inputs=[
 ["#games\n"+Array.from({length:26},(_,i)=>"Game "+i).join("\n")+"\n#movies\nFilm","txt"],
 ['title,type\n'+Array.from({length:26},(_,i)=>'"Game, '+i+'",game').join("\n")+'\nFilm,movie\nUnknown,',"csv"],
 [JSON.stringify([...Array.from({length:26},(_,i)=>({title:"Movie "+i,type:"movie"})),"Untyped"]),"json"]
 ];
 for(const [text,format] of inputs){
  const actual=[];await run({text,format,send:async p=>{const jobs=parseJobs(p.text,p.format);actual.push(...jobs);return ok(jobs)}});
  assert.deepEqual(actual,parseJobs(text,format));
 }
});
test("small CSV keeps its original format; explicit rate rejection retries only that batch",async()=>{
 const text="movie,The Matrix";let attempts=0;const delays=[];
 const d=await run({text,format:"csv",sleep:async ms=>delays.push(ms),send:async p=>{assert.deepEqual(p,{text,format:"csv"});if(!attempts++)throw Object.assign(new Error("RATE_LIMIT_EXCEEDED"),{status:429,retryAfter:12});return ok(parseJobs(p.text,p.format))}});
 assert.deepEqual(delays,[12000]);assert.equal(d.added,1);
});
test("uncertain network failure is never replayed, and partial result stays visible",async()=>{
 let calls=0;const d=await run({text:Array.from({length:71},(_,i)=>"Title "+i).join("\n"),format:"txt",send:async p=>{if(++calls===2)throw new Error("network");return ok(parseJobs(p.text,p.format))}});
 assert.equal(calls,2);assert.equal(d.stopped,true);assert.equal(d.processed,25);assert.equal(d.added,25);assert.match(formatReport(d),/Не подтверждено: 46/);
});
test("complete input validation precedes all writes",async()=>{
 const send=async()=>assert.fail("invalid file must not cause writes");
 await assert.rejects(run({text:JSON.stringify([...Array(26).fill("Valid"),{}]),format:"json",send}),/INVALID_IMPORT_TITLE/);
 await assert.rejects(run({text:Array(501).fill("Valid").join("\n"),format:"txt",send}),/500/);
 await assert.rejects(run({text:"// comment",format:"txt",send}),/не содержит/);
});
test("quota retries are bounded, and unrecognized 429 is not replayed",async()=>{
 for(const [message,count] of [["RATE_LIMIT_EXCEEDED",3],["OTHER",1]]){
  let calls=0;const d=await run({text:"game: A",format:"txt",sleep:async()=>{},send:async()=>{calls++;throw Object.assign(new Error(message),{status:429,retryAfter:1})}});
  assert.equal(calls,count);assert.equal(d.stopped,true);assert.equal(d.processed,0);
 }
});
test("aggregates server decisions without reclassifying or duplicating entries",async()=>{
 const text=Array.from({length:71},(_,i)=>"Title "+i).join("\n");
 const d=await run({text,format:"txt",send:async p=>{const jobs=parseJobs(p.text,p.format);return {added:0,updated:1,skipped:jobs.length-2,failed:1,results:jobs.map((j,i)=>({title:j.name,status:i===0?"UPDATED":i===1?"REVIEW":"SKIPPED"}))}}});
 assert.equal(d.updated,3);assert.equal(d.skipped,65);assert.equal(d.failed,3);assert.equal(d.processed,71);assert.equal(d.results.length,71);
});
test("selected catalog hint travels with every batch without overriding explicit records",async()=>{
 const input=Array.from({length:71},(_,i)=>i===70?{title:"Film",item_type:"movie"}:"Game "+i);
 const calls=[];
 const d=await run({text:JSON.stringify(input),format:"json",defaultType:"game",send:async p=>{assert.equal(p.default_type,"game");const jobs=parseJobs(p.text,p.format);calls.push(...jobs);return ok(jobs)}});
 assert.equal(d.processed,71);assert.equal(calls[0].explicit,false);assert.equal(calls[70].type,"movie");
 await assert.rejects(run({text:"Title",format:"txt",defaultType:"other",send:async()=>assert.fail()}),/INVALID_IMPORT_TYPE/);
});
test("compact import report never repeats already-present rows and only counts unresolved entries",()=>{
 const {formatReport,pendingReviews,markReviewResolved}=require("../bulk-import");
 const reviews=Array.from({length:12},(_,i)=>({title:"Review "+i,status:"REVIEW",reason:"TITLE_NOT_FOUND"}));
 const report={total:71,processed:71,added:0,updated:0,skipped:59,failed:12,results:[...Array.from({length:59},(_,i)=>({title:"Already present "+i,status:"SKIPPED"})),...reviews]};
 assert.match(formatReport(report),/59 уже есть · 12 уточнить/);
 assert.doesNotMatch(formatReport(report),/Already present|Review 0/);
 markReviewResolved(report,reviews[0]);
 assert.equal(pendingReviews(report).length,11);
 assert.match(formatReport(report),/11 уточнить · 1 уточнено/);
 assert.equal(report.skipped,59);
});
test("catalog closes synchronously and confirms only from server response, without an extra fetch",async()=>{
 const {saveCatalogSelection,mergeSavedItem}=require("../bulk-import");
 let release,events=[],items=[{id:"old",title:"Existing",item_type:"game",personal_rating:9}];
 const pending=saveCatalogSelection({hide:()=>events.push("hide"),save:()=>new Promise(r=>{events.push("POST");release=r}),accept:item=>{events.push("accept");items=mergeSavedItem(items,item)},restore:()=>assert.fail()});
 assert.deepEqual(events,["hide","POST"]);assert.equal(items.length,1);
 release({item:{id:"new",title:"Added",item_type:"game"}});
 assert.equal(await pending,true);assert.deepEqual(events,["hide","POST","accept"]);assert.equal(items.length,2);
 assert.equal(items.find(x=>x.id==="old").personal_rating,9);
 assert.equal(mergeSavedItem(items,items[0]).length,2);
});
test("failed or malformed save restores search rather than falsely reporting success",async()=>{
 const {saveCatalogSelection}=require("../bulk-import");
 for(const save of [async()=>{throw new Error("DENIED")},async()=>({})]){
  const events=[];
  assert.equal(await saveCatalogSelection({hide:()=>events.push("hide"),save,accept:()=>assert.fail(),restore:e=>events.push(e.message)}),false);
  assert.equal(events[0],"hide");assert.equal(events.length,2);
 }
});
test("compact review list renders only actionable entries, with text-safe labels and clickable search",()=>{
 const {renderReview,markReviewResolved}=require("../bulk-import");
 function node(tag){return {tag,children:[],textContent:"",append(...children){this.children.push(...children)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(_,fn){this.click=fn}}}
 const original=global.document;global.document={createElement:node};
 try{
  const container=node("details"),entry={status:"REVIEW",title:"<img onerror=alert(1)>",reason:"TITLE_AMBIGUOUS"},report={results:[{status:"SKIPPED",title:"Hidden"},entry]};let selected;
  renderReview(container,report,x=>selected=x);
  assert.equal(container.hidden,false);assert.equal(container.children[0].textContent,"Уточнить (1)");
  const row=container.children[1].children[0];assert.equal(row.children[0].children[0].textContent,entry.title);row.children[1].click();assert.equal(selected,entry);
  markReviewResolved(report,entry);renderReview(container,report,()=>{});assert.equal(container.hidden,true);
 }finally{global.document=original}
});
