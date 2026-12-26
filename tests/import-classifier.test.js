const test=require("node:test"),assert=require("node:assert/strict");const{normalizeMatchTitle,titleSimilarity,selectCatalogMatch}=require("../lib/import-classifier");
test("normalizes articles, punctuation and accents",()=>{assert.equal(normalizeMatchTitle("The Matrix: Reloaded"),"matrix reloaded");assert.equal(normalizeMatchTitle("Amélie"),"amelie");});
test("matches punctuation variants",()=>{assert.equal(titleSimilarity("Spider-Man","Spider Man"),1);});
test("does not choose between tied game and movie candidates",()=>{const r=selectCatalogMatch("Doom",[{title:"Doom",item_type:"game"},{title:"Doom",item_type:"movie"}]);assert.equal(r.confident,false);});
test("preserves and compares Cyrillic titles",()=>{assert.equal(normalizeMatchTitle("Дюна: Часть вторая"),"дюна часть вторая");assert.equal(titleSimilarity("Матрица","Матрица"),1);});
