const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const catalog=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]||'');if(!process.argv[2])throw Error('Provide generated HTML path');
const ctx=vm.createContext({URL,URLSearchParams,console});
for(const f of [path.join(catalog,'search-core.js'),path.join(catalog,'bulk-import.js'),path.join(__dirname,'demo-backend.js')])vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const backend=ctx.SCDemoBackend;
const req=(url,method='GET',b)=>backend.route(url,{method,body:b?JSON.stringify(b):undefined});
const get=(url)=>req(url).body;
let r=get('/api/search?type=game&q=Routine');assert.equal(r.results[0].title,'ROUTINE');const item=r.results[0];assert.equal(item.metadata.catalog_ids.steam,'606160');
assert.equal(req('/api/collection','POST',item).status,201);
assert.equal(req('/api/collection','POST',item).status,409);
const saved=get('/api/collection').items.find(x=>x.title==='ROUTINE');
assert.equal(req('/api/collection','PUT',{id:saved.id,personal_rating:7}).body.item.personal_rating,7);
assert.equal(req('/api/collection','PUT',{id:saved.id,twitch_user_id:'999999999'}).body.item.twitch_user_id,backend.owner);
assert.equal(get('/api/search?type=movie&q=tt0133093').results[0].title,'The Matrix');
assert.equal(get('/api/search?type=game&q=tt0133093').results.length,0);
for(const q of ['matrix','The Matrix','матрица','matirx','матирца']){
 const titles=get('/api/search?type=movie&q='+encodeURIComponent(q)).results.map(x=>x.title);assert.equal(titles[0],'The Matrix');assert.equal(titles.length,4);assert.ok(titles.every(t=>t.startsWith('The Matrix')));
}
assert.equal(get('/api/search?type=movie&q=unrelatedzzz').results.length,0);
assert.equal(get('/api/search?type=game&q=matrix').results.length,0);
const viewerMovies=get('/api/extension-collection?channel_id='+backend.owner).movies;
assert.equal(viewerMovies.some(x=>x.title==='The Matrix Reloaded'),false);
for(const q of ['m','м','matrix','матрица','matirx','матирца'])assert.deepEqual(Array.from(ctx.SCSearch.filterItems(viewerMovies,q),x=>x.title),['The Matrix']);

const p=get('/api/admin?feature_controls=1');assert.equal(p.providers.find(x=>x.name==='steam').enabled,true);
assert.equal(req('/api/admin','POST',{action:'set_feature_control',name:'steam',enabled:false,revision:p.revision}).status,200);
assert.ok(!get('/api/search?type=game&q=Routine').results[0].metadata.catalog_ids.steam);
assert.equal(get('/api/media?page=0').posts.length,50);assert.equal(get('/api/media?page=1').posts.length,4);
const post=req('/api/media','POST',{action:'create',title:'Demo test',body:'Local',release_only:false}).body.post;
assert.equal(req('/api/media','POST',{action:'request',id:post.id}).body.post.status,'pending');
backend.reset();assert.equal(get('/api/collection').items.some(x=>x.title==='ROUTINE'),false);
for(const fname of ['creator','admin','viewer','config','media']){
 const f=path.join(path.dirname(out),fname+'.fixture.html');if(fname==='media'&&!fs.existsSync(f))continue;
 const html=fs.readFileSync(f,'utf8');
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/<script\s+src=/i);
 for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(m[1],{filename:fname});
}
const html=fs.readFileSync(out,'utf8');
for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(m[1],{filename:'launcher'});
console.log('PASS: offline routes, duplicate protection, film/game separation, feature toggle, media pagination, mock posting and reset; all embedded scripts parse.');
