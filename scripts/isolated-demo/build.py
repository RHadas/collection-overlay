from pathlib import Path
import re, json, base64, argparse
here=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description="Build an offline, fixture-only Streamer Collection test stand")
parser.add_argument("--catalog",type=Path,default=here.parent.parent)
parser.add_argument("--media",type=Path,help="local media-service directory from PR #32 (optional)")
parser.add_argument("--out",type=Path,required=True)
args=parser.parse_args()
catalog=args.catalog.resolve(); media=args.media.resolve() if args.media else None
mock=(here/'demo-backend.js').read_text()
init='''<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'">
<script>
window.Twitch={ext:{onAuthorized(cb){queueMicrotask(()=>cb({channelId:parent.SCDemoBackend.owner}));}}};
window.__demoRequestCount=0;
window.fetch=async (url,options={})=>{window.__demoRequestCount++;if(options.signal?.aborted)throw new DOMException("Aborted","AbortError");const r=parent.SCDemoBackend.route(url,options);return new Response(JSON.stringify(r.body),{status:r.status,headers:{"Content-Type":"application/json"}});};
window.__demoLocale=parent.SCDemo.lang;
document.addEventListener("click",event=>{const a=event.target.closest("a[href]");if(a){event.preventDefault();if(a.id==="creatorConsoleLink")parent.SCDemo.open("creator");else parent.SCDemo.announce("Внешние ссылки в тестовом стенде отключены.");}},true);
</script>'''
def transform(src, directory, scope):
 html=src.read_text()
 html=re.sub(r'<link\b[^>]*href="https://[^"]+"[^>]*>', '', html, flags=re.I)
 html=re.sub(r'<script\s+src="https://[^"]+"[^>]*>\s*</script>', '', html, flags=re.I)
 def inline(m):
  name=m.group(1).split('?')[0].split('/')[-1]
  path=directory/name
  script=path.read_text()
  if name=="sc-i18n.js":
   script=script.replace('explicit:params.get("sc_lang")','explicit:window.__demoLocale')
   script,count=re.subn(r'function persistLocale\(next\)\{[\s\S]*?\n\}\nfunction setLocale', 'function persistLocale(next){parent.SCDemo.rememberLocale(next);}\nfunction setLocale',script,count=1)
   if count!=1: raise ValueError('locale fixture persistence hook missing')
  if name=="viewer.js":
   # Keep the actual Twitch-mode UI inside the simulated stream.
   script=script.replace('const IS_TWITCH_MODE = window.self !== window.top;', 'const IS_TWITCH_MODE = true;')
  if '</script' in script.lower():raise ValueError(name)
  return '<script>'+script+'</script>'
 html=re.sub(r'<script\s+src="([^"]+)"[^>]*>\s*</script>',inline,html)
 html=re.sub(r'<head>', '<head>'+init,html,count=1,flags=re.I)
 logo=base64.b64encode((catalog/'tmdb-logo.svg').read_bytes()).decode()
 html=html.replace('src="tmdb-logo.svg"','src="data:image/svg+xml;base64,'+logo+'"')
 # Remove all navigation writes, not just ordinary anchors. Do not retain the legacy localStorage cleanup.
 html=re.sub(r'location\.href="/api/auth-twitch[^"]*"', 'parent.SCDemo.announce("Вход Twitch имитируется.")', html)
 html=html.replace('location.href="/creator.html"','parent.SCDemo.open("creator")')
 html=html.replace('try { for(const key of ["admin_rawgKey","admin_tmdbKey","admin_ghToken"]) localStorage.removeItem(key); } catch (_) {}','')
 if scope=='media':
  html=html.replace('Черновик отправлен в личный Telegram. Канал ещё не получил публикацию.','ТЕСТ: статус изменён локально. Telegram не получил ничего.')
  html=html.replace('Draft sent to private Telegram. Nothing published to the channel.', 'TEST: status updated locally. Nothing was sent to Telegram.')
  html=html.replace('Введите пароль Media Center, заданный в Vercel. Пароль не сохраняется в браузере.','Тестовый доступ; настоящий пароль не нужен.')
  # Synthetic submission: keep the iframe sandbox without allow-forms and
  # the CSP form-action none. Native navigation/submission stays blocked.
  html=html.replace('</body>', '''<script>
  for(const form of document.querySelectorAll("form")){
    const submit=()=>{if(form.checkValidity())form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));};
    form.addEventListener("click",event=>{const b=event.target.closest('button:not([type]),button[type="submit"]');if(b){event.preventDefault();submit();}});
    form.addEventListener("keydown",event=>{if(event.key==="Enter"&&event.target.tagName==="INPUT"){event.preventDefault();submit();}});
  }
  document.getElementById("secret").value="demo";
  document.getElementById("login").dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
  </script></body>''')
 return html
sources=[('creator',catalog,'creator.html'),('admin',catalog,'admin.html'),('viewer',catalog,'index.html'),('config',catalog,'config.html')]
if media: sources.append(('media',media,'media-center.html'))
panels={k:transform(d/f,d,k) for k,d,f in sources}
def safe_json(val):return json.dumps(val,ensure_ascii=False).replace('<','\\u003c').replace('>','\\u003e').replace('&','\\u0026')
head='''<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Streamer Collection — изолированный тест Catalog V2</title><style>
:root{color-scheme:dark;--bg:#0b0e14;--panel:#111722;--line:#263245;--text:#e5edf6;--muted:#a0aec0;--blue:#6aa7ff}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,sans-serif;min-height:100vh}header{position:sticky;top:0;z-index:5;background:#0f1520;border-bottom:1px solid var(--line);padding:14px 20px;display:grid;gap:12px}.headerrow{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.logo{width:39px;height:39px;border:1px solid #41628f;display:grid;place-items:center;font:700 19px monospace;letter-spacing:-1px;color:#c9dcf9}.title{font:600 16px system-ui}.sub{color:var(--muted);font-size:12px}.badge{background:#1b332a;color:#a6e3ba;border:1px solid #305747;padding:4px 8px;border-radius:4px;font-size:12px;margin-left:auto}nav{display:flex;gap:7px;flex-wrap:wrap}button{background:#162233;color:#e5edf6;border:1px solid #33425a;border-radius:5px;padding:8px 11px;font:600 12px system-ui;cursor:pointer}button.active{background:#21446c;color:#fff;border-color:#76aefb}button:hover{border-color:var(--blue)}button:focus-visible{outline:2px solid #aacdff;outline-offset:3px}.right{margin-left:auto}.help{font-size:12px;color:#a9b5c5;display:flex;flex-wrap:wrap;gap:12px;align-items:center}.help b{color:#c7e0ff}main{padding:10px 12px}.framewrap{border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#0a0c10}.framewrap.viewer-preview{position:relative;min-height:680px;height:calc(100vh - 163px);padding:56px 12px 12px;background:radial-gradient(ellipse at 60% 38%,#18202b,#0b0e14 65%)}.framewrap.viewer-preview iframe{width:min(100%,440px);height:min(680px,100%);min-height:0;border:1px solid #33425a;border-radius:4px;box-shadow:0 12px 30px #0008;animation:open-left .2s ease-out}.viewer-launcher{position:absolute;top:10px;right:12px;width:42px;height:42px;padding:0;display:grid;place-items:center;font:700 15px monospace;border-color:#58749c;background:#111722;color:#dcecff;box-shadow:0 5px 16px #0008}.viewer-launcher[aria-expanded="true"]{border-color:#6aa7ff;background:#21446c}.viewer-stage-label{position:absolute;top:16px;left:12px;font-size:12px;color:#a0aec0;max-width:calc(100% - 78px)}@keyframes open-left{from{transform:translateX(-12px);opacity:0}to{transform:none;opacity:1}}iframe{display:block;width:100%;height:calc(100vh - 163px);min-height:580px;border:0;background:#0a0c10}[hidden]{display:none!important}#info{min-height:18px;color:#a7d2f9;font-size:12px}@media(max-width:700px){header{position:static;padding:11px}main{padding:4px}.badge{margin-left:0}iframe{height:850px;min-height:650px}.framewrap.viewer-preview{height:min(700px,calc(100dvh - 160px));min-height:440px;padding:56px 6px 6px}.framewrap.viewer-preview iframe{height:100%;min-height:0}.right{margin-left:0}}
</style></head><body><header><div class="headerrow"><div class="logo">SC</div><div><div class="title">Streamer Collection — тестовый стенд</div><div class="sub">Catalog V2 · PR #31 / Media Center · PR #32</div></div><div class="badge">Локальный деморежим · только тестовые данные</div></div><nav id="nav" aria-label="Интерфейсы"><button data-panel="creator">Creator Console</button><button data-panel="admin">Master Admin</button><button data-panel="viewer">Viewer Overlay</button><button data-panel="config">Config</button><button data-panel="media">Media Center</button><button id="reset" class="right">Сбросить тестовые данные</button></nav><div class="help"><b>Без Twitch, Vercel, Supabase и Telegram.</b><span id="hint"></span><span id="info" role="status"></span></div></header><main><div class="framewrap"><span id="viewerStageLabel" class="viewer-stage-label" hidden>Имитация видеоплеера Twitch</span><button id="viewerLauncher" class="viewer-launcher" type="button" aria-label="Открыть коллекцию" title="Открыть / закрыть коллекцию" aria-expanded="false" aria-controls="panel" hidden>SC</button><iframe id="panel" title="Тестовый интерфейс Streamer Collection" sandbox="allow-scripts allow-same-origin allow-modals"></iframe></div></main>'''
if not media: head=head.replace('<button data-panel="media">Media Center</button>','')
# Main document also forbids external resources. Child scripts and API routes
# are inline fixtures, so no browser network, login or tokens are needed.
head=head.replace('<head>', """<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'">""",1)
search=(catalog/'search-core.js').read_text(); bulk=(catalog/'bulk-import.js').read_text()
boot='''const panels=PANELS;const hints={creator:"Попробуй ROUTINE, гта 5, фильмы / игры, добавить запись и повторить добавление.",admin:"Открой раздел 05: проверь отдельные переключатели, общую паузу и тестовый мониторинг источников.",viewer:"Нажми SC справа — компактная панель откроется слева. Кнопка имитирует управление Twitch.",config:"Счётчики связаны с демо-коллекцией владельца.",media:"Создай или измени черновик. Отправка на подтверждение только меняет тестовый статус."};let current="creator";const langs={};const f=document.getElementById("panel"),info=document.getElementById("info"),viewerLauncher=document.getElementById("viewerLauncher"),viewerStageLabel=document.getElementById("viewerStageLabel");
function showViewer(open){f.hidden=!open;viewerLauncher.setAttribute("aria-expanded",String(open));viewerLauncher.setAttribute("aria-label",open?"Закрыть коллекцию":"Открыть коллекцию");}
window.SCDemo={get lang(){return langs[current]||"ru"},open(key){if(!panels[key])return;current=key;f.parentElement.classList.toggle("viewer-preview",key==="viewer");viewerLauncher.hidden=viewerStageLabel.hidden=key!=="viewer";if(key==="viewer")showViewer(false);else f.hidden=false;document.querySelectorAll("[data-panel]").forEach(b=>b.classList.toggle("active",b.dataset.panel===key));document.getElementById("hint").textContent=hints[key];info.textContent="";f.srcdoc=panels[key];},rememberLocale(value){langs[current]=value},announce(message){info.textContent=message}};
document.getElementById("nav").addEventListener("click",e=>{const b=e.target.closest("[data-panel]");if(b)SCDemo.open(b.dataset.panel)});
viewerLauncher.onclick=()=>showViewer(viewerLauncher.getAttribute("aria-expanded")!=="true");
document.getElementById("reset").onclick=()=>{if(confirm("Сбросить только локальные тестовые записи?")){SCDemoBackend.reset();SCDemo.open(current)}};
SCDemo.open("creator");'''.replace('PANELS',safe_json(panels),1)
out=args.out.resolve()
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(head+'<script>'+search+'</script><script>'+bulk+'</script><script>'+mock+'</script><script>'+boot+'</script></body></html>')
print(out, out.stat().st_size)
for k,v in panels.items(): (out.parent/f'{k}.fixture.html').write_text(v)
