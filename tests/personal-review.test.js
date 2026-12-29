const test=require("node:test"),assert=require("node:assert/strict");
const {normalizePersonalRating,normalizePersonalComment,completionStatus}=require("../lib/personal-review");
test("personal rating is an integer 1 through 10 or null and cannot be synthesized from metadata",()=>{
  for(const n of [1,5,10])assert.equal(normalizePersonalRating(n),n);
  assert.equal(normalizePersonalRating(null),null);
  for(const n of [0,11,-1,1.5,"5",{},true,NaN])assert.throws(()=>normalizePersonalRating(n),/INVALID_PERSONAL_RATING/);
});
test("personal comment is optional plain text, bounded and normalized",()=>{
  assert.equal(normalizePersonalComment("  good\r\nfilm  "),"good\nfilm");
  assert.equal(normalizePersonalComment("  "),null);
  assert.equal(normalizePersonalComment("a".repeat(1000)).length,1000);
  for(const c of ["a".repeat(1001),{text:"a"},123,"hello\u0000"])assert.throws(()=>normalizePersonalComment(c),/INVALID_PERSONAL_COMMENT/);
});
test("status is fixed by type, not supplied by user or catalog",()=>{
  assert.equal(completionStatus("game"),"Пройдено");
  assert.equal(completionStatus("movie"),"Просмотрено");
});
