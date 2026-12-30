// One parser for server and browser. The server remains the authority for access and limits.
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.SCBulkImport=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const TYPES = new Map([
  ...["game","games","игра","игры"].map(x=>[x,"game"]),
  ...["movie","movies","film","films","фильм","фильмы"].map(x=>[x,"movie"])
]);
function parseJobs(input, format = "txt") {
  const text = String(input).replace(/^\uFEFF/, "").trim();
  const jobs = [];
  function add(name, type) {
    if (typeof name !== "string" || !name.trim()) throw new Error("INVALID_IMPORT_TITLE");
    if (name.trim().length > 200) throw new Error("INVALID_IMPORT_TITLE");
    jobs.push({name:name.trim(),type:type||null,explicit:!!type});
  }
  function kind(value) { return TYPES.get(String(value||"").trim().toLowerCase()); }
  function object(value, type) {
    if (typeof value === "string") return add(value,type);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_IMPORT_RECORD");
    const declared = value.item_type || value.type || value.kind || value.category;
    if(declared && !kind(declared)) throw new Error("INVALID_IMPORT_TYPE");
    add(value.title || value.name, type || kind(declared));
  }
  if (format === "json") {
    let parsed;
    try { parsed=JSON.parse(text); } catch { throw new Error("INVALID_IMPORT_JSON"); }
    if (Array.isArray(parsed)) parsed.forEach(x=>object(x));
    else if (parsed && (Array.isArray(parsed.games)||Array.isArray(parsed.movies))) {
      for (const [field,type] of [["games","game"],["movies","movie"]]) {
        if (parsed[field] !== undefined && !Array.isArray(parsed[field])) throw new Error("INVALID_IMPORT_JSON");
        (parsed[field]||[]).forEach(x=>object(x,type));
      }
    } else throw new Error("INVALID_IMPORT_JSON");
    return jobs;
  }
  if (!["txt","csv"].includes(format)) throw new Error("INVALID_IMPORT_FORMAT");
  let section=null, columns=null;
  function csv(line) {
    const cells=[];let cell="",quoted=false;
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(c==='"'){if(quoted&&line[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
      else if(c===","&&!quoted){cells.push(cell.trim());cell="";}else cell+=c;
    }
    if(quoted)throw new Error("INVALID_IMPORT_CSV");
    cells.push(cell.trim());return cells;
  }
  for(const raw of text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith("//"))){
    if(raw.startsWith("#")){const k=kind(raw.slice(1));if(!k)throw new Error("INVALID_IMPORT_SECTION");section=k;continue;}
    const pref=raw.match(/^([^:]+):\s*(.+)$/);
    if(pref&&kind(pref[1])){add(pref[2],kind(pref[1]));continue;}
    if(format==="csv"){
      const cells=csv(raw),lower=cells.map(x=>x.toLowerCase());
      if(!jobs.length&&!columns&&lower.some(x=>["title","name","название"].includes(x))){columns=lower;continue;}
      if(columns){
        const ti=columns.findIndex(x=>["title","name","название"].includes(x)),ki=columns.findIndex(x=>["type","item_type","тип"].includes(x));
        const declared=ki>=0?cells[ki]:null;
        if(declared&&!kind(declared))throw new Error("INVALID_IMPORT_TYPE");
        add(cells[ti],kind(declared)||section);
      }else if(kind(cells[0])&&cells.length>1)add(cells.slice(1).join(", "),kind(cells[0]));
      else add(cells.join(", "),section);
    }else{
      const typed=raw.match(/^([^,]+),\s*(.+)$/);
      if(typed&&kind(typed[1]))add(typed[2],kind(typed[1]));else add(raw,section);
    }
  }
  return jobs;
}


const tr=value=>globalThis.SC_I18N?.t(value)??value;
const MAX_ITEMS=500, BATCH_SIZE=25;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run({text,format,defaultType="auto",send,onProgress=()=>{},sleep=pause}){
  if(!["auto","game","movie"].includes(defaultType))throw new Error("INVALID_IMPORT_TYPE");
  if(typeof text!=="string"||!text.trim()||text.length>200000)throw new Error(tr("Нужен непустой файл до 200 КБ."));
  const jobs=parseJobs(text,format);
  if(!jobs.length)throw new Error(tr("Файл не содержит названий."));
  if(jobs.length>MAX_ITEMS)throw new Error(tr("Максимум ")+MAX_ITEMS+tr(" записей в одном файле."));
  const result={total:jobs.length,processed:0,added:0,updated:0,skipped:0,failed:0,results:[],stopped:false,stopReason:""};
  for(let offset=0;offset<jobs.length;offset+=BATCH_SIZE){
    const chunk=jobs.slice(offset,offset+BATCH_SIZE);
    const payload=jobs.length<=BATCH_SIZE?{text,format}:{format:"json",text:JSON.stringify(chunk.map(j=>j.explicit?{title:j.name,item_type:j.type}:j.name))};
    if(defaultType!=="auto")payload.default_type=defaultType;
    let retries=0;
    for(;;){
      onProgress({...result,waiting:0});
      try{
        const data=await send(payload);
        const counts=["added","updated","skipped","failed"];
        if(!data||!Array.isArray(data.results)||data.results.length!==chunk.length||!counts.every(k=>Number.isSafeInteger(data[k])&&data[k]>=0)||counts.reduce((sum,k)=>sum+data[k],0)!==chunk.length)throw new Error("INVALID_IMPORT_RESPONSE");
        for(const k of counts)result[k]+=data[k];
        result.results.push(...data.results);result.processed+=chunk.length;
        onProgress({...result,waiting:0});
        break;
      }catch(e){
        // Retry only the explicit pre-write quota rejection; never replay an uncertain write.
        if(e.status===429&&e.message==="RATE_LIMIT_EXCEEDED"&&retries<2){
          const seconds=Number(e.retryAfter);
          const wait=Number.isFinite(seconds)&&seconds>0?Math.max(1,Math.ceil(seconds)):60;
          if(wait<=120){retries++;onProgress({...result,waiting:wait});await sleep(wait*1000);continue;}
        }
        result.stopped=true;result.stopReason=e.message||"IMPORT_ERROR";return result;
      }
    }
  }
  return result;
}
function progress(d){
  return tr("ИМПОРТ // ")+d.processed+" / "+d.total+" · "+(d.waiting?tr("Ожидание лимита: ")+d.waiting+tr(" сек."):tr("Проверяем каталоги и коллекцию…"))+tr(" Не закрывай страницу.");
}
function pendingReviews(report){return (report?.results||[]).filter(x=>x.status==="REVIEW"&&!x.reviewResolved);}
function markReviewResolved(report,entry){if(report?.results.includes(entry)&&entry.status==="REVIEW")entry.reviewResolved=true;}
function formatReport(d){
  const remaining=pendingReviews(d).length,failed=d.results.filter(x=>x.status==="FAILED").length,resolved=d.results.filter(x=>x.reviewResolved).length;
  const header=(d.stopped?"IMPORT_STOPPED":"IMPORT_DONE")+" // "+d.processed+" / "+d.total+" · "+d.added+tr(" добавлено · ")+d.updated+tr(" обновлено · ")+d.skipped+tr(" уже есть")+(remaining?" · "+remaining+tr(" уточнить"):"")+(failed?" · "+failed+tr(" ошибок"):"")+(resolved?" · "+resolved+tr(" уточнено"):"");
  return header+(d.stopped?(globalThis.SC_I18N?.locale==="en"?"\nStopped: ":"\nОстановка: ")+d.stopReason+tr(". Не подтверждено: ")+(d.total-d.processed)+tr(". Можно повторить файл после устранения ошибки."):"");
}
function reviewReason(reason){
 return ({TYPE_UNCLEAR_USE_GAME_OR_MOVIE_PREFIX:tr("Неоднозначный тип или название"),TYPE_NOT_FOUND_USE_GAME_OR_MOVIE_PREFIX:tr("Не найдено в каталогах"),TITLE_AMBIGUOUS:tr("Несколько совпадений"),TITLE_NOT_FOUND:tr("Нет точного совпадения"),CATALOG_LOOKUP_FAILED:tr("Каталог недоступен")})[reason]||tr("Не удалось обработать");
}
function renderReview(container,report,onSelect){
  const previousScroll=container.querySelector?.(".import-review-list")?.scrollTop||0;
  container.replaceChildren();
  const reviews=pendingReviews(report),failures=(report?.results||[]).filter(x=>x.status==="FAILED");
  container.hidden=!reviews.length&&!failures.length;
  if(container.hidden)return;
  const summary=document.createElement("summary");summary.textContent=tr("Уточнить (")+reviews.length+")"+(failures.length?tr(" · ошибок ")+failures.length:"");container.append(summary);
  const list=document.createElement("div");list.className="import-review-list";container.append(list);
  for(const entry of [...reviews,...failures]){
    const row=document.createElement("div");row.className="import-review-row";
    const text=document.createElement("div");text.className="import-review-title";
    const title=document.createElement("strong");title.textContent=entry.title;text.append(title);
    const reason=document.createElement("small");reason.textContent=reviewReason(entry.reason);text.append(reason);row.append(text);
    if(entry.status==="REVIEW"){const button=document.createElement("button");button.type="button";button.className="secondary";button.textContent=tr("Найти");button.setAttribute("aria-label",tr("Найти ")+entry.title);button.addEventListener("click",()=>onSelect(entry));row.append(button);}
    else{const note=document.createElement("small");note.textContent=tr("Повтори импорт");row.append(note);}
    list.append(row);
  }
  container.open=true;list.scrollTop=previousScroll;
}
function mergeSavedItem(items,item){
  if(!item||typeof item.id!=="string"||!["game","movie"].includes(item.item_type)||typeof item.title!=="string")throw new Error("INVALID_SAVE_RESPONSE");
  return [...items.filter(x=>x.id!==item.id),item].sort((a,b)=>a.item_type.localeCompare(b.item_type)||a.title.localeCompare(b.title));
}
// Close the suggestions before waiting for a write; never report success until the API confirms it.
async function saveCatalogSelection({hide,save,accept,restore}){
  hide();
  try{const data=await save();if(!data?.item)throw new Error("INVALID_SAVE_RESPONSE");accept(data.item);return true;}
  catch(e){restore(e);return false;}
}
return {parseJobs,run,progress,formatReport,renderReview,pendingReviews,markReviewResolved,mergeSavedItem,saveCatalogSelection,MAX_ITEMS,BATCH_SIZE};
});

