const {sameCatalogItem,conflictingCatalogIds,compatibleReleaseYear,identityTitle}=require("../search-core");
const { sameGameAlias }=require("./import-aliases");
function enrichmentPatch(old,item) {
  if(old.item_type!==item.item_type||conflictingCatalogIds(old,item))return {};
  const same = old.external_id && item.external_id && old.external_source===item.external_source && String(old.external_id)===String(item.external_id);
  const upgrade = (!old.external_id || old.external_source==="manual") && item.external_id && compatibleReleaseYear(old,item) && (identityTitle(old.title)===identityTitle(item.title) || (old.item_type==="game"&&item.item_type==="game"&&sameGameAlias(old.title,item.title)));
  if (!same && !upgrade && !sameCatalogItem(old,item)) return {};
  const patch={};
  if(upgrade){patch.external_source=item.external_source;patch.external_id=item.external_id;}
  if(!old.cover_url && item.cover_url)patch.cover_url=item.cover_url;
  const before=old.metadata||{}, after={...before};
  for(const [key,value] of Object.entries(item.metadata||{})){
    if(["__proto__","constructor","prototype"].includes(key))continue;
    if((after[key]==null||after[key]===""||(Array.isArray(after[key])&&!after[key].length))&&value!=null)after[key]=value;
  }
  if(item.metadata?.catalog_ids)after.catalog_ids={...item.metadata.catalog_ids,...before.catalog_ids};
  if(JSON.stringify(before)!==JSON.stringify(after))patch.metadata=after;
  return patch;
}
module.exports={enrichmentPatch};

