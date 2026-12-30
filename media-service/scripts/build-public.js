"use strict";
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),dist=path.join(root,"public-build");
fs.rmSync(dist,{recursive:true,force:true});fs.mkdirSync(dist);
fs.copyFileSync(path.join(root,"media-center.html"),path.join(dist,"index.html"));
fs.copyFileSync(path.join(root,"sc-i18n.js"),path.join(dist,"sc-i18n.js"));
console.log("Public output: index.html, sc-i18n.js");
