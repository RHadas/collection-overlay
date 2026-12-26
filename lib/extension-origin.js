const GITHUB_PAGES_ORIGIN = "https://rhadas.github.io";

function isAllowedExtensionOrigin(origin) {
  if (typeof origin !== "string" || !origin) return false;
  if (origin === GITHUB_PAGES_ORIGIN) return true;
  if (/^https:\/\/collection-overlay(?:-[a-z0-9-]+)?-mrnovgorodov-2382\.vercel\.app$/i.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.ext-twitch\.tv$/i.test(origin)) return true;

  // Twitch Local Test origins documented by Twitch, plus localhost HTTP(S)
  // origins used by local HTTPS development servers.
  if (/^https:\/\/localhost\.twitch\.tv:\d{1,5}$/i.test(origin)) return true;
  if (/^http:\/\/localhost\.rig\.twitch\.tv:\d{1,5}$/i.test(origin)) return true;
  if (/^https:\/\/(?:m|www)-localhost\.twitch\.tech:\d{1,5}$/i.test(origin)) return true;
  if (/^https?:\/\/localhost:\d{1,5}$/i.test(origin)) return true;
  return false;
}

function setExtensionCors(req, res) {
  const origin = String(req && req.headers && req.headers.origin || "");
  if (!isAllowedExtensionOrigin(origin)) return false;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  return true;
}

module.exports = { isAllowedExtensionOrigin, setExtensionCors };
