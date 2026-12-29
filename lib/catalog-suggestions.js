const {buildSearchEntry,scoreEntry}=require("../search-core");
const {normalizeMatchTitle,titleSimilarity}=require("./import-classifier");
function score(query,title){
  const q=normalizeMatchTitle(query),t=normalizeMatchTitle(title);
  if(!q||!t)return 0;
  if(t===q)return 100;
  if(t.startsWith(q))return 80;
  if(t.split(" ").some(word=>word.startsWith(q)))return 70;
  if(t.includes(q))return 60;
  return titleSimilarity(q,t)*40;
}
function rankSuggestions(query,items,limit=8){
  return items.filter(x=>x&&x.title&&x.external_id).map((x,i)=>({x,i,relevance:Math.max(score(query,x.title),score(query,x.metadata?.original_title),Math.min(79,scoreEntry(buildSearchEntry(x),query)/30))}))
    .sort((a,b)=>b.relevance-a.relevance||a.i-b.i).slice(0,limit).map(x=>x.x);
}
module.exports={rankSuggestions};
