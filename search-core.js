// Shared read-only search. Fuzzy results never establish identity or authorize writes.
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.SCSearch=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
  const TRANSLIT_MAP = {
    "а":"a","б":"b","в":"v","г":"g","д":"d","е":"e","ё":"e","ж":"zh","з":"z","и":"i","й":"y",
    "к":"k","л":"l","м":"m","н":"n","о":"o","п":"p","р":"r","с":"s","т":"t","у":"u","ф":"f",
    "х":"h","ц":"ts","ч":"ch","ш":"sh","щ":"sch","ъ":"","ы":"y","ь":"","э":"e","ю":"yu","я":"ya"
  };
  // Common names viewers use in Russian, phonetic spellings and abbreviations.
  // These are local aliases: search does not call an external AI service.
  const SEARCH_SYNONYM_GROUPS = [
    { match: ["witcher"], aliases: ["ведьмак", "ведьмак 3", "витчер", "вичер", "ведьмак дикая охота", "the witcher", "wicher"] },
    { match: ["elden ring"], aliases: ["элден ринг", "элденринг", "eldenring"] },
    { match: ["baldur", "baldur's gate"], aliases: ["балдурс гейт", "балдур гейт", "балдурс", "bg3", "балдур"] },
    { match: ["cyberpunk"], aliases: ["киберпанк", "кибер панк", "cyber punk"] },
    { match: ["silent hill"], aliases: ["сайлент хилл", "сайлентхилл"] },
    { match: ["red dead"], aliases: ["ред дед", "ред дед редемпшен", "rdr2", "рдр2"] },
    { match: ["hollow knight"], aliases: ["холлоу найт", "холлоу найт силксонг", "полый рыцарь"] },
    { match: ["stardew valley"], aliases: ["стардеу", "стардью", "стардеу валли", "стардью валли"] },
    { match: ["portal"], aliases: ["портал", "портал 2"] },
    { match: ["baldur's gate"], aliases: ["бг3"] }
  ];
  function normalize(str) {
    return (typeof str==="string"||typeof str==="number"?String(str):"").slice(0,2000).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/ё/g, "е").replace(/[^a-zа-я0-9\s]/gi, " ").replace(/\s+/g, " ").trim();
  }
  function transliterate(str) {
    let out = "";
    for (const ch of str) out += TRANSLIT_MAP[ch] !== undefined ? TRANSLIT_MAP[ch] : ch;
    return out;
  }
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    // Keep fuzzy matching inexpensive for long user input.
    if (Math.abs(a.length - b.length) > 3) return 4;
    const prev = new Array(b.length + 1), curr = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      curr[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
    }
    return prev[b.length];
  }
  function fuzzyTokenMatch(token, target) {
    if (!token || !target) return 0;
    if (target === token) return 1;
    if (target.startsWith(token)) return 0.94;
    if (target.includes(token)) return 0.86;
    if (token.length >= 3) {
      const distance = levenshtein(token, target);
      const allowed = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 1;
      if (distance <= allowed) return distance === 1 ? 0.78 : 0.68;
      const prefix = target.slice(0, Math.min(target.length, token.length + 1));
      if (levenshtein(token, prefix) <= (token.length >= 6 ? 2 : 1)) return 0.70;
    }
    return 0;
  }
  const EXTRA_GROUPS = [
    {match:["grand theft auto"],aliases:["gta","гта","гранд тефт авто"],query:"Grand Theft Auto",type:"game"},
    {match:["counter strike"],aliases:["cs","кс","контр страйк","контра"],query:"Counter-Strike",type:"game"},
    {match:["call of duty"],aliases:["cod","код","кол оф дьюти"],query:"Call of Duty",type:"game"},
    {match:["stalker","s t a l k e r"],aliases:["сталкер","stalker"],query:"S.T.A.L.K.E.R.",type:"game"},
    {match:["red dead redemption"],aliases:["rdr","рдр","ред дед редемпшен"],query:"Red Dead Redemption",type:"game"},
    {match:["matrix","матрица"],aliases:["matrix","матрица"],query:"The Matrix",type:"movie"},
    {match:["interstellar","интерстеллар"],aliases:["interstellar","интерстеллар"],query:"Interstellar",type:"movie"},
    {match:["dune","дюна"],aliases:["dune","дюна"],query:"Dune",type:"movie"},
    {match:["lord of the rings","властелин колец"],aliases:["lotr","властелин колец","лотр"],query:"The Lord of the Rings",type:"movie"},
    {match:["star wars","звездные войны"],aliases:["star wars","звездные войны"],query:"Star Wars",type:"movie"},
    {match:["the dark pictures anthology","dark pictures"],aliases:["dark pictures","дарк пикчерс"],query:"The Dark Pictures Anthology",type:"game"}
  ];
  const ROMANS={i:"1",ii:"2",iii:"3",iv:"4",v:"5",vi:"6",vii:"7",viii:"8",ix:"9",x:"10",xi:"11",xii:"12"};
  function romanNumbers(s){return s.replace(/\b(ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|i)\b(?=\s*$|\s*:)/g,x=>ROMANS[x]);}
  const numbers=s=>romanNumbers(s).match(/\d+/g)||[];
  function acronym(title){
    const words=romanNumbers(title).split(" ").filter(w=>w&&!["the","a","an","of","and","for","to","in","s"].includes(w));
    const last=words.at(-1),suffix=/^\d+$/.test(last||"")?last:"";
    if(suffix)words.pop();
    if(words.length<2||words.length>7)return [];
    const key=words.map(w=>w[0]).join("");
    return suffix?[key,key+" "+suffix,key+suffix]:[key];
  }
  // Static synonym entries are normalized once, not for each of thousands of records.
  const INDEX_ALIAS_GROUPS=[...SEARCH_SYNONYM_GROUPS,...EXTRA_GROUPS].map(group=>({...group,match:group.match.map(normalize),aliases:group.aliases.map(normalize).map(a=>({a,nums:numbers(a)}))}));
  function aliasesForTitle(title,type){
    const aliases=[...acronym(title)];
    const titleNums=numbers(title),seq=titleNums.at(-1);
    for(const group of INDEX_ALIAS_GROUPS){
      if(group.type&&type&&group.type!==type)continue;
      if(group.match.some(term=>title.includes(term))){
        for(const {a,nums:ns} of group.aliases){
          if(ns.some(n=>!titleNums.includes(n)))continue;
          aliases.push(a);
          if(seq&&!ns.length&&a.length<=25)aliases.push(a+" "+seq,a+seq);
        }
      }
    }
    const roman=romanNumbers(title);
    if(roman!==title)aliases.push(roman);
    return [...new Set(aliases.map(normalize).filter(Boolean))];
  }
  function buildSearchEntry(item,tabId,tabShort){
    const type=item.item_type||(tabId==="movies"?"movie":tabId==="games"?"game":null);
    const title=normalize(item.title),titleTr=normalize(transliterate(title)),metadata=item.metadata&&typeof item.metadata==="object"?item.metadata:{};
    const legacy=metadata.legacy&&typeof metadata.legacy==="object"?metadata.legacy:{};
    const original=normalize(item.original_title||metadata.original_title);
    const sub=normalize([item.sub,legacy.sub,metadata.genre,...(Array.isArray(metadata.genres)?metadata.genres:[])].filter(x=>typeof x==="string").join(" "));
    const meta=normalize([item.meta,metadata.release_date,metadata.released,item.external_source,item.external_id].filter(x=>typeof x==="string"||typeof x==="number").join(" "));
    const desc=normalize(item.desc||item.personal_comment);
    const tags=[...(Array.isArray(item.tags)?item.tags:[]),...(Array.isArray(metadata.tags)?metadata.tags:[]),...(Array.isArray(legacy.tags)?legacy.tags:[])].filter(x=>typeof x==="string").slice(0,100).map(normalize);
    const tagsTr=tags.map(t=>normalize(transliterate(t)));
    const aliases=[...new Set([...aliasesForTitle(title,type),...(original?[original,...aliasesForTitle(original,type)]:[]),...(Array.isArray(metadata.alternative_titles)?metadata.alternative_titles.slice(0,20).map(normalize):[])])];
    const aliasesTr=aliases.map(a=>normalize(transliterate(a)));
    const searchable=[...new Set([title,titleTr,...tags,...tagsTr,...aliases,...aliasesTr].flatMap(value=>value.split(" ")).filter(word=>word.length>=2))];
    return {item,tabId,tabShort,title,titleTr,sub,meta,desc,tags,tagsTr,aliases,aliasesTr,searchable,titleNumbers:new Set([...numbers(title),...numbers(original)]),numberSet:new Set([...numbers(title),...numbers(original),...numbers(meta)])};
  }
  const indexCache=new WeakMap();
  function cachedSearchEntry(item){
    const metadata=item.metadata||{},legacy=metadata.legacy||{};
    const key=[item.title,item.original_title,metadata.original_title,item.sub,legacy.sub,metadata.genre,metadata.genres,item.meta,metadata.release_date,metadata.released,item.external_source,item.external_id,item.desc,item.personal_comment,item.tags,metadata.tags,legacy.tags,metadata.alternative_titles,item.item_type];
    const previous=indexCache.get(item);
    if(previous&&key.every((v,i)=>v===previous.key[i]))return previous.entry;
    const entry=buildSearchEntry(item);indexCache.set(item,{key,entry});return entry;
  }
  // Search normalization is intentionally NOT an identity function: stripping
  // non-Latin characters could merge unrelated Japanese/Chinese titles.
  function identityTitle(value){
    return typeof value==="string"?value.trim().normalize("NFC").toLowerCase().replace(/\s+/gu," "):"";
  }
  function catalogIds(x){
    const validKeys=x?.item_type==="game"?["rawg","igdb","steam"]:x?.item_type==="movie"?["tmdb","omdb","wikidata"]:["rawg","igdb","steam","tmdb","omdb","wikidata"];
    const out=Object.create(null),linked=x?.metadata?.catalog_ids;
    for(const key of validKeys){if(linked&&Object.hasOwn(linked,key)&&typeof linked[key]==="string"&&linked[key])out[key]=linked[key];}
    if(x?.external_id&&validKeys.includes(x.external_source))out[x.external_source]=String(x.external_id);
    return out;
  }
  function conflictingCatalogIds(a,b){
    const left=catalogIds(a),right=catalogIds(b);
    return Object.keys(left).some(k=>Object.hasOwn(right,k)&&left[k]!==right[k]);
  }
  const releaseYear=x=>String(x?.metadata?.released||x?.metadata?.release_date||x?.metadata?.year||"").match(/^\d{4}/)?.[0];
  function compatibleReleaseYear(a,b){const x=releaseYear(a),y=releaseYear(b);return !x||!y||x===y;}
  function sameCatalogItem(a,b){
    if(!a||!b||a.item_type!==b.item_type||conflictingCatalogIds(a,b))return false;
    const left=catalogIds(a),right=catalogIds(b);
    if(Object.keys(left).some(k=>Object.hasOwn(right,k)))return true;
    const names=x=>[x.title,x.metadata?.original_title].map(identityTitle).filter(Boolean);
    if(!names(a).some(n=>names(b).includes(n)))return false;
    // Unverified titles are matched conservatively, with explicit years respected.
    if(!Object.keys(left).length||!Object.keys(right).length)return compatibleReleaseYear(a,b);
    if(a.external_source===b.external_source)return false;
    const date=x=>String(x.metadata?.released||x.metadata?.release_date||"");
    return /^\d{4}-\d{2}-\d{2}$/.test(date(a))&&date(a)===date(b);
  }
  // Private list arrays are replaced after every confirmed server mutation.
  // Cache only the last filter result so page navigation never repeats fuzzy scoring.
  function createCollectionFilter(){
    let previous=null;
    return (items,type,query)=>{
      if(previous&&previous.source===items&&previous.type===type&&previous.query===query)return previous.result;
      const category=items.filter(x=>x.item_type===type),result={category,items:filterItems(category,query)};
      previous={source:items,type,query,result};return result;
    };
  }
  function pageItems(items,requested=0,size=50){
    if(!Number.isSafeInteger(size)||size<1||size>100)throw new Error("INVALID_PAGE_SIZE");
    const totalPages=Math.max(1,Math.ceil(items.length/size));
    const page=Math.min(totalPages-1,Math.max(0,Number.isSafeInteger(requested)?requested:0));
    return {page,totalPages,items:items.slice(page*size,(page+1)*size)};
  }
  function filterItems(items,query){
    const q=normalize(query);
    if(!q)return items;
    return items.map((item,i)=>({item,i,score:scoreEntry(cachedSearchEntry(item),q)})).filter(x=>x.score>35).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.item);
  }
  const CATALOG_HINTS=[
    ...EXTRA_GROUPS,
    {type:"game",query:"The Witcher",aliases:["ведьмак","витчер","вичер","witcher"]},
    {type:"game",query:"Cyberpunk",aliases:["киберпанк","кибер панк","cyberpunk","cyber punk"]},
    {type:"game",query:"Elden Ring",aliases:["элден ринг","элденринг","eldenring"]},
    {type:"game",query:"Baldur's Gate",aliases:["балдурс гейт","балдур гейт","bg","бг"]},
    {type:"game",query:"Silent Hill",aliases:["сайлент хилл","сайлентхилл"]},
    {type:"game",query:"Portal",aliases:["портал"]},
    {type:"game",query:"Hollow Knight",aliases:["холлоу найт","полый рыцарь"]},
    {type:"game",query:"Stardew Valley",aliases:["стардеу","стардью","стардеу валли","стардью валли"]}
  ];
  function catalogQuery(query,type){
    const q=normalize(query),tr=normalize(transliterate(q));
    for(const group of CATALOG_HINTS){
      if(group.type!==type)continue;
      for(const value of group.aliases){
        const alias=normalize(value),aTr=normalize(transliterate(alias));
        if(q===alias||tr===aTr)return group.query;
        for(const [input,key] of [[q,alias],[tr,aTr]]){
          const suffix=input.startsWith(key)?input.slice(key.length).trim():"";
          if(suffix&&/^(?:\d{1,4}|i{1,3}|iv|v|vi{0,3}|ix|x)$/.test(suffix)){
            let num=ROMANS[suffix]||suffix;
            if(group.query==="Grand Theft Auto")num=Object.keys(ROMANS).find(k=>ROMANS[k]===num)?.toUpperCase()||num;
            return group.query+" "+num;
          }
        }
      }
    }
    // Only expand a typo when it uniquely identifies a known search hint.
    if(q.length>=5){
      const possible=new Map();
      for(const group of CATALOG_HINTS.filter(g=>g.type===type)){
        for(const value of group.aliases){
          const a=normalize(value),aTr=normalize(transliterate(a)),distance=Math.min(levenshtein(q,a),levenshtein(tr,aTr));
          if(distance<=(q.length>=9?2:1))possible.set(group.query,Math.min(possible.get(group.query)??Infinity,distance));
        }
      }
      const ranked=[...possible].sort((a,b)=>a[1]-b[1]);
      if(ranked.length&&(ranked.length===1||ranked[0][1]<ranked[1][1]))return ranked[0][0];
    }
    return String(query||"").trim();
  }
  function filterAccounts(accounts,query){
    const q=normalize(query);
    if(!q)return accounts;
    if(/^\d+$/.test(q))return accounts.filter(x=>String(x.twitch_user_id||"").includes(q));
    return accounts.map((item,i)=>({item,i,score:Math.max(...[item.display_name,item.twitch_login,item.access_status].map(title=>scoreEntry(buildSearchEntry({title}),q)))})).filter(x=>x.score>35).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.item);
  }
  let lastQuery=null;
  function prepareQuery(query){
    if(lastQuery?.raw===query)return lastQuery;
    const q=romanNumbers(normalize(query).slice(0,120)),qTr=normalize(transliterate(q));
    lastQuery={raw:query,q,qTr,tokenMemo:new Map(),distanceMemo:new Map(),nums:numbers(q),numeric:/^[0-9 ]+$/.test(q),tokens:q.split(" ").filter(Boolean),tokensTr:qTr.split(" ").filter(Boolean)};
    return lastQuery;
  }
  function memoScore(cache,a,b,calculate){
    const key=a+"\0"+b;
    if(cache.has(key))return cache.get(key);
    const value=calculate(a,b);
    // Keep per-query memory bounded even for very large collections.
    if(cache.size<40000)cache.set(key,value);
    return value;
  }
  function scoreEntry(entry, query) {
    const {q,qTr,nums,numeric,tokens,tokensTr,tokenMemo,distanceMemo}=prepareQuery(query);
    const distance=(a,b)=>memoScore(distanceMemo,a,b,levenshtein);
    const fuzzy=(a,b)=>memoScore(tokenMemo,a,b,fuzzyTokenMatch);
    if (!q) return 0;
    if(nums.some(n=>!(numeric||n.length===4?entry.numberSet:entry.titleNumbers).has(n)))return 0;
    let total = 0;
    if (entry.title === q || entry.titleTr === qTr) total += 1400;
    if (entry.title.startsWith(q) || entry.titleTr.startsWith(qTr)) total += 900;
    if (entry.title.includes(q) || entry.titleTr.includes(qTr)) total += 650;
    for (const alias of entry.aliases) {
      if (alias === q || alias === qTr) total = Math.max(total, 1250);
      else if (alias.includes(q)) total = Math.max(total, 920);
      else if (q.length >= 4 && distance(q, alias) <= (q.length >= 7 ? 2 : 1)) total = Math.max(total, 760);
    }
    for (const alias of entry.aliasesTr) {
      if (alias === qTr) total = Math.max(total, 1250);
      else if (alias.includes(qTr)) total = Math.max(total, 900);
      else if (qTr.length >= 4 && distance(qTr, alias) <= 1) total = Math.max(total, 740);
    }
    for (const tag of entry.tags) {
      if (tag === q) total += 900;
      else if (tag.startsWith(q)) total += 550;
      else if (tag.includes(q)) total += 420;
      else if (q.length >= 4 && distance(q, tag) <= (q.length >= 7 ? 2 : 1)) total += 360;
    }
    for (const tag of entry.tagsTr) {
      if (tag === qTr) total += 850;
      else if (tag.startsWith(qTr)) total += 500;
      else if (tag.includes(qTr)) total += 380;
    }

    // Score each query word independently, so several small typos do not
    // cause the whole phrase to fail. Ignore tiny filler words.
    const searchable=entry.searchable;
    let matchedTokens = 0;
    let tokenScore = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i], tokTr = tokensTr[i] || tok;
      if (tok.length < 2) continue;
      let best = 0;
      for (const word of searchable) {
        best = tokens.length===1&&tok.length<4?Math.max(best,word.includes(tok)||word.includes(tokTr)?0.9:0):Math.max(best,fuzzy(tok,word),tokTr===tok?0:fuzzy(tokTr,word));
      }
      if (best > 0) {
        matchedTokens++;
        tokenScore += best;
      } else if (entry.sub.includes(tok) || entry.meta.includes(tok) || entry.desc.includes(tok) ||
                 entry.sub.includes(tokTr) || entry.desc.includes(tokTr)) {
        matchedTokens += 0.5;
        tokenScore += 0.35;
      }
    }
    total += tokenScore * 190;
    if (tokens.length > 1 && matchedTokens >= Math.max(1, tokens.filter(t => t.length >= 2).length * 0.7)) {
      total += 320;
    }
    return total;
  }

  return {normalize,transliterate,levenshtein,fuzzyTokenMatch,buildSearchEntry,scoreEntry,filterItems,pageItems,createCollectionFilter,catalogQuery,filterAccounts,sameCatalogItem,identityTitle,catalogIds,conflictingCatalogIds,compatibleReleaseYear};
});

