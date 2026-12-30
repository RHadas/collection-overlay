const test=require("node:test"),assert=require("node:assert/strict");
const {rankSuggestions}=require("../lib/catalog-suggestions");
const item=(id,title,original_title)=>({external_id:String(id),title,metadata:{original_title}});
test("partial title ignores leading article and matches localized original title",()=>{
 const items=[item(1,"Other Title"),item(2,"Матрица","The Matrix"),item(3,"Format"),item(4,"Matrix Reloaded")];
 const ranked=rankSuggestions("mat",items);assert.equal(ranked[0].title,"Матрица");assert.equal(ranked[1].title,"Matrix Reloaded");
 assert.equal(rankSuggestions("matrix",items)[0].title,"Матрица");
});
test("exact match is first and provider order is stable for equal prefix scores",()=>{
 const items=[item(1,"The Matrix Reloaded"),item(2,"The Matrix"),item(3,"Matrix Revolutions")];
 assert.deepEqual(rankSuggestions("matrix",items).map(x=>x.external_id),["2","1","3"]);
 assert.equal(rankSuggestions("mat",items,2).length,2);
});
test("Twitch app-token role check follows pagination, verifies exact channel and refuses absent consent",async()=>{
 const {moderatedChannels}=require("../lib/twitch-moderators");
 const prev=global.fetch;let calls=0,consent=true;
 process.env.TWITCH_CLIENT_ID="test";process.env.TWITCH_CLIENT_SECRET="test";
 global.fetch=async (url,opts)=>{
  const u=new URL(url);
  if(u.hostname==="id.twitch.tv")return {ok:true,json:async()=>({access_token:"mock-app-token",expires_in:3600})};
  assert.equal(u.pathname,"/helix/moderation/channels");assert.equal(u.searchParams.get("user_id"),"42");assert.equal(opts.headers.Authorization,"Bearer mock-app-token");calls++;
  if(!consent)return {ok:false,status:401};
  return {ok:true,json:async()=>u.searchParams.get("after")==="next"?{data:[{broadcaster_id:"123"}],pagination:{}}:{data:[{broadcaster_id:"456"}],pagination:{cursor:"next"}}};
 };
 try{assert.deepEqual([...await moderatedChannels("42",["123"])],["123"]);assert.equal(calls,2);consent=false;await assert.rejects(moderatedChannels("42",["123"]),/MODERATOR_LOGIN_REQUIRED/)}
 finally{global.fetch=prev}
});
test("catalog ranks abbreviation and requested sequel ahead of other candidates",()=>{
 const items=[item(1,"Grand Theft Auto VI"),item(2,"Grand Theft Auto V"),item(3,"Unrelated Game")];
 assert.equal(rankSuggestions("гта 5",items)[0].title,"Grand Theft Auto V");
 assert.equal(rankSuggestions("GTA VI",items)[0].title,"Grand Theft Auto VI");
});

test("catalog does not pad suggestions with unrelated provider results or fall back to genres",()=>{
 const items=[item(1,"The Dark Knight","Тёмный рыцарь"),item(2,"The Matrix Reloaded","Матрица: Перезагрузка"),item(3,"The Matrix","Матрица"),item(4,"Interstellar","Интерстеллар")];
 items[0].metadata.genres=["Matrix"];
 for(const q of ["matrix","The Matrix","матрица","matirx","матирца"]){
  assert.deepEqual(rankSuggestions(q,items).map(x=>x.external_id),["3","2"],q);
 }
 assert.deepEqual(rankSuggestions("zzzzzz",items),[]);
});
test("strict title gate retains relevant non-Latin titles instead of normalizing them away",()=>{
 const items=[item(1,"千と千尋の神隠し"),item(2,"となりのトトロ"),item(3,"한국 영화")];
 assert.deepEqual(rankSuggestions("千と千尋",items).map(x=>x.external_id),["1"]);
 assert.deepEqual(rankSuggestions("한국 영화",items).map(x=>x.external_id),["3"]);
 assert.deepEqual(rankSuggestions("日本語",items),[]);
});
