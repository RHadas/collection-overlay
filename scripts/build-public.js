// Other framework: only these explicitly approved client assets are published.
const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..'),dist=path.join(root,'public-build');
const files=['index.html','config.html','viewer.js','config.js','collection-sync.js','search-core.js','bulk-import.js','creator.html','admin.html','streamers.html','platform-admin.html','privacy.html','tmdb-logo.svg','sc-i18n.js'];
fs.rmSync(dist,{recursive:true,force:true});fs.mkdirSync(dist);
for(const file of files)fs.copyFileSync(path.join(root,file),path.join(dist,file));
console.log('Public output: '+files.join(', '));

