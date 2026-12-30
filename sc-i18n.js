// UI-only locale preference. Never translate user titles, comments or stored records.
(function(root){
"use strict";
const entries=[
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
entries.push(...[["TXT, CSV или JSON: по одному названию в строке, либо с типом game/movie. До 500 записей / 200 КБ; большие файлы обрабатываются автоматически. Выбери тип, если файл содержит только игры или только фильмы.", "TXT, CSV or JSON: one title per line, optionally with game/movie type. Up to 500 records / 200 KB. Large files are processed automatically. Choose a type for single-catalog lists."], ["Доступ только для действующих модераторов Twitch. Модератор сможет добавлять, изменять, удалять и импортировать записи, выставлять оценки и оставлять комментарии от имени канала.", "Active Twitch moderators only. Moderators can add, edit, delete, import, rate and comment on behalf of the channel."], ["Записи с явным типом в файле сохраняют свой тип. Спорные совпадения не добавляются наугад.", "Explicit item types are preserved. Ambiguous matches are never added automatically."], ["Сначала попроси его", "First ask them to"], ["войти как модератор", "sign in as moderator"], ["и подтвердить роль. Затем введи его Twitch-логин.", "and verify their role. Then enter their Twitch login."], ["RAWG / TMDB, Supabase service-role и Twitch OAuth secrets остаются на сервере и не отображаются в панели.", "RAWG / TMDB, Supabase service-role and Twitch OAuth secrets stay on the server and are never shown here."], ["TXT, CSV, JSON · до 500 названий в файле · до 200 КБ. Выбери тип для списка только игр или фильмов. Явные типы в файле сохраняются; дубликаты обрабатываются автоматически.", "TXT, CSV, JSON · up to 500 titles / 200 KB. Choose a type for game-only or film-only lists. Explicit types are preserved; duplicates are handled automatically."], ["Добавление, редактирование, удаление, импорт, личные оценки и комментарии выбранного канала. Изменения сохраняются непосредственно в коллекции стримера.", "Add, edit, delete, import, rate and comment for the selected channel. Changes are saved directly to its collection."], ["Одобрение открывает доступ. Пауза временно приостанавливает его. Отзыв отключает подключение. Учётная запись владельца защищена.", "Approval grants access. Pause temporarily suspends it. Revoke disconnects the channel. The owner account is protected."], ["Только qa_moderation и qa_moderation3. Существующие ограничения сохраняются.", "Only qa_moderation and qa_moderation3. Existing restrictions remain."], ["Модератор должен сначала войти через кнопку «Войти как модератор» и подтвердить роль Twitch.", "The moderator must sign in as moderator and verify their Twitch role first."], ["Этот пользователь не является действующим модератором канала.", "This user is not an active channel moderator."], ["Доступ к коллекции отозван или канал приостановлен. Обнови страницу.", "Access was revoked or the channel is suspended. Refresh."], ["Twitch сейчас не позволяет проверить роль. Попробуй позже.", "Twitch role verification is unavailable. Try later."], ["Проверка роли Twitch временно недоступна.", "Twitch role verification temporarily unavailable."], ["Введите корректный логин Twitch.", "Enter a valid Twitch login."], ["Пользователь Twitch не найден.", "Twitch user not found."], ["Себе выдавать доступ не нужно.", "You already have access to your own collection."], ["Обложки: только RAWG, TMDB или Steam CDN без параметров ссылки.", "Use an approved catalog cover CDN without URL parameters."], ["Не удалось завершить сессию. Повтори попытку.", "Could not end session. Try again."], ["Оценка должна быть целым числом от 1 до 10.", "Rating must be a whole number from 1 to 10."], ["Комментарий должен содержать не более 1000 символов.", "Comment must be at most 1000 characters."], ["Слишком много запросов. Подожди немного.", "Too many requests. Wait a moment."], ["Войди через Twitch заново.", "Sign in with Twitch again."], ["Выбери коллекцию", "Choose a collection"], [" · Модератор", " · Moderator"], [" · Свой канал", " · Own channel"], ["Коллекция пока не назначена. Если ты модератор, попроси стримера выдать доступ; если стример — подключи свой канал.", "No collection assigned. Moderators should request access from the streamer; streamers can connect their channel."], ["Доступ: ", "Access: "], ["не зарегистрирован", "not registered"], ["Обратись к владельцу сервиса, если считаешь, что это ошибка.", "Contact the service owner if this seems incorrect."], ["SAVED // запись сохранена", "SAVED // Record saved"], ["Обнови коллекцию: ", "Refresh collection: "], ["Ответ не подтверждён. Обнови коллекцию перед повторной попыткой.", "Response unconfirmed. Refresh the collection before retrying."], ["Ссылка скопирована", "Link copied"], ["Скопируй адрес ссылки «войти как модератор» вручную.", "Copy the moderator sign-in link manually."], ["Доступ выдан", "Access granted"], ["Доступ отозван", "Access revoked"], ["Удалить «", "Delete «"], ["» из коллекции ", "» from collection "], ["Без имени", "Unnamed"], ["NO_PENDING_APPLICATIONS // Новых заявок нет", "NO_PENDING_APPLICATIONS // No new applications"], ["Совпадений нет", "No matches"], ["Разрешить доступ", "Grant access"], ["Изм.", "Edit"], ["Права пока никому не выданы.", "No access grants yet."], ["Действий пока нет", "No activity yet"], ["Нет выданных прав", "No access grants"], ["ADDED // ЗАПИСЬ ДОБАВЛЕНА", "ADDED // RECORD ADDED"], ["CONNECTED // Данные платформы успешно обновлены.", "CONNECTED // Platform data refreshed."], ["DELETED // ЗАПИСЬ УДАЛЕНА", "DELETED // RECORD DELETED"], ["Metadata должен быть JSON-объектом", "Metadata must be a JSON object"], ["SAVED // ЗАПИСЬ ОБНОВЛЕНА", "SAVED // RECORD UPDATED"], ["SYNC // ЗАГРУЖАЕМ ДАННЫЕ МАСТЕР-ПАНЕЛИ...", "SYNC // LOADING MASTER PANEL..."], ["ДОСТУП МОДЕРАТОРА ОТОЗВАН", "MODERATOR ACCESS REVOKED"], ["Добавление", "Adding"], ["Доступ владельца: ", "Owner access: "], ["Доступ к коллекции закрыт: ", "Collection access denied: "], ["ЗАГРУЖАЕМ КОЛЛЕКЦИЮ...", "LOADING COLLECTION..."], ["ЗАГРУЖЕНО // ", "LOADED // "], ["ИМПОРТ // ", "IMPORT // "], ["Изменение", "Editing"], ["Изменения сохранены. Повторно откройте коллекцию: ", "Saved. Reopen the collection: "], ["КОЛЛЕКЦИЯ ОБНОВЛЕНА", "COLLECTION UPDATED"], ["Не удалось загрузить: ", "Could not load: "], ["Не удалось подключить: ", "Could not connect: "], ["Не удалось сохранить · ", "Could not save · "], ["ОТКРОЙТЕ КОЛЛЕКЦИЮ", "OPEN COLLECTION"], ["ОШИБКА // ", "ERROR // "], ["Ответ не подтверждён. Открой коллекцию заново перед повторной попыткой.", "Response unconfirmed. Reopen the collection before retrying."], ["Откройте коллекцию заново: ", "Reopen collection: "], ["Отозвать доступ модератора выбранного канала?", "Revoke this moderator's access to the selected channel?"], ["Подключить два официальных аккаунта проверки Twitch как обычных стримеров?", "Connect the two official Twitch review accounts as regular streamers?"], ["Подтверди действие: ", "Confirm action: "], ["Проверяем Twitch ID...", "Verifying Twitch ID..."], ["СОХРАНЯЕМ ИЗМЕНЕНИЯ...", "SAVING CHANGES..."], ["Удаление", "Deleting"], ["одобрить подключение", "approve connection"], ["отклонить заявку", "reject application"], ["отозвать доступ", "revoke access"], ["приостановить доступ", "suspend access"], [" · войди через Twitch как владелец через Creator Console", " · sign in as owner via Creator Console"], [" ЗАПИСЕЙ", " RECORDS"], [" · ошибок ", " · errors "], [" Не закрывай страницу.", " Do not close this page."], [" записей в одном файле.", " records per file."], [" сек.", " sec."], [" уточнено", " resolved"], [". Можно повторить файл после устранения ошибки.", ". Retry the file after resolving the error."], [". Не подтверждено: ", ". Unconfirmed: "], ["Ожидание лимита: ", "Waiting for rate limit: "], ["Найти ", "Find "], ["Не удалось обработать", "Could not process"], ["Повтори импорт", "Retry import"], ["Уточнить (", "Review ("], ["Максимум ", "Maximum "]]);
entries.push(
 ["Общий выключатель приостанавливает только дополнительные источники; индивидуальные настройки сохраняются.","The master switch pauses optional sources only; individual settings are retained."],
 ["Мониторинг источников","Source monitoring"],
 ["Статистика реальных операций поиска, без контрольных запросов к API. Суммарно с момента включения мониторинга. Лимиты и остаток квоты неизвестны.","Actual lookup operations, no active API probes. Cumulative since monitoring was enabled. Quotas and remaining allowance are unknown."]
);
const EN=new Map(entries),RU=new Map([["Feature controls","Управление функциями"],["Loading…","Загрузка…"],["Ready","Готово"],["Runtime controls disabled — read-only","Управление отключено — только чтение"],["Migration required — read-only","Требуется миграция — только чтение"],[" — not configured"," — не настроен"],["CREATOR CONSOLE // MULTI-CHANNEL NODE","КАБИНЕТ СТРИМЕРА"],["NOT AUTHENTICATED","НЕ АВТОРИЗОВАН"],["SERVER-SIDE ACCESS","СЕРВЕРНЫЙ ДОСТУП"],["SYNCING...","СИНХРОНИЗАЦИЯ..."],["DOSSIER // RECORD","КАРТОЧКА // ЗАПИСЬ"],["CONFIG // CHANNEL IDENTITY","НАСТРОЙКИ // КАНАЛ"],["01 // CHANNEL IDENTITY","01 // ИДЕНТИФИКАЦИЯ КАНАЛА"],["02 // DATASET SUMMARY","02 // КОЛЛЕКЦИЯ"],["03 // OPERATIONS","03 // УПРАВЛЕНИЕ"]]);
// Localized UI labels and legacy mixed-language aliases. Never run this on user records.
const uiLabels=[
 ["Catalog V2 — master switch","Catalog V2 — общий выключатель"],
 ["Distributed limits disabled","Распределённые лимиты отключены"],["Distributed limits ready","Распределённые лимиты готовы"],["Distributed limits unavailable — new network requests blocked","Лимиты недоступны — новые сетевые запросы заблокированы"],["Internal daily budget (UTC)","Внутренний дневной бюджет (UTC)"],["Denied by shared limiter","Отклонено общим лимитом"],["Admission limit","Лимит допуска"],["Concurrent operations cap","Максимум параллельных операций"],["Cooldown","Пауза после ограничения"],["s","с"],["Test metrics only","Только тестовая статистика"],["Monitoring unavailable","Мониторинг недоступен"],["Monitoring disabled","Мониторинг отключён"],["Monitoring migration required","Для мониторинга требуется миграция"],["Monitoring enabled","Мониторинг включён"],
 ["Not configured","Не настроен"],["Active","Активен"],["Inactive","Неактивен"],["Paused","На паузе"],["Local index","Локальный индекс"],["Present","Есть"],["Missing","Отсутствует"],
 ["Operations","Операции"],["Successful","Успешно"],["Errors","Ошибки"],["Timeouts","Тайм-ауты"],["Rate limited","Ограничение частоты"],["Not ready","Не готов"],["Cache hits","Попадания в кэш"],["Mean latency","Среднее время"],["ms","мс"],["Last result","Последний результат"],["No observations","Нет наблюдений"],["Last observed","Последнее наблюдение"],["Timeout","Тайм-аут"],["Error","Ошибка"],

 ["BUILD SC-20261229-R9","СБОРКА SC-20261229-R9"], ["QUERY // ","ПОИСК // "],
 [
  "Streamer Collection // Creator Console",
  "Streamer Collection // Кабинет стримера"
 ],
 [
  "Streamer Collection // Admin",
  "Streamer Collection // Администрирование"
 ],
 [
  "Streamer Collection // Overlay",
  "Streamer Collection // Коллекция зрителя"
 ],
 [
  "Streamer Collection // Config",
  "Streamer Collection // Настройки"
 ],
 [
  "STREAMER COLLECTION // ADMIN",
  "STREAMER COLLECTION // АДМИНИСТРИРОВАНИЕ"
 ],
 [
  "ONTOLOGY // MEDIA LEDGER // NODE CONTROL",
  "УПРАВЛЕНИЕ ПЛАТФОРМОЙ И КОЛЛЕКЦИЯМИ"
 ],
 [
  "ONTOLOGY // MEDIA LEDGER",
  "КОЛЛЕКЦИЯ СТРИМЕРА"
 ],
 [
  "ACCESS GATE // TWITCH OAUTH",
  "ВХОД ЧЕРЕЗ TWITCH"
 ],
 [
  "ACCESS REVIEW // PENDING",
  "ПРОВЕРКА ЗАЯВКИ"
 ],
 [
  "ACCESS CONTROL",
  "УПРАВЛЕНИЕ ДОСТУПОМ"
 ],
 [
  "CHANNEL // —",
  "КАНАЛ // —"
 ],
 [
  "CHANNEL // ",
  "КАНАЛ // "
 ],
 [
  "MODERATOR // ",
  "МОДЕРАТОР // "
 ],
 [
  "0 GAMES · 0 FILMS",
  "0 ИГР · 0 ФИЛЬМОВ"
 ],
 [
  "GAMES",
  "ИГРЫ"
 ],
 [
  "FILMS",
  "ФИЛЬМЫ"
 ],
 [
  "01 // COLLECTION RECORDS",
  "01 // ЗАПИСИ КОЛЛЕКЦИИ"
 ],
 [
  "02 // RECORD BUILDER",
  "02 // РЕДАКТОР ЗАПИСИ"
 ],
 [
  "03 // SMART IMPORT // FILE",
  "03 // ИМПОРТ ИЗ ФАЙЛА"
 ],
 [
  "00 // PLATFORM CONTROL · MASTER NODE",
  "00 // УПРАВЛЕНИЕ ПЛАТФОРМОЙ"
 ],
 [
  "OWNER WORKSPACE // ACCESS GOVERNANCE",
  "КАБИНЕТ ВЛАДЕЛЬЦА // УПРАВЛЕНИЕ ДОСТУПОМ"
 ],
 [
  "CONNECTING TO MASTER NODE...",
  "ПОДКЛЮЧЕНИЕ К ПЛАТФОРМЕ…"
 ],
 [
  "05 // Catalog V2 · Feature controls",
  "05 // КАТАЛОГ V2 · УПРАВЛЕНИЕ ФУНКЦИЯМИ"
 ],
 [
  "OWNER EDIT",
  "ПРАВА ВЛАДЕЛЬЦА"
 ],
 [
  "OWNER",
  "ВЛАДЕЛЕЦ"
 ],
 [
  "OWNER AUTHENTICATED",
  "ВЛАДЕЛЕЦ АВТОРИЗОВАН"
 ],
 [
  "ACCESS ERROR",
  "ОШИБКА ДОСТУПА"
 ],
 [
  "ACCESS_ERROR // ",
  "ОШИБКА ДОСТУПА // "
 ],
 [
  "OWNER SESSION —",
  "СЕССИЯ ВЛАДЕЛЬЦА —"
 ],
 [
  "OWNER SESSION // ",
  "СЕССИЯ ВЛАДЕЛЬЦА // "
 ],
 [
  "VERIFIED",
  "ПОДТВЕРЖДЕНА"
 ],
 [
  "MANUAL",
  "ВРУЧНУЮ"
 ],
 [
  "External ID",
  "Внешний ID"
 ],
 [
  "Metadata // JSON",
  "Метаданные // JSON"
 ],
 [
  " · ON",
  " · ВКЛ"
 ],
 [
  " · OFF",
  " · ВЫКЛ"
 ],
 [
  "EXTENSION",
  "РАСШИРЕНИЕ"
 ],
 [
  "LIVE",
  "АКТУАЛЬНО"
 ],
 [
  "CREATOR",
  "СТРИМЕР"
 ],
 [
  "GAME",
  "ИГРА"
 ],
 [
  "FILM",
  "ФИЛЬМ"
 ],
 [
  "REC: ",
  "ЗАПИСЕЙ: "
 ],
 [
  "SCR ",
  "ОЦЕНКА "
 ],
 [
  "METADATA_UNAVAILABLE",
  "Нет дополнительных данных"
 ],
 [
  "COPY UNAVAILABLE",
  "КОПИРОВАНИЕ НЕДОСТУПНО"
 ],
 [
  "ID COPIED",
  "ID СКОПИРОВАН"
 ],
 [
  "RETRYING...",
  "ПОВТОР ЗАПРОСА…"
 ],
 [
  "DATASET SYNCED",
  "КОЛЛЕКЦИЯ СИНХРОНИЗИРОВАНА"
 ],
 [
  "TWITCH_CONTEXT_UNAVAILABLE",
  "Контекст Twitch недоступен"
 ],
 [
  "TWITCH_AUTH_TIMEOUT",
  "Время ожидания Twitch истекло"
 ],
 [
  "CHANNEL_ID_UNAVAILABLE",
  "ID канала недоступен"
 ],
 [
  "CHANNEL_NOT_APPROVED",
  "Канал ещё не одобрен"
 ],
 [
  "SYNC_FAILED",
  "Не удалось синхронизировать коллекцию"
 ],
 [
  "TWITCH_AUTH_ERROR // ",
  "ОШИБКА ВХОДА TWITCH // "
 ],
 [
  "This product uses the TMDB API but is not endorsed or certified by TMDB. Additional catalogs when enabled: IGDB · Steam · Wikidata · OMDb.",
  "Этот продукт использует API TMDB, но не одобрен и не сертифицирован TMDB. Дополнительные каталоги при подключении: IGDB · Steam · Wikidata · OMDb."
 ],
 [
  "CONNECTED // Platform data refreshed.",
  "ПОДКЛЮЧЕНО // Данные платформы успешно обновлены."
 ],
 [
  "SYNC // LOADING MASTER PANEL...",
  "ЗАГРУЖАЕМ ДАННЫЕ МАСТЕР-ПАНЕЛИ…"
 ],
 [
  "NO_PENDING_APPLICATIONS // No new applications",
  "Новых заявок нет"
 ],
 [
  "DATASET // COMPLETED",
  "КОЛЛЕКЦИЯ // ПРОЙДЕНО"
 ],
 [
  "DATASET // WATCHED",
  "КОЛЛЕКЦИЯ // ПРОСМОТРЕНО"
 ],
 [
  "QUERY // title, genre, tag...",
  "Поиск по названию, жанру, тегу…"
 ],
 [
  "Open Creator Console",
  "Открыть кабинет стримера"
 ],
 [
  "Games (catalog)",
  "Игры (каталоги)"
 ],
 [
  "Films (catalog)",
  "Фильмы (каталоги)"
 ]
];
for(const [en,ru] of uiLabels){RU.set(en,ru);EN.set(ru,en);}
const uiAliases=[
 ["SAVED // запись сохранена","Record saved","Запись сохранена"],
 ["SAVED // ЗАПИСЬ ОБНОВЛЕНА","Record updated","Запись обновлена"],
 ["ADDED // ЗАПИСЬ ДОБАВЛЕНА","Record added","Запись добавлена"],
 ["DELETED // ЗАПИСЬ УДАЛЕНА","Record deleted","Запись удалена"],
 ["Metadata должен быть JSON-объектом","Metadata must be a JSON object","Метаданные должны быть JSON-объектом"],
 [
  "CONNECTED // Данные платформы успешно обновлены.",
  "CONNECTED // Platform data refreshed.",
  "ПОДКЛЮЧЕНО // Данные платформы успешно обновлены."
 ],
 [
  "SYNC // ЗАГРУЖАЕМ ДАННЫЕ МАСТЕР-ПАНЕЛИ...",
  "SYNC // LOADING MASTER PANEL...",
  "ЗАГРУЖАЕМ ДАННЫЕ МАСТЕР-ПАНЕЛИ…"
 ],
 [
  "NO_PENDING_APPLICATIONS // Новых заявок нет",
  "NO_PENDING_APPLICATIONS // No new applications",
  "Новых заявок нет"
 ],
 [
  "DATASET // ПРОЙДЕНО",
  "DATASET // COMPLETED",
  "КОЛЛЕКЦИЯ // ПРОЙДЕНО"
 ],
 [
  "DATASET // ПРОСМОТРЕНО",
  "DATASET // WATCHED",
  "КОЛЛЕКЦИЯ // ПРОСМОТРЕНО"
 ],
 [
  "QUERY // название, жанр, тег...",
  "QUERY // title, genre, tag...",
  "Поиск по названию, жанру, тегу…"
 ],
 [
  "GAMES // ИГРЫ",
  "GAMES",
  "ИГРЫ"
 ],
 [
  "FILMS // ФИЛЬМЫ",
  "FILMS",
  "ФИЛЬМЫ"
 ],
 [
  "Открыть Creator Console",
  "Open Creator Console",
  "Открыть кабинет стримера"
 ],
 [
  "Игры (RAWG)",
  "Games (catalogs)",
  "Игры (каталоги)"
 ],
 [
  "Фильмы (TMDB)",
  "Films (catalogs)",
  "Фильмы (каталоги)"
 ],
 [
  "Войдите через Twitch в Creator Console. Если канал ещё не подключён, отправится заявка владельцу сервиса. После одобрения вы сможете самостоятельно управлять играми и фильмами.",
  "Sign in with Twitch in the Creator Console. New channels request owner approval. After approval, manage your own games and films.",
  "Войдите через Twitch в кабинете стримера. Если канал ещё не подключён, отправится заявка владельцу сервиса. После одобрения вы сможете самостоятельно управлять играми и фильмами."
 ]
];
for(const [original,en,ru] of uiAliases){RU.set(original,ru);EN.set(original,en);RU.set(en,ru);EN.set(ru,en);}
const normalize=v=>/^ru(?:[-_]|$)/i.test(v||"")?"ru":/^en(?:[-_]|$)/i.test(v||"")?"en":null;
function choose({explicit,saved,twitch,browser}={}){return normalize(explicit)||normalize(saved)||normalize(twitch)||normalize(browser)||"en";}
function translate(value,locale){return (locale==="ru"?RU:EN).get(value)??value;}
function formatCounts(games,films,locale){
 const words=locale==="ru"?[["ИГРА","ИГРЫ","ИГР"],["ФИЛЬМ","ФИЛЬМА","ФИЛЬМОВ"]]:[["GAME","GAMES"],["FILM","FILMS"]];
 const plural=new Intl.PluralRules(locale==="ru"?"ru":"en");
 return [games,films].map((n,i)=>n+" "+words[i][locale==="ru"?({one:0,few:1,other:2,many:2}[plural.select(n)]??2):(n===1?0:1)]).join(" · ");
}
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
if(typeof module==="object"&&module.exports){module.exports={choose,translate,translateMessage,formatCounts};return;}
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
root.SC_I18N={choose,translate,get locale(){return locale},t,setLocale,relabel,translateMessage,formatCounts:(games,films)=>formatCounts(games,films,locale)};
})(typeof globalThis!=="undefined"?globalThis:this);
