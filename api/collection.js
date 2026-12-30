const {readPages}=require("../lib/read-pages");
const {effectiveEnv}=require("../lib/feature-controls");
const { getSupabase, send, getSession, requireSameOrigin, checkRateLimit, method } = require("../lib/server");
const { normalizePersonalRating, normalizePersonalComment } = require("../lib/personal-review");
const { moderatorWrite } = require("../lib/moderator-access");
const { requireCollectionScope } = require("../lib/collection-scope");
const {sourceAllowed,validId,enabled}=require("../lib/catalog-providers");
const {sameCatalogItem}=require("../search-core");
const { normalizeCoverUrl, normalizeTitle, normalizeMetadata } = require("../lib/security");

function cleanCatalogIds(metadata,type,source,externalId){
 if(!metadata.catalog_ids)return metadata;
 const ids={};for(const [k,v] of Object.entries(metadata.catalog_ids))if(k!=="manual"&&sourceAllowed(type,k)&&validId(k,v))ids[k]=v;
 if(source==="manual")delete metadata.catalog_ids;
 else{if(validId(source,externalId))ids[source]=externalId;metadata.catalog_ids=ids;}
 return metadata;
}
function writeFailure(res,error){
  if(error.code==="42501")return send(res,403,{error:"MODERATOR_ACCESS_DENIED"});
  return send(res,error.code==="23505"?409:500,{error:error.code==="23505"?"DUPLICATE":"DATABASE_ERROR"});
}
function reviewLogin(session){ return typeof session.login === "string" && /^[a-z0-9_]{1,25}$/i.test(session.login) ? session.login.toLowerCase() : null; }
function invalidField(error) {
  return ["INVALID_COVER_URL", "INVALID_TITLE", "INVALID_METADATA", "METADATA_TOO_LARGE", "INVALID_PERSONAL_RATING", "INVALID_PERSONAL_COMMENT"].includes(error.message);
}

module.exports = async function handler(req, res) {
  if (!method(req, res, ["GET", "POST", "PUT", "DELETE"])) return;
  if (req.method !== "GET" && !requireSameOrigin(req, res)) return;
  const supabase = getSupabase();
  const session = getSession(req);
  const requestLimit = req.method === "GET" ? 120 : 40;
  if (!(await checkRateLimit(req, res, supabase, "collection_" + req.method.toLowerCase(), requestLimit, 60, session && session.sub))) return;
  const auth = await requireCollectionScope(req, res, supabase); if (!auth) return;
  const owner = auth.collectionId;

  if (req.method === "GET") {
    const { data, error } = await readPages(options=>supabase.from("collection_items").select("*",options)
      .eq("twitch_user_id", owner).order("item_type").order("title").order("id"));
    if (error) return send(res, 500, { error: "DATABASE_ERROR" });
    return send(res, 200, { items: data || [] });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    if (!["game", "movie"].includes(b.item_type)) return send(res, 400, { error: "INVALID_ITEM" });
    let title, cover_url, metadata, personal_rating, personal_comment;
    try {
      title = normalizeTitle(b.title);
      cover_url = normalizeCoverUrl(b.cover_url);
      metadata = normalizeMetadata(b.metadata);
      personal_rating = normalizePersonalRating(b.personal_rating);
      personal_comment = normalizePersonalComment(b.personal_comment);
    } catch (error) {
      return send(res, 400, { error: invalidField(error) ? error.message : "INVALID_ITEM" });
    }
    const source = b.external_source ?? "manual";
    if (!sourceAllowed(b.item_type,source)) return send(res,400,{error:"INVALID_EXTERNAL_SOURCE"});
    if (b.external_id != null && (typeof b.external_id !== "string" || b.external_id.length > 128)) return send(res,400,{error:"INVALID_EXTERNAL_ID"});
    if(!["manual","rawg","tmdb"].includes(source)&&(!enabled(b.item_type,await effectiveEnv(supabase)).includes(source)||!validId(source,b.external_id)))return send(res,400,{error:"INVALID_EXTERNAL_SOURCE"});
    metadata=cleanCatalogIds(metadata,b.item_type,source,b.external_id);
    const row = {
      twitch_user_id: owner, item_type: b.item_type, title,
      external_source: source,
      external_id: source === "manual" ? null : b.external_id || null,
      cover_url, metadata, personal_rating, personal_comment, personal_comment_author: personal_comment ? reviewLogin(auth.session) : null
    };
    if(process.env.CATALOG_V2_ENABLED==="true"){
      const existing=await readPages(options=>supabase.from("collection_items").select("id,item_type,title,external_id,external_source,metadata",options).eq("twitch_user_id",owner).eq("item_type",row.item_type).order("id"));
      if(existing.error)return send(res,500,{error:"DATABASE_ERROR"});
      if((existing.data||[]).some(x=>sameCatalogItem(x,row)))return send(res,409,{error:"DUPLICATE"});
    }
    const { data, error } = auth.moderator ? await moderatorWrite(supabase,auth,"insert",null,row) : await supabase.from("collection_items").insert(row).select("*").single();
    if (error) return writeFailure(res,error);
    return send(res, 201, { item: data });
  }

  const id = req.query?.id || (req.body && req.body.id);
  if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return send(res, 400, { error: "ITEM_ID_REQUIRED" });
  if (req.method === "DELETE") {
    const { data, error } = auth.moderator ? await moderatorWrite(supabase,auth,"delete",id) : await supabase.from("collection_items").delete().eq("id", id).eq("twitch_user_id", owner).select("id").maybeSingle();
    if (error) return writeFailure(res,error);
    if (!data) return send(res, 404, { error: "NOT_FOUND" });
    return send(res, 200, { ok: true });
  }

  const b = req.body || {}, patch = {};
  try {
    if (b.title !== undefined) patch.title = normalizeTitle(b.title);
    if (b.cover_url !== undefined) patch.cover_url = normalizeCoverUrl(b.cover_url);
    if (b.metadata !== undefined) patch.metadata = normalizeMetadata(b.metadata);
    if (b.personal_rating !== undefined) patch.personal_rating = normalizePersonalRating(b.personal_rating);
    if (b.personal_comment !== undefined) patch.personal_comment = normalizePersonalComment(b.personal_comment);
  } catch (error) {
    return send(res, 400, { error: invalidField(error) ? error.message : "INVALID_ITEM" });
  }
  if (b.personal_comment !== undefined) {
    const {data:current,error}=await supabase.from("collection_items").select("personal_comment,personal_comment_author").eq("id",id).eq("twitch_user_id",owner).maybeSingle();
    if(error)return send(res,500,{error:"DATABASE_ERROR"});
    if(!current)return send(res,404,{error:"NOT_FOUND"});
    if(patch.personal_comment===current.personal_comment && current.personal_comment_author)delete patch.personal_comment;
    else patch.personal_comment_author=patch.personal_comment ? reviewLogin(auth.session) : null;
  }
  if (b.item_type !== undefined) {
    if (!["game", "movie"].includes(b.item_type)) return send(res, 400, { error: "INVALID_ITEM_TYPE" });
    patch.item_type = b.item_type;
    const { data: current, error } = await supabase.from("collection_items").select("item_type,metadata").eq("id",id).eq("twitch_user_id",owner).maybeSingle();
    if(error) return send(res,500,{error:"DATABASE_ERROR"});
    if(!current) return send(res,404,{error:"NOT_FOUND"});
    if(current.item_type!==b.item_type){patch.external_source="manual";patch.external_id=null;patch.metadata={...(patch.metadata||current.metadata||{})};delete patch.metadata.catalog_ids;delete patch.metadata.appid;}
  }
  if (auth.delegated && (b.external_source !== undefined || b.external_id !== undefined)) {
    const { data: current, error } = await supabase.from("collection_items").select("item_type,external_source,external_id").eq("id",id).eq("twitch_user_id",owner).maybeSingle();
    if (error) return send(res, 500, { error: "DATABASE_ERROR" });
    if (!current) return send(res, 404, { error: "NOT_FOUND" });
    const type = patch.item_type || current.item_type;
    const source = b.external_source ?? patch.external_source ?? current.external_source;
    const externalId = b.external_id === undefined ? (patch.external_id === null ? null : current.external_id) : b.external_id;
    if (!sourceAllowed(type,source)) return send(res,400,{error:"INVALID_EXTERNAL_SOURCE"});
    if (externalId != null && (typeof externalId !== "string" || externalId.length > 128)) return send(res,400,{error:"INVALID_EXTERNAL_ID"});
    if(!["manual","rawg","tmdb"].includes(source)&&(source!==current.external_source||externalId!==current.external_id)&&(!enabled(type,await effectiveEnv(supabase)).includes(source)||!validId(source,externalId)))return send(res,400,{error:"INVALID_EXTERNAL_SOURCE"});
    patch.external_source = source;
    patch.external_id = source === "manual" ? null : externalId || null;
  }
  if(patch.metadata?.catalog_ids){
    const {data:current,error}=await supabase.from("collection_items").select("item_type,external_source,external_id").eq("id",id).eq("twitch_user_id",owner).maybeSingle();
    if(error)return send(res,500,{error:"DATABASE_ERROR"});if(!current)return send(res,404,{error:"NOT_FOUND"});
    patch.metadata=cleanCatalogIds(patch.metadata,patch.item_type||current.item_type,patch.external_source||current.external_source,patch.external_id===null?null:patch.external_id||current.external_id);
  }
  if (!Object.keys(patch).length) return send(res, 400, { error: "EMPTY_UPDATE" });
  patch.updated_at = new Date().toISOString();
  const { data, error } = auth.moderator ? await moderatorWrite(supabase,auth,"update",id,patch) : await supabase.from("collection_items").update(patch).eq("id", id)
    .eq("twitch_user_id", owner).select("*").maybeSingle();
  if (error) return writeFailure(res,error);
  if (!data) return send(res, 404, { error: "NOT_FOUND" });
  return send(res, 200, { item: data });
};

