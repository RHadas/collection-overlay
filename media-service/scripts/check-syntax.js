"use strict";
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
for(const dir of ["api","lib","scripts"])for(const f of fs.readdirSync(dir).filter(x=>x.endsWith(".js")))new vm.Script(fs.readFileSync(path.join(dir,f),"utf8"),{filename:f});
for(const match of fs.readFileSync("media-center.html","utf8").matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(match[1]);
console.log("Media Center scripts parse successfully.");
