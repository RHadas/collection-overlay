const { normalizeMatchTitle } = require("./import-classifier");
const { sameGameAlias }=require("./import-aliases");
function enrichmentPatch(old,item) {
  const same = old.external_id && item.external_id && old.external_source===item.external_source && String(old.external_id)===String(item.external_id);
  const upgrade = (!old.external_id || old.external_source==="manual") && item.external_id && (normalizeMatchTitle(old.title)===normalizeMatchTitle(item.title) || (old.item_type==="game"&&item.item_type==="game"&&sameGameAlias(old.title,item.title)));
  if (!same && !upgrade) return {};
  const patch={};
  if(upgrade){patch.external_source=item.external_source;patch.external_id=item.external_id;}
  if(!old.cover_url && item.cover_url)patch.cover_url=item.cover_url;
  const before=old.metadata||{}, after={...before};
  for(const [key,value] of Object.entries(item.metadata||{})){
    if(["__proto__","constructor","prototype"].includes(key))continue;
    if((after[key]==null||after[key]===""||(Array.isArray(after[key])&&!after[key].length))&&value!=null)after[key]=value;
  }
  if(JSON.stringify(before)!==JSON.stringify(after))patch.metadata=after;
  return patch;
}
module.exports={enrichmentPatch};
