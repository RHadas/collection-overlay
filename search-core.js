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
      .replace(/ё/g, "е").normalize("NFC").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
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
  // One adjacent transposition is a common typing mistake. Short input is
  // literal-prefix only; never let a one-letter typo match the whole collection.
  function typoDistance(a,b){
    if(a.length===b.length){
      let i=0;while(i<a.length&&a[i]===b[i])i++;
      if(i+1<a.length&&a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))return 1;
    }
    return levenshtein(a,b);
  }
  function fuzzyTokenMatch(token, target) {
    if (!token || !target) return 0;
    if (target === token) return 1;
    if (target.startsWith(token)) return 0.94;
    if (token.length < 3) return 0;
    if (target.includes(token)) return 0.86;
    if (token.length < 4 || /^\d+$/.test(token)||/^\d+$/.test(target))return 0;
    const allowed = token.length >= 8 ? 2 : 1;
    const distance = typoDistance(token, target);
    if (distance <= allowed) return distance === 1 ? 0.78 : 0.68;
    if(token.length>=5&&target.length>token.length){
      if(typoDistance(token,target.slice(0,token.length))<=allowed)return 0.70;
    }
    return 0;
  }
  const FILLER=new Set(["the","a","an","of","and","for","to","in","s","и","в","на","из","для"]);
  const meaningful=words=>{const keep=words.filter(w=>!FILLER.has(w));return keep.length?keep:words;};
  const withoutArticle=s=>s.replace(/^(the|a|an) +/,"");
  const wordsOf=values=>[...new Set(values.flatMap(x=>meaningful(x.split(" ").filter(Boolean))))];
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
    const meta=normalize([item.meta,metadata.release_date,metadata.released,metadata.year,item.external_source,item.external_id].filter(x=>typeof x==="string"||typeof x==="number").join(" "));
    const tags=[...(Array.isArray(item.tags)?item.tags:[]),...(Array.isArray(metadata.tags)?metadata.tags:[]),...(Array.isArray(legacy.tags)?legacy.tags:[])].filter(x=>typeof x==="string").slice(0,100).map(normalize);
    const suppliedAliases=[...(Array.isArray(item.alternative_titles)?item.alternative_titles:[]),...(Array.isArray(metadata.alternative_titles)?metadata.alternative_titles:[])].slice(0,40).map(normalize).filter(Boolean);
    const titleForms=[...new Set([title,titleTr,original,normalize(transliterate(original)),...suppliedAliases,...suppliedAliases.map(x=>normalize(transliterate(x)))].filter(Boolean).map(withoutArticle))];
    const aliases=[...new Set([...aliasesForTitle(title,type),...(original?[original,...aliasesForTitle(original,type)]:[]),...suppliedAliases])];
    const aliasForms=[...new Set(aliases.flatMap(a=>[withoutArticle(a),withoutArticle(normalize(transliterate(a)))]).filter(Boolean))];
    const titleWords=wordsOf([...titleForms,...aliasForms]);
    const metadataWords=wordsOf([sub,normalize(transliterate(sub)),...tags,...tags.map(t=>normalize(transliterate(t)))]);
    return {item,tabId,tabShort,title,titleTr,aliases,titleForms,aliasForms,titleWords,metadataWords,titleNumbers:new Set([...numbers(title),...numbers(original),...suppliedAliases.flatMap(numbers)]),numberSet:new Set([...numbers(title),...numbers(original),...suppliedAliases.flatMap(numbers),...numbers(meta)])};
  }
  const indexCache=new WeakMap();
  function cachedSearchEntry(item){
    const metadata=item.metadata||{},legacy=metadata.legacy||{};
    const key=[item.title,item.original_title,metadata.original_title,item.sub,legacy.sub,metadata.genre,metadata.genres,item.meta,metadata.release_date,metadata.released,metadata.year,item.external_source,item.external_id,item.tags,metadata.tags,legacy.tags,item.alternative_titles,metadata.alternative_titles,item.item_type];
    const previous=indexCache.get(item);
    if(previous&&key.every((v,i)=>v===previous.key[i]))return previous.entry;
    const entry=buildSearchEntry(item);indexCache.set(item,{key,entry});return entry;
  }
  // Search normalization is intentionally NOT an identity function: removing
  // punctuation or accents could merge unrelated titles.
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
    const normalized=romanNumbers(normalize(query).slice(0,120)),q=withoutArticle(normalized),qTr=normalize(transliterate(q));
    const tokens=meaningful(q.split(" ").filter(Boolean));
    lastQuery={raw:query,q,qTr,forms:q===qTr?[q]:[q,qTr],tokenMemo:new Map(),phraseMemo:new Map(),nums:numbers(q),numeric:/^[0-9 ]+$/.test(q),tokens};
    return lastQuery;
  }
  function memoScore(cache,a,b,calculate){
    const key=a+"\0"+b;
    if(cache.has(key))return cache.get(key);
    const value=calculate(a,b);
    if(cache.size<40000)cache.set(key,value);
    return value;
  }
  function phraseScore(forms,queries,base,memo){
    let high=0;
    for(const text of forms){
      for(const query of queries){
        if(!query)continue;
        if(text===query)return base;
        else if(text.startsWith(query))high=Math.max(high,base-300+Math.min(50,query.length/text.length*50));
        else if(query.length>=3&&text.includes(query))high=Math.max(high,base-400);
        else if(query.length>=4&&Math.abs(query.length-text.length)<=2&&memoScore(memo,query,text,typoDistance)<=(query.length>=8?2:1))high=Math.max(high,base-500);
      }
    }
    return high;
  }
  function scoreEntry(entry, query, {catalog=false}={}) {
    const {q,forms,nums,numeric,tokens,tokenMemo,phraseMemo}=prepareQuery(query);
    if (!q) return 0;
    if(nums.some(n=>!(numeric||n.length===4?entry.numberSet:entry.titleNumbers).has(n)))return 0;
    if(numeric)return nums.length?800:0;
    const titleScore=phraseScore(entry.titleForms,forms,1600,phraseMemo);
    if(titleScore>=1400)return titleScore;
    const phrase=Math.max(titleScore,phraseScore(entry.aliasForms,forms,1400,phraseMemo));
    if(phrase)return phrase;
    // Every significant token must match a title/alias or (collection only)
    // an explicit genre/tag. Comments, generic status and provider metadata
    // are not title evidence. Filler words such as "the" are never sufficient.
    let matched=0,total=0,weak=0;
    const textTokens=tokens.filter(t=>!/^\d+$/.test(t));
    for(const tok of tokens){
      if(/^\d+$/.test(tok)){total+=1;continue;}
      const tr=normalize(transliterate(tok));
      let best=0,near=false;
      for(const word of entry.titleWords){
        const hit=Math.max(memoScore(tokenMemo,tok,word,fuzzyTokenMatch),tr===tok?0:memoScore(tokenMemo,tr,word,fuzzyTokenMatch));
        best=Math.max(best,hit);
        // Long, severely mistyped word may be considered only when two
        // other meaningful words already independently match the title.
        if(textTokens.length>=3&&tok.length>=7&&word.length>=7&&Math.abs(tok.length-word.length)<=3&&word.startsWith(tok.slice(0,4)))near=true;
      }
      if(!best&&!catalog&&tok.length>=3){
        if(entry.metadataWords.some(w=>w===tok||w===tr||w.startsWith(tok)||w.startsWith(tr)))best=0.6;
      }
      if(best){matched++;total+=best;}
      else if(near){weak++;total+=0.4;}
      else return 0;
    }
    if(weak&&(weak>1||matched<2))return 0;
    return total?400+Math.round(300*total/Math.max(1,tokens.length))+Math.min(100,tokens.length*25):0;
  }
  // The actual API and offline stand share the same strict title/alias gate.
  // Never fill an empty results list with unrelated provider suggestions.
  function rankCatalogSuggestions(query,items,limit=8,expanded=query){
    return items.filter(x=>x&&x.title&&x.external_id).map((x,i)=>{
      const entry=cachedSearchEntry(x);
      return {x,i,relevance:Math.max(scoreEntry(entry,query,{catalog:true}),expanded===query?0:scoreEntry(entry,expanded,{catalog:true}))};
    }).filter(row=>row.relevance>35).sort((a,b)=>b.relevance-a.relevance||a.i-b.i).slice(0,limit).map(row=>row.x);
  }

  return {normalize,transliterate,levenshtein,fuzzyTokenMatch,buildSearchEntry,scoreEntry,filterItems,rankCatalogSuggestions,pageItems,createCollectionFilter,catalogQuery,filterAccounts,sameCatalogItem,identityTitle,catalogIds,conflictingCatalogIds,compatibleReleaseYear};
});

