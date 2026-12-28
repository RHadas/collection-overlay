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
module.exports={parseJobs};
