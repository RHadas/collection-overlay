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


const MAX_ITEMS=500, BATCH_SIZE=25;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run({text,format,defaultType="auto",send,onProgress=()=>{},sleep=pause}){
  if(!["auto","game","movie"].includes(defaultType))throw new Error("INVALID_IMPORT_TYPE");
  if(typeof text!=="string"||!text.trim()||text.length>200000)throw new Error("Нужен непустой файл до 200 КБ.");
  const jobs=parseJobs(text,format);
  if(!jobs.length)throw new Error("Файл не содержит названий.");
  if(jobs.length>MAX_ITEMS)throw new Error("Максимум "+MAX_ITEMS+" записей в одном файле.");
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
  return "ИМПОРТ // "+d.processed+" / "+d.total+" · "+(d.waiting?"Ожидание лимита: "+d.waiting+" сек.":"Проверяем каталоги и коллекцию…")+" Не закрывай страницу.";
}
function formatReport(d){
  const header=(d.stopped?"IMPORT_STOPPED":"IMPORT_DONE")+" // "+d.processed+" / "+d.total+" · "+d.added+" добавлено · "+d.updated+" обновлено · "+d.skipped+" пропущено · "+d.failed+" требуют внимания";
  const reasons={TYPE_UNCLEAR_USE_GAME_OR_MOVIE_PREFIX:"Тип или название неоднозначны. Выбери «Игры» или «Фильмы» и повтори импорт.",TYPE_NOT_FOUND_USE_GAME_OR_MOVIE_PREFIX:"Не найдено в каталогах. Выбери тип и уточни название.",TITLE_AMBIGUOUS:"Несколько похожих записей. Уточни название или издание через поиск.",TITLE_NOT_FOUND:"Нет уверенного совпадения. Проверь название через поиск.",CATALOG_LOOKUP_FAILED:"Каталог временно недоступен. Повтори позже."};
  const labels={ADDED:"Добавлено",UPDATED:"Обновлено",SKIPPED:"Уже есть",REVIEW:"Требует уточнения",FAILED:"Ошибка"};
  const details=d.results.map(x=>(labels[x.status]||x.status)+" // "+x.title+(x.reason?" · "+(reasons[x.reason]||x.reason):"")).join("\n");
  const stop=d.stopped?"\nОстановка: "+d.stopReason+". Не подтверждено: "+(d.total-d.processed)+". Можно повторить файл после устранения ошибки; существующие записи не дублируются.":"";
  return header+stop+(details?"\n"+details:"");
}
function renderReview(container,report,onSelect){
  container.replaceChildren();
  const reviews=(report?.results||[]).filter(x=>x.status==="REVIEW");
  container.hidden=!reviews.length;
  if(!reviews.length)return;
  const summary=document.createElement("summary");summary.textContent="Уточнить названия ("+reviews.length+")";container.append(summary);
  const hint=document.createElement("p");hint.className="hint";hint.textContent="Открой поиск для нужной записи и выбери корректное совпадение.";container.append(hint);
  for(const entry of reviews){
    const button=document.createElement("button");button.type="button";button.className="secondary";button.style.margin="3px";button.textContent=entry.title+" → Найти";
    button.addEventListener("click",()=>onSelect(entry));container.append(button);
  }
  container.open=true;
}
return {parseJobs,run,progress,formatReport,renderReview,MAX_ITEMS,BATCH_SIZE};
});
