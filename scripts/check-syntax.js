const fs=require("node:fs"), vm=require("node:vm"), path=require("node:path");
for(const dir of ["api","lib","scripts"]){
  for(const name of fs.readdirSync(dir).filter(x=>x.endsWith(".js"))) {
    const file=path.join(dir,name);new vm.Script(fs.readFileSync(file,"utf8"),{filename:file});
  }
}
for(const file of ["viewer.js","config.js","collection-sync.js","search-core.js","bulk-import.js","sc-i18n.js"])new vm.Script(fs.readFileSync(file,"utf8"),{filename:file});
for(const file of ["admin.html","streamers.html","creator.html","platform-admin.html","index.html","config.html"]){
  const html=fs.readFileSync(file,"utf8");
  for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(match[1],{filename:file});
}
console.log("All server and browser scripts parse successfully.");

