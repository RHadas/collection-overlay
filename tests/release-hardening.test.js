const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.join(__dirname,'..');
test('static Vercel output is explicit client-only allowlist',()=>{
 const config=JSON.parse(fs.readFileSync(path.join(root,'vercel.json')));assert.equal(config.outputDirectory,'public-build');assert.equal(config.buildCommand,'node scripts/build-public.js');
 cp.execFileSync(process.execPath,[path.join(root,'scripts/build-public.js')]);const files=fs.readdirSync(path.join(root,'public-build')).sort();
 assert.deepEqual(files,['admin.html','collection-sync.js','config.html','config.js','creator.html','index.html','platform-admin.html','privacy.html','streamers.html','viewer.js']);
});
test('review extension does not link to external store and only loads permitted cover domains',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),js=fs.readFileSync(path.join(root,'viewer.js'),'utf8');
 assert.doesNotMatch(html+js,/store\.steampowered\.com|detailSteamLink/);assert.match(js,/media\.rawg\.io.*image\.tmdb\.org.*cdn\.cloudflare\.steamstatic\.com/);assert.match(js,/referrerPolicy = "no-referrer"/);
});
