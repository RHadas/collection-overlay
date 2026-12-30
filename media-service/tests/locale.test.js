const test=require("node:test");
const assert=require("node:assert/strict");
const {translate}=require("../sc-i18n");
test("Media Center UI labels are bilingual without translating publication text",()=>{
 assert.equal(translate("OWNER ONLY","ru"),"ТОЛЬКО ВЛАДЕЛЕЦ");
 assert.equal(translate("ТОЛЬКО ВЛАДЕЛЕЦ","en"),"OWNER ONLY");
 assert.equal(translate("Очередь публикаций","en"),"Post queue");
 assert.equal(translate("My personal publication","ru"),"My personal publication");
});
test("locale changes are in place and preserve UI message details",()=>{
 const {translateMessage}=require("../sc-i18n");
 assert.equal(translateMessage("OWNER ONLY","en","ru"),"ТОЛЬКО ВЛАДЕЛЕЦ");
 assert.equal(translateMessage("ТОЛЬКО ВЛАДЕЛЕЦ","ru","en"),"OWNER ONLY");
 assert.doesNotMatch(require("node:fs").readFileSync("sc-i18n.js","utf8"),/\bconfirm\s*\(|location\.href\s*=/);
});
