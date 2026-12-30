const test = require("node:test");
const assert = require("node:assert/strict");
const { toOverlayItem } = require("../lib/overlay-mapper");

test("preserves factual legacy game details and Steam app id, not unconfirmed personal claims", () => {
  const item = toOverlayItem({
    id: "db-game-1", item_type: "game", title: "Elden Ring", cover_url: null,
    metadata: { legacy: {
      id: "g1", appid: 1245620, title: "Elden Ring", sub: "Action RPG",
      tags: ["soulslike"], score: "10", meta: "PC · 2022 · Ожидается",
      desc: "Unconfirmed demo note", rating: "Статус: ожидание"
    } }
  });
  assert.equal(item.id, "db-game-1");
  assert.equal(item.appid, null);
  assert.equal(item.cover,"https://cdn.cloudflare.steamstatic.com/steam/apps/1245620/header.jpg");
  assert.equal(item.title, "Elden Ring");
  assert.equal(item.sub, "Action RPG");
  assert.deepEqual(item.tags, ["soulslike"]);
  assert.equal(item.score, "—");
  assert.equal(item.desc, "");
  assert.equal(item.meta,"PC · 2022");
  assert.equal(item.status,"Пройдено");
  assert.equal(item.rating,"Пройдено");
});

test("maps TMDB poster and release date, never uses catalog synopsis as personal comment", () => {
  const item = toOverlayItem({
    id: "db-movie-1", item_type: "movie", title: "The Matrix",
    cover_url: "https://image.tmdb.org/t/p/w500/matrix.jpg",
    metadata: { release_date: "1999-03-31", overview: "A film.", rating:8.5 }
  });
  assert.equal(item.cover, "https://image.tmdb.org/t/p/w500/matrix.jpg");
  assert.equal(item.meta, "1999-03-31");
  assert.equal(item.desc, "");
  assert.equal(item.score,"—");
  assert.equal(item.status,"Просмотрено");
  assert.equal(item.rating,"Просмотрено");
});

test("maps new RAWG records without treating catalog score as personal rating", () => {
  const item = toOverlayItem({
    id: "db-game-2", item_type: "game", title: "Hades",
    cover_url: "https://media.rawg.io/hades.jpg",
    metadata: { released: "2020-09-17", rating: 4.4, genres: ["Action", "RPG"] }
  });
  assert.equal(item.cover, "https://media.rawg.io/hades.jpg");
  assert.equal(item.sub, "Action / RPG");
  assert.equal(item.meta, "2020-09-17");
  assert.equal(item.score, "—");
  assert.equal(item.rating, "Пройдено");
});

test("publishes only explicitly entered personal reviews, regardless of competing metadata",()=>{
  for(const [type,status] of [["game","Пройдено"],["movie","Просмотрено"]]){
    const item=toOverlayItem({id:"rated",item_type:type,title:"Rated",personal_rating:8,personal_comment:"My review",metadata:{legacy:{score:"10",desc:"Demo",rating:"Статус: в планах"},rating:4.2,overview:"Catalog",personal_rating:1,personal_comment:"Spoof"}});
    assert.equal(item.status,status);
    assert.equal(item.score,"8");
    assert.equal(item.rating,status+" · Оценка: 8 / 10");
    assert.equal(item.desc,"My review");
    assert.equal(Object.hasOwn(item,"metadata"),false);
  }
});
test("cleared and invalid reviews stay blank and never fall back to demo values",()=>{
  const existing={item_type:"movie",metadata:{legacy:{score:10,desc:"Demo",rating:"Статус: в планах"}}};
  for(const personal_rating of [null,undefined,0,11,7.5,"8"]){
    const item=toOverlayItem({...existing,personal_rating,personal_comment:null});
    assert.equal(item.rating,"Просмотрено");
    assert.equal(item.score,"—");
    assert.equal(item.desc,"");
  }
});

test("does not pass through unsafe legacy image URLs", () => {
  const item = toOverlayItem({
    id: "legacy-unsafe", item_type: "game", title: "Unsafe",
    cover_url: null,
    metadata: { legacy: { cover: "javascript:alert(1)", title: "Unsafe" } }
  });
  assert.equal(item.cover, null);
});

test("public review uses attributed text, blocks arbitrary covers and safely maps hostile metadata",()=>{
 const dangerous={toString:"not callable",valueOf:"bad"};
 const item=toOverlayItem({id:"test",title:"Test",item_type:"game",personal_comment:"Review",personal_comment_author:"realmod",cover_url:"https://evil.test/track.jpg",metadata:{legacy:{meta:dangerous,sub:dangerous,appid:dangerous,tags:[dangerous,"ok"]},genre:dangerous,release_date:dangerous,genres:[dangerous]}});
 assert.equal(item.cover,null);assert.equal(item.desc,"@realmod: Review");assert.equal(item.comment_author,"realmod");assert.deepEqual(item.tags,["ok"]);assert.equal(item.meta,"");assert.equal(item.sub,"Игра");
});

test("public mapper passes only bounded alternate title strings for viewer search",()=>{
 const item=toOverlayItem({title:"Game",item_type:"game",metadata:{alternative_titles:["Другая игра",{},...Array(35).fill("a".repeat(120))],private_key:"not-public"}});
 assert.equal(item.alternative_titles.length,20);
 assert.equal(item.alternative_titles[0],"Другая игра");
 assert.ok(item.alternative_titles.every(s=>typeof s==="string"&&s.length<=80));
 assert.equal(Object.hasOwn(item,"metadata"),false);
});
