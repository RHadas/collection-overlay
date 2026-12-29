const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.join(__dirname,'..');
test('static Vercel output is explicit client-only allowlist',()=>{
 const config=JSON.parse(fs.readFileSync(path.join(root,'vercel.json')));assert.equal(config.outputDirectory,'public-build');assert.equal(config.buildCommand,'node scripts/build-public.js');
 cp.execFileSync(process.execPath,[path.join(root,'scripts/build-public.js')]);const files=fs.readdirSync(path.join(root,'public-build')).sort();
 assert.deepEqual(files,['admin.html','bulk-import.js','collection-sync.js','config.html','config.js','creator.html','index.html','platform-admin.html','privacy.html','sc-i18n.js','search-core.js','streamers.html','tmdb-logo.svg','viewer.js']);
});
test('review extension does not link to external store and only loads permitted cover domains',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),js=fs.readFileSync(path.join(root,'viewer.js'),'utf8');
 assert.doesNotMatch(html+js,/store\.steampowered\.com|detailSteamLink/);assert.match(js,/media\.rawg\.io.*image\.tmdb\.org.*cdn\.cloudflare\.steamstatic\.com/);assert.match(js,/referrerPolicy = "no-referrer"/);
});

test('approved TMDB logo is intact, local, and in all attribution sections',()=>{
 const asset=fs.readFileSync(path.join(root,'tmdb-logo.svg'));
 assert.equal(require('node:crypto').createHash('sha256').update(asset).digest('hex'),'d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b');
 for(const name of ['index.html','config.html','creator.html','admin.html']){
  const html=fs.readFileSync(path.join(root,name),'utf8');
  const credits=html.match(/<details class="sc-credits"[^>]*>[\s\S]*?<\/details>/)?.[0];
  assert.ok(credits,name);assert.match(credits,/<img src="tmdb-logo\.svg" width="44"/);
  assert.match(credits,/This product uses the TMDB API but is not endorsed or certified by TMDB\./);
  assert.match(credits,/https:\/\/rawg\.io\//);assert.match(credits,/https:\/\/www\.themoviedb\.org\//);
 }
 const out=fs.readFileSync(path.join(root,'scripts/package-extension.py'),'utf8');assert.match(out,/"tmdb-logo\.svg"/);
});

test('official support contact is provided in privacy notice and all client surfaces',()=>{
 const email='streamercollection.app@proton.me';
 for(const name of ['privacy.html','creator.html','admin.html','index.html','config.html','TWITCH_REVIEW_GUIDE_R6.md']){
  const html=fs.readFileSync(path.join(root,name),'utf8');
  assert.ok(html.includes(email),name);
  if(['privacy.html','creator.html','admin.html'].includes(name))assert.ok(html.includes('mailto:'+email),name);
  if(['index.html','config.html'].includes(name))assert.ok(!html.includes('mailto:'+email),name);
 }
});

test('Twitch and web-console R9 release markers identify current build and component uses native controls',()=>{
 for(const name of ['index.html','config.html'])assert.match(fs.readFileSync(path.join(root,name),'utf8'),/name="sc-ui-version" content="SC-20261229-R9"/);
 assert.match(fs.readFileSync(path.join(root,'creator.html'),'utf8'),/name="sc-ui-version" content="SC-20261229-R9"/);
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');assert.match(admin,/name="sc-ui-version" content="SC-20261229-ADMIN-R9"/);
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const selector of ['launcher-btn','header','collapse-btn'])assert.match(index,new RegExp('body\\.twitch-mode \\.'+selector+' \\{ display: none'));
 assert.match(index,/id="detailClose">← НАЗАД/);assert.match(index,/body:not\(\.twitch-mode\) \.detail-close \{ margin-right: 28px/);
});

