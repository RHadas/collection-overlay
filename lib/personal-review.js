const MAX_PERSONAL_COMMENT_LENGTH = 1000;

// Explicit personal fields are never read from catalog or legacy metadata.
function normalizePersonalRating(value) {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 1 || value > 10) throw new Error("INVALID_PERSONAL_RATING");
  return value;
}
function normalizePersonalComment(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || value.length > MAX_PERSONAL_COMMENT_LENGTH ||
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) throw new Error("INVALID_PERSONAL_COMMENT");
  return value.replace(/\r\n?/g,"\n").trim() || null;
}
function completionStatus(type) {
  return type === "movie" ? "Просмотрено" : "Пройдено";
}
module.exports={MAX_PERSONAL_COMMENT_LENGTH,normalizePersonalRating,normalizePersonalComment,completionStatus};
