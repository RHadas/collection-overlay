const {normalizeMatchTitle}=require("./import-classifier");
// Only explicit, narrowly scoped aliases. Never remove arbitrary sequel numbers.
const groups=[
 ["Outlast","Outlast 1"],
 ["The Evil Within","The Evil Within 1"],
 ["Dying Light","Dying Light 1"],
 ["Grand Theft Auto V","GTA 5","GTA V","Grand Theft Auto 5"],
 ["Grand Theft Auto VI","GTA 6","GTA VI","Grand Theft Auto 6"],
 ["The Dark Pictures Anthology: Little Hope","The Dark Pictures: Little Hope"],
 ["The Dark Pictures Anthology: House of Ashes","The Dark Pictures: House of Ashes"],
 ["Directive 8020","The Dark Pictures: Directive 8020","The Dark Pictures Anthology: Directive 8020"],
 ["Cronos: The New Dawn","Сronos: new down","Cronos: new down","Cronos: New Dawn"],
 ["S.T.A.L.K.E.R. 2: Heart of Chornobyl","S.T.A.L.K.E.R. 2: Heart of Chernobyl","S.T.A.L.K.E.R. 2: Сердце Чернобыля"],
 ["Uncharted 4: A Thief's End","Uncharted 4: Путь вора"],
 ["Red Dead Redemption 2","Red Dead Redemption II"],
 ["Tom Clancy's Rainbow Six Siege","Rainbow Six Siege"],
];
const aliases=new Map();
for(const group of groups){
 const keys=new Set(group.map(normalizeMatchTitle));
 for(const k of keys)aliases.set(k,{query:group[0],keys});
}
const hints=new Map([
 ["Getting over","Getting Over It"],
 ["РУТИНА","Routine"],
 ["Марафон","Marathon"],
 ["One the Grid","One the Grid"],
 ["Realm Royale Reforged","Realm Royale"],
 ["Hunt: Showdown 1896","Hunt: Showdown"],
].map(([a,b])=>[normalizeMatchTitle(a),b]));
function gameAlias(name){return aliases.get(normalizeMatchTitle(name))||null;}
function reviewQuery(name,type){if(type!=="game")return name;return gameAlias(name)?.query||hints.get(normalizeMatchTitle(name))||name;}
function exactAliasMatches(name,candidates){
 const alias=gameAlias(name);
 if(!alias)return [];
 return [...new Map(candidates.filter(x=>x.item_type==="game"&&x.external_id&&alias.keys.has(normalizeMatchTitle(x.title))).map(x=>[x.external_source+":"+x.external_id,x])).values()];
}
function sameGameAlias(a,b){const x=gameAlias(a);return !!x&&x.keys.has(normalizeMatchTitle(b));}
module.exports={gameAlias,reviewQuery,exactAliasMatches,sameGameAlias};

