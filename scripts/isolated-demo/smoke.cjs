// Fixture-only browser E2E. No real network, API keys, bot or Twitch session.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const context=await browser.newContext({viewport:{width:1360,height:950},locale:'ru-RU'});
 const page=await context.newPage();const network=[],errors=[];
 await context.route(/^https?:\/\//,route=>{network.push(new URL(route.request().url()).hostname);return route.abort()});
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(pathToFileURL(path.resolve(process.argv[2])).href);
 const panel=page.frameLocator('#panel');
 await panel.locator('#dashboard').waitFor({state:'visible',timeout:15000});
 await panel.locator('#collectionPages').waitFor({state:'visible'});
 await panel.locator('#catalogQuery').fill('Routine');
 await panel.locator('#catalogResults').getByText('ROUTINE',{exact:true}).waitFor();
 await panel.locator('#catalogResults .item').filter({hasText:'ROUTINE'}).locator('[data-add]').click();
 await panel.locator('#collectionFilter').fill('ROUTINE');
 await panel.locator('#items').getByText('ROUTINE',{exact:true}).waitFor();
 await panel.locator('#catalogQuery').fill('Routine');
 await panel.locator('#catalogResults').getByRole('button',{name:'✓ Уже добавлено'}).waitFor();
 await panel.locator('#items .item').filter({hasText:'ROUTINE'}).getByRole('button',{name:'Изм.'}).click();
 await panel.locator('#personalRating').selectOption('7');await panel.locator('#saveItem').click();
 await page.waitForFunction(()=>window.SCDemoBackend.snapshot().collections[window.SCDemoBackend.owner].some(x=>x.title==='ROUTINE'&&x.personal_rating===7));
 await panel.getByRole('button',{name:'Switch to English'}).click();await panel.getByRole('button',{name:'Games',exact:true}).waitFor();
 console.log('PASS Creator: pagination, source selection, duplicate indicator, edit and locale');
 await page.locator('[data-panel="admin"]').click();await panel.locator('#ownerWorkspace').waitFor();
 await panel.locator('#pcFeaturePanel > summary').click();await panel.locator('#pcFeatureList label').filter({hasText:'STEAM'}).locator('input').uncheck();
 await page.waitForFunction(()=>window.SCDemoBackend.snapshot().flags.steam===false);
 await panel.locator('#pcCollectionsPanel > summary').click();await panel.locator('#pcMyCollection').click();await panel.locator('#pcCollectionPages').waitFor();
 console.log('PASS Master Admin: scoped lists and provider control');
 await page.locator('[data-panel="viewer"]').click();await panel.locator('#searchInput').waitFor({state:'visible'});
 await panel.locator('#searchInput').fill('routine');await panel.locator('#listArea').getByText('ROUTINE',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'ФИЛЬМЫ',exact:true}).click();await panel.locator('#searchInput').fill('матрица');
 await panel.locator('#listArea').getByText('The Matrix',{exact:false}).waitFor();
 console.log('PASS Viewer: collection data, active tab and search');
 await page.locator('[data-panel="config"]').click();await panel.getByText('DATASET SYNCED',{exact:true}).waitFor();
 assert.ok(Number(await panel.locator('#gamesCount').textContent())>50);
 console.log('PASS Twitch Config: mock authorization and counts');
 if(await page.locator('[data-panel="media"]').count()){
  await page.locator('[data-panel="media"]').click();await panel.locator('#workspace').waitFor();
  await panel.locator('#posts article').first().waitFor();assert.equal(await panel.locator('#posts article').count(),50);
  await panel.locator('#next').click();await panel.getByText(/Страница 2 ·/).waitFor();assert.equal(await panel.locator('#posts article').count(),4);
  await panel.locator('#prev').click();await panel.getByText(/Страница 1 ·/).waitFor();
  await panel.locator('#title').fill('CI fixture draft');await panel.locator('#body').fill('Only fixture content');await panel.locator('#editor button.primary').click();
  await panel.locator('#posts article').filter({hasText:'CI fixture draft'}).getByRole('button',{name:'На подтверждение'}).click();
  await page.waitForFunction(()=>window.SCDemoBackend.snapshot().posts.some(p=>p.title==='CI fixture draft'&&p.status==='pending'));
  console.log('PASS Media Center: pagination, draft creation and mock approval queue');
 }
 await page.setViewportSize({width:390,height:844});await page.locator('[data-panel="creator"]').click();await panel.locator('#dashboard').waitFor();
 assert.ok(await page.locator('#panel').isVisible());
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 console.log('PASS mobile viewport, no network requests or uncaught errors');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
