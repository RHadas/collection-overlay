const test=require("node:test");
const assert=require("node:assert/strict");
const {translate}=require("../sc-i18n");
test("Media Center UI labels are bilingual without translating publication text",()=>{
 assert.equal(translate("OWNER ONLY","ru"),"ТОЛЬКО ВЛАДЕЛЕЦ");
 assert.equal(translate("ТОЛЬКО ВЛАДЕЛЕЦ","en"),"OWNER ONLY");
 assert.equal(translate("Очередь публикаций","en"),"Post queue");
 assert.equal(translate("My personal publication","ru"),"My personal publication");
});
