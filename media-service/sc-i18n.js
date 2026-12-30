// UI-only locale preference. Never translate user titles, comments or stored records.
(function(root){
"use strict";
const entries=[["Черновики", "Drafts"], ["На подтверждении", "Pending approval"], ["Опубликовано", "Published"], ["Требуют проверки", "Needs review"], ["Редактор публикации", "Post editor"], ["+ Новый", "+ New"], ["Внутренний заголовок", "Internal title"], ["Полный текст RU / EN", "Full post text RU / EN"], ["Фото из бота (необязательно)", "Bot photo (optional)"], ["Идентификатор из личного чата с ботом", "Photo ID from private bot chat"], ["Только после фактического запуска на Twitch", "Only after actual Twitch launch"], ["Предпросмотр текста", "Text preview"], ["Введите текст публикации", "Enter post text"], ["Сохранить черновик", "Save draft"], ["Очередь публикаций", "Post queue"], ["Добавить 8 стартовых постов", "Add 8 starter posts"], ["Проверить и подключить бота", "Verify and connect bot"], ["Привязать Telegram владельца", "Pair owner Telegram"], ["Страница", "Page"], ["Счётчики этой страницы", "Counts on this page"], ["← Назад", "← Back"], ["Вперёд →", "Next →"], ["Черновик", "Draft"], ["Ожидает подтверждения", "Awaiting approval"], ["Отправляется / проверьте канал", "Sending / check channel"], ["Отклонено", "Rejected"], ["Результат не подтверждён", "Result unconfirmed"], ["Очередь пока пуста.", "Queue is empty."], ["Владелец привязан", "Owner paired"], ["Бот подключён", "Bot connected"], ["Не подключён", "Not connected"], ["После запуска Twitch", "After Twitch launch"], ["Автоуведомление: ", "Scheduled review: "], ["Редактировать", "Edit"], ["Отправить повторно", "Send again"], ["На подтверждение", "Request approval"], ["Открыть публикацию", "Open published post"], ["Войти", "Sign in"], ["Пароль", "Password"], ["Доступ подтверждён.", "Access verified."], ["Вы вышли.", "Signed out."], ["Черновик сохранён. Ничего не опубликовано.", "Draft saved. Nothing published."], ["Черновик отправлен в личный Telegram. Канал ещё не получил публикацию.", "Draft sent to private Telegram. Nothing published to the channel."], ["Streamer Collection действительно одобрен и доступен в каталоге Twitch?", "Is Streamer Collection actually approved and available in the Twitch catalog?"], ["Отправить черновик владельцу для подтверждения?", "Send the draft to the owner for approval?"],
["ИГРЫ","GAMES"],["ФИЛЬМЫ","FILMS"],["Игры","Games"],["Фильмы","Films"],["Игра","Game"],["Фильм","Film"],["Пройдено","Completed"],["Просмотрено","Watched"],
["Найти","Search"],["Добавить","Add"],["Добавить файл","Add file"],["Файл не выбран","No file selected"],["Отмена","Cancel"],["Очистить","Clear"],["Обновить","Refresh"],["Закрыть","Close"],["Назад","Back"],["Вперёд","Next"],["← НАЗАД","← BACK"],["Повторить","Retry"],
["Название","Title"],["Название игры или фильма","Game or film title"],["Тип записи","Record type"],["Тип списка","List type"],["Авто — смешанный список","Auto — mixed list"],["Игры (RAWG)","Games (catalog)"],["Фильмы (TMDB)","Films (catalog)"],["Статус","Status"],["Личная оценка","Personal rating"],["Без оценки","Not rated"],["Комментарий для зрителей","Comment for viewers"],["Комментарий для зрителей (необязательно)","Comment for viewers (optional)"],["Твоё мнение о записи","Your thoughts on this item"],["Источник","Source"],["Необязательно","Optional"],
["Войти как модератор","Sign in as moderator"],["Войти как стример","Sign in as streamer"],["Войти через Twitch","Sign in with Twitch"],["Выйти","Sign out"],["Выйти из аккаунта","Sign out"],["Выдать доступ","Grant access"],["Проверить доступ","Check access"],["Проверить статус","Check status"],["Подтвердить роль Twitch","Verify Twitch role"],["Подтвердить роль модератора","Verify moderator role"],["Доступ модератора","Moderator access"],["Доступ ограничен","Access restricted"],["Заявка отправлена","Application submitted"],["Подключить свой канал","Connect your channel"],["Скопировать ссылку для модератора","Copy moderator link"],["Twitch-логин модератора","Moderator's Twitch login"],
["Моя коллекция","My collection"],["Коллекция","Collection"],["Открыть коллекцию","Open collection"],["Сохранить запись","Save record"],["Сохранить изменения","Save changes"],["+ Добавить запись","+ Add record"],["Сначала загрузите список стримеров","Load the streamer list first"],["Выберите стримера...","Select a streamer..."],["ВЫБЕРИТЕ СТРИМЕРА","SELECT A STREAMER"],["Коллекция ещё не загружена.","Collection not loaded yet."],["Нет записей","No records"],["Ничего не найдено","No results"],["Записей пока нет.","No records yet."],["В этой категории записей не найдено.","No records in this category."],
["01 // ЗАЯВКИ НА ПОДКЛЮЧЕНИЕ","01 // APPLICATIONS"],["02 // ПОДКЛЮЧЁННЫЕ СТРИМЕРЫ","02 // CONNECTED STREAMERS"],["03 // КОЛЛЕКЦИИ СТРИМЕРОВ","03 // STREAMER COLLECTIONS"],["04 // СЛУЖЕБНАЯ ИНФОРМАЦИЯ И БЕЗОПАСНОСТЬ","04 // SYSTEM AND SECURITY"],["04 // МОДЕРАТОРЫ КАНАЛА","04 // CHANNEL MODERATORS"],["АКТИВНЫЕ","ACTIVE"],["ВСЕГО КАНАЛОВ","TOTAL CHANNELS"],["НОВЫЕ ЗАЯВКИ","NEW APPLICATIONS"],["ПАУЗА / ОТЗЫВ","PAUSED / REVOKED"],["ПРОВЕРКА ДОСТУПА","VERIFYING ACCESS"],["Проверка доступа владельца…","Verifying owner access…"],["ЗАГРУЗКА...","LOADING..."],["УПРАВЛЕНИЕ ДОСТУПОМ","ACCESS MANAGEMENT"],["СЕКРЕТЫ И API-КЛЮЧИ","SECRETS AND API KEYS"],["РЕДАКТИРОВАНИЕ ЗАПИСИ","EDIT RECORD"],["ДОБАВЛЕНИЕ ЗАПИСИ","ADD RECORD"],["Технические данные каталога","Technical catalog data"],["МОДЕРАТОРЫ // ВЫДАННЫЕ ПРАВА","MODERATORS // ACCESS GRANTS"],["Последние действия модераторов","Recent moderator activity"],["Подключить проверяющих Twitch","Connect Twitch reviewers"],["Одобрить","Approve"],["Отклонить","Reject"],["Отозвать","Revoke"],["Возобновить","Resume"],["Пауза","Pause"],["Удалить","Delete"],["Изменить","Edit"],["Активен","Active"],["Ожидает","Pending"],["На паузе","Paused"],["Отозван","Revoked"],["Отклонён","Rejected"],
["Поиск в каталоге RAWG / TMDB","Search catalog"],["Поиск по коллекции","Search collection"],["Поиск по коллекции...","Search collection..."],["Поиск по имени, Twitch login или ID...","Search name, Twitch login or ID..."],["QUERY // название, жанр, тег...","QUERY // title, genre, tag..."],["Предыдущая страница","Previous page"],["Следующая страница","Next page"],["Страницы коллекции","Collection pages"],["Открыть / закрыть список","Open / close list"],["DATASET // ПРОЙДЕНО","DATASET // COMPLETED"],["DATASET // ПРОСМОТРЕНО","DATASET // WATCHED"],["GAMES // ИГРЫ","GAMES"],["FILMS // ФИЛЬМЫ","FILMS"],["Скопировать ID","Copy ID"],["Открыть Creator Console","Open Creator Console"],["Источники данных //","Data sources //"],["Поддержка:","Support:"],["Поддержка: streamercollection.app@proton.me","Support: streamercollection.app@proton.me"],["Конфиденциальность","Privacy"],
["Доступ к коллекции не открыт","Collection access unavailable"],["Загрузка коллекции…","Loading collection…"],["Комментарий не оставлен.","No comment yet."],["Не удалось загрузить коллекцию. Повторите запрос.","Could not load collection. Retry."],["Не удалось загрузить коллекцию. Проверьте соединение и повторите.","Could not load collection. Check your connection and retry."],["Ожидание Twitch…","Waiting for Twitch…"],["Сервер отвечает медленно. Повторяем запрос…","Server is slow. Retrying…"],["Twitch не передал канал. Открой расширение заново.","Twitch did not provide a channel. Reopen the extension."],["Введите минимум 2 символа","Enter at least 2 characters"],["Поиск...","Searching..."],["ПОИСК...","SEARCHING..."],["✓ Уже добавлено","✓ Already added"],["Добавлено · ","Added · "],["Уже в коллекции · ","Already in collection · "],["Сохраняем · ","Saving · "],["Часть источников временно недоступна: ","Some sources are temporarily unavailable: "],["Такая запись уже есть.","This record already exists."],["Уточнение: ","Review: "],["Подтвердить","Confirm"],["Нужен TXT, CSV или JSON до 200 КБ.","Use TXT, CSV or JSON up to 200 KB."],["Нужен непустой файл до 200 КБ.","Use a nonempty file up to 200 KB."],["Файл не содержит названий.","No titles in file."],["Каталог недоступен","Catalog unavailable"],["Нет точного совпадения","No exact match"],["Несколько совпадений","Multiple matches"],["Не найдено в каталогах","Not found in catalogs"],["Неоднозначный тип или название","Ambiguous type or title"],["Проверяем каталоги и коллекцию…","Checking catalogs and collection…"],[" уточнить"," needs review"],[" уже есть"," already present"],[" добавлено · "," added · "],[" обновлено · "," updated · "],[" ошибок"," errors"],["Отозвать право редактирования коллекции?","Revoke collection editing access?"],[" · Без оценки"," · Not rated"],
["Твоя коллекция. Твой канал.","Your collection. Your channel."],["Войди через Twitch. После входа заявка на подключение отправится владельцу сервиса. API-ключи RAWG и TMDB здесь не нужны.","Sign in with Twitch to request access. RAWG or TMDB API keys are not required here."],["Владелец Streamer Collection должен одобрить подключение. После одобрения обнови эту страницу — коллекция станет доступна.","The owner must approve your channel. Refresh after approval."],["Попроси стримера выдать тебе права в своём кабинете. Затем обнови страницу.","Ask the streamer to grant access, then refresh."],["Twitch автоматически определяет ваш канал. Передавать ID разработчику не нужно. Настройки здесь сохранять не требуется.","Twitch identifies your channel automatically. No need to send your ID or save settings here."],["Войдите через Twitch в Creator Console. Если канал ещё не подключён, отправится заявка владельцу сервиса. После одобрения вы сможете самостоятельно управлять играми и фильмами.","Sign in with Twitch in the Creator Console. New channels request owner approval. After approval, manage your own games and films."],["Источники можно включать только после настройки ключей и разрешений. Рабочие коллекции не удаляются.","Sources require configured keys and permissions. Existing collections are not deleted."],
["Управление платформой, заявками и всеми подключёнными каналами — в одном кабинете","Manage the platform, applications and connected channels in one console"],["Продолжая, ты соглашаешься с","By continuing, you agree to the"],["политикой конфиденциальности","privacy policy"],["Обложка URL (HTTPS)","Cover URL (HTTPS)"],["Обложка URL (RAWG / TMDB / Steam CDN, необязательно)","Cover URL (optional)"],["Введи часть названия — например, mat","Enter part of a title, e.g. mat"]
];
entries.push(...[["Доступ владельца", "Owner access"], ["Отдельный сервис, не связанный с рабочей версией Twitch. Введите пароль Media Center, заданный в Vercel. Пароль не сохраняется в браузере.", "Separate service, isolated from the live Twitch version. Enter the Media Center password configured in Vercel. The password is not stored in the browser."], ["Отправьте фото боту в личный чат после привязки и скопируйте полученный идентификатор. Текст с фото — до 1024 символов.", "After pairing, send an image to the bot in private chat and copy its ID. Photo captions are limited to 1024 characters."], ["Отправьте эту команду", "Send this command to"], ["Полуавтоматический режим. Публикация только после подтверждения в личном чате с ботом. Никаких автоматических публикаций из GitHub.", "Semi-automatic mode. Posts publish only after approval in the private bot chat. No automatic publishing from GitHub."], ["Правки сохраняют историю. Отправка на подтверждение открывает новый набор кнопок в Telegram; предыдущие становятся недействительными.", "Edits preserve history. Sending for approval creates a new set of Telegram buttons and invalidates previous buttons."], ["Проверка", "Checking"], ["в личном чате в течение 10 минут.", "in private chat within ten minutes."], ["нашему боту", "our bot"], ["Media Center выключен или не настроен.", "Media Center is disabled or not configured."], ["Telegram не подтвердил операцию. Проверьте личный чат и канал.", "Telegram did not confirm the action. Check the private chat and channel."], ["Telegram отклонил запрос.", "Telegram rejected the request."], ["Бот и webhook зарегистрированы. Теперь привяжите владельца.", "Bot and webhook registered. Pair the owner now."], ["В тексте обнаружены внутренние ссылки или секретные поля.", "Internal links or secret fields were detected in the text."], ["Неверный идентификатор фото.", "Invalid photo ID."], ["Неверный пароль.", "Incorrect password."], ["Необходимо подтвердить релиз.", "Release confirmation is required."], ["Одноразовый код создан.", "One-time code created."], ["Операция не выполнена: ", "Action failed: "], ["Слишком много запросов. Попробуйте через минуту.", "Too many requests. Try again in a minute."], ["Сначала подключите бота и привяжите владельца.", "Connect the bot and pair the owner first."], ["Стартовые посты добавлены. Ничего не опубликовано.", "Starter posts added. Nothing published."], ["Текст с фото не может быть длиннее 1024 символов.", "Photo caption must be at most 1024 characters."], ["Хранилище Media Center недоступно.", "Media Center storage is unavailable."], ["Черновик изменился. Обновите список.", "Draft changed. Refresh the list."], ["Этот текст уже есть в очереди.", "This text is already queued."]]);
const EN=new Map(entries),RU=new Map([["Feature controls","Управление функциями"],["Loading…","Загрузка…"],["Ready","Готово"],["Runtime controls disabled — read-only","Управление отключено — только чтение"],["Migration required — read-only","Требуется миграция — только чтение"],[" — not configured"," — не настроен"],["CREATOR CONSOLE // MULTI-CHANNEL NODE","КАБИНЕТ СТРИМЕРА"],["NOT AUTHENTICATED","НЕ АВТОРИЗОВАН"],["SERVER-SIDE ACCESS","СЕРВЕРНЫЙ ДОСТУП"],["SYNCING...","СИНХРОНИЗАЦИЯ..."],["DOSSIER // RECORD","КАРТОЧКА // ЗАПИСЬ"],["CONFIG // CHANNEL IDENTITY","НАСТРОЙКИ // КАНАЛ"],["01 // CHANNEL IDENTITY","01 // ИДЕНТИФИКАЦИЯ КАНАЛА"],["02 // DATASET SUMMARY","02 // КОЛЛЕКЦИЯ"],["03 // OPERATIONS","03 // УПРАВЛЕНИЕ"]]);
// Localized UI labels and legacy mixed-language aliases. Never run this on user records.
const uiLabels=[
 [
  "Streamer Collection // Media Center",
  "Streamer Collection // Медиацентр"
 ],
 [
  "STREAMER COLLECTION // MEDIA CENTER",
  "STREAMER COLLECTION // МЕДИАЦЕНТР"
 ],
 [
  "OWNER ONLY",
  "ТОЛЬКО ВЛАДЕЛЕЦ"
 ]
];
for(const [en,ru] of uiLabels){RU.set(en,ru);EN.set(ru,en);}
const uiAliases=[
 [
  "ТЕСТ: статус изменён локально. Telegram не получил ничего.",
  "TEST: status updated locally. Nothing was sent to Telegram.",
  "ТЕСТ: статус изменён локально. Telegram не получил ничего."
 ]
];
for(const [original,en,ru] of uiAliases){RU.set(original,ru);EN.set(original,en);RU.set(en,ru);EN.set(ru,en);}
const normalize=v=>/^ru(?:[-_]|$)/i.test(v||"")?"ru":/^en(?:[-_]|$)/i.test(v||"")?"en":null;
function choose({explicit,saved,twitch,browser}={}){return normalize(explicit)||normalize(saved)||normalize(twitch)||normalize(browser)||"en";}
function translate(value,locale){return (locale==="ru"?RU:EN).get(value)??value;}
// Only used for explicitly identified UI messages, never arbitrary record text.
const renderedMessages={ru:new Map(),en:new Map()};
for(const key of new Set([...EN.keys(),...RU.keys()])){
 const ru=translate(key,"ru"),en=translate(key,"en");
 if(ru===en)continue;
 if(!renderedMessages.ru.has(ru))renderedMessages.ru.set(ru,en);
 if(!renderedMessages.en.has(en))renderedMessages.en.set(en,ru);
}
const prefixes=Object.fromEntries(["ru","en"].map(lang=>[lang,[...renderedMessages[lang]].filter(([k,v])=>k.endsWith(" ")&&v.endsWith(" ")).sort((a,b)=>b[0].length-a[0].length)]));
function translateMessage(value,previous,next){
 if(previous===next||!renderedMessages[previous])return value;
 const exact=renderedMessages[previous].get(value);if(exact!==undefined)return exact;
 for(const [from,to] of prefixes[previous])if(value.startsWith(from))return to+value.slice(from.length);
 return value;
}
if(typeof module==="object"&&module.exports){module.exports={choose,translate,translateMessage};return;}
const d=root.document,scope=d.documentElement.dataset.scSurface||"creator",key="sc.locale."+scope,params=new URLSearchParams(location.search);
let saved;try{saved=localStorage.getItem(key)}catch(_){}
let locale=choose({explicit:params.get("sc_lang"),saved,twitch:params.get("language")||params.get("locale"),browser:navigator.language});
const t=value=>translate(value,locale);
// Retain original static strings and update only those exact nodes/attributes.
// Recreated dynamic lists and user-entered values are never traversed.
const staticBindings=[];
function bindStatic(read,write,alive,source,format=v=>v){
 if(translate(source,"ru")===translate(source,"en"))return;
 let last=read();staticBindings.push(next=>{
  if(!alive()||read()!==last)return;
  const value=format(translate(source,next));if(value!==last){write(value);last=value;}
 });
}
function captureStatic(container=d.body){
 const walk=d.createTreeWalker(container,NodeFilter.SHOW_TEXT);let node;
 while((node=walk.nextNode())){
  if(node.parentElement?.closest("script,style,textarea,code"))continue;
  const n=node,original=n.nodeValue,trimmed=original.trim();if(trimmed)bindStatic(()=>n.nodeValue,v=>{n.nodeValue=v},()=>n.isConnected,trimmed,v=>original.replace(trimmed,v));
 }
 for(const el of container.querySelectorAll("[placeholder],[title],[aria-label]"))for(const name of ["placeholder","title","aria-label"]){
  if(el.hasAttribute(name))bindStatic(()=>el.getAttribute(name),v=>el.setAttribute(name,v),()=>el.isConnected,el.getAttribute(name));
 }
}
captureStatic();
bindStatic(()=>d.title,v=>{d.title=v},()=>true,d.title);
function applyStatic(){d.documentElement.lang=locale;for(const binding of staticBindings)binding(locale);}
applyStatic();
function relabel(el,previous){
 if(!el)return;
 const old=el.textContent,newText=translateMessage(old,previous,locale);
 if(old!==newText)el.textContent=newText;
}
const host=d.querySelector("[data-sc-language]")||d.querySelector(".sc-credits")||d.body;
const button=d.createElement("button");button.type="button";button.className="sc-language-switch";button.dataset.scLanguageSwitch="";
function updateButton(){button.textContent=locale==="ru"?"EN":"RU";button.title=locale==="ru"?"Switch to English":"Переключить на русский";button.setAttribute("aria-label",button.title);}
updateButton();
button.style.cssText="font:600 11px/1.3 sans-serif;color:#d4deeb;background:#182330;border:1px solid #40536b;border-radius:4px;padding:5px 8px;cursor:pointer;margin:2px 4px;box-sizing:border-box;width:auto;min-width:40px;max-width:64px;min-height:26px;flex:0 0 auto;align-self:flex-start;white-space:nowrap";
function persistLocale(next){
 try{localStorage.setItem(key,next)}catch(_){}
 // Keep an explicit URL override consistent on refresh, but never navigate.
 try{const url=new URL(location.href);if(url.searchParams.has("sc_lang")&&/^https?:$/.test(url.protocol)){url.searchParams.set("sc_lang",next);history.replaceState(history.state,"",url.href);}}catch(_){}
}
function setLocale(next){
 next=normalize(next);if(!next||next===locale)return;
 const previous=locale;locale=next;applyStatic();updateButton();persistLocale(next);
 d.dispatchEvent(new CustomEvent("sc:localechange",{detail:{locale,previous}}));
}
button.addEventListener("click",()=>setLocale(locale==="ru"?"en":"ru"));
if(scope==="admin"&&host!==d.body){button.style.alignSelf="center";host.after(button);}else{if(scope==="viewer")button.style.alignSelf="center";host.append(button);}
root.SC_I18N={choose,translate,get locale(){return locale},t,setLocale,relabel,translateMessage};
})(typeof globalThis!=="undefined"?globalThis:this);
