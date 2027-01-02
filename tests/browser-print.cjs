'use strict';
// Real Chromium layout/PDF checks. Dev-only packages; no runtime dependencies.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {PDFDocument}=require('pdf-lib');
const root=path.resolve(__dirname,'..'),out=path.join(root,'qa-artifacts');
const config=require('../app.config.json');
const repo=`https://github.com/${config.repository.owner}/${config.repository.name}`;
const license=fs.readFileSync(path.join(root,'LICENSE'),'utf8').replace(/\r\n/g,'\n').trim();
fs.mkdirSync(out,{recursive:true});
const failures=[],results=[];
const check=(ok,label,details)=>{results.push({label,ok,details});if(!ok)failures.push({label,details});};
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1360,height:900},locale:'ja-JP'});
 const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 const source=process.env.PREVIEW_URL||pathToFileURL(path.join(root,'dist/index.html')).href;
 // Reach Print by tabbing through the settings. A locator click would scroll it into view.
 const keyboard=await browser.newPage({viewport:{width:1360,height:900},locale:'ja-JP'});
 await keyboard.goto(source);
 await keyboard.locator('#editor').pressSequentially('Kitty42');
 await keyboard.waitForFunction(()=>!document.getElementById('printButton').disabled);
 for(let i=0;i<40;i++){
  await keyboard.keyboard.press('Tab');
  if(await keyboard.evaluate(()=>document.activeElement.id==='printButton'))break;
 }
 const focused=await keyboard.evaluate(async()=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const el=document.getElementById('printButton'),r=el.getBoundingClientRect();
  return {visible:el.matches(':focus-visible'),top:r.top,bottom:r.bottom,
   header:document.querySelector('header').getBoundingClientRect().bottom,height:innerHeight,
   center:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
 });
 check(focused.visible&&focused.center&&focused.top>=focused.header+4&&focused.bottom<=focused.height-4,
  'Tab exposes Print and its focus ring below the header',focused);
 await keyboard.close();
 // Tab and Shift+Tab through compact settings without scrollIntoView helpers.
 for(const [width,height,locale] of [[320,568,'ja-JP'],[390,844,'en-US'],[844,390,'ja-JP']]){
  const narrow=await browser.newPage({viewport:{width,height},locale,hasTouch:true});
  await narrow.goto(source);
  check(await narrow.locator('[data-bk-footer]').isHidden(),`compact footer stays hidden ${width}x${height}/${locale}`);
  await narrow.locator('#editor').fill('Entrance\nExit');
  await narrow.locator('#mobilePageSplitSelect').selectOption('line');
  await narrow.locator('#mobileSettingsToggle').click();
  await narrow.locator('#mobileExtraSettingsToggle').click();
  await narrow.waitForFunction(()=>!document.querySelector('#mobilePrintButton').disabled);
  await narrow.evaluate(()=>window.scrollTo(0,0));
  await narrow.locator('#languageButton').focus();
  const reached=new Set(),occluded=[];
  for(const key of ['Tab','Shift+Tab']){
   for(let i=0;i<38;i++){
    await narrow.keyboard.press(key);
    const info=await narrow.evaluate(async()=>{
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const el=document.activeElement;
     if(!el||el===document.body||el.closest('.topbar,dialog,.mobile-bottom,.toast'))return null;
     const r=el.getBoundingClientRect(),bar=document.querySelector('.mobile-bottom').getBoundingClientRect(),header=document.querySelector('header').getBoundingClientRect();
     return {id:el.id||el.getAttribute('data-i18n')||el.tagName,
       top:r.top,bottom:r.bottom,header:header.bottom,limit:bar.top,
       fits:r.height<=bar.top-header.bottom-12};
    });
    if(info){
     reached.add(info.id);
     if(info.fits&&(info.top<info.header+4||info.bottom>info.limit-4))occluded.push(info);
    }
   }
  }
  check(['mobilePageSplitSelect','textAlign','verticalAlign','uniformFontToggle'].every(id=>reached.has(id))&&occluded.length===0,
   `compact keyboard focus clears fixed chrome ${width}x${height}/${locale}`,{reached:[...reached],occluded});
  await narrow.close();
 }
 // Block access before startup, including the localStorage getter. Keep each
 // failure in a separate context so later PDF checks use normal storage.
 for(const [width,height] of [[1360,900],[320,568],[393,252]]){
  const mobile=width<=980;
  const draft=await browser.newPage({viewport:{width,height},hasTouch:mobile,locale:'ja-JP'});
  draft.on('pageerror',e=>errors.push(e.message));
  draft.on('request',r=>requests.push(r.url()));
  await draft.addInitScript(()=>{
   const original=Object.getOwnPropertyDescriptor(window,'localStorage');
   Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('Storage blocked','SecurityError');}});
   window.restoreStorage=()=>Object.defineProperty(window,'localStorage',original);
  });
  await draft.goto(source);
  const warning=draft.locator('#draftWarning'),retry=draft.locator('#retryDraft');
  const editor=draft.locator('#editor'),print=draft.locator(mobile?'#mobilePrintButton':'#printButton');
  const checkFocus=async(control,label)=>{
   const state=await control.evaluate(async el=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const rect=el.getBoundingClientRect(),bar=document.querySelector('.mobile-bottom').getBoundingClientRect();
    return {focused:el===document.activeElement,top:rect.top,bottom:rect.bottom,
     header:document.querySelector('header').getBoundingClientRect().bottom,limit:bar.height?bar.top:innerHeight};
   });
   check(state.focused&&state.top>=state.header+4&&state.bottom<=state.limit-4,`${label} ${width}`,state);
  };
  check(await warning.isHidden(),`no unsaved changes on blocked startup ${width}`);
  await editor.fill('受付 Desk');
  await checkFocus(editor,'save warning keeps the editor in view');
  for(const language of ['ja','en']){
   if(language==='en')await draft.locator('#languageButton').click();
   const alert=warning.getByRole('alert');
   check(await alert.isVisible()&&(await alert.innerText()).includes(language==='ja'?'保存できません':'could not be saved'),
    `localized save warning ${language}/${width}`);
   check((await retry.innerText())===(language==='ja'?'再試行':'Retry'),`localized Retry ${language}/${width}`);
   const rect=await retry.boundingBox();
   check(rect&&rect.width>=44&&rect.height>=44&&rect.x>=0&&rect.x+rect.width<=width&&
    await draft.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Retry fits the screen ${language}/${width}`,rect);
  }
  await editor.press('Shift+Tab');
  await checkFocus(retry,'Retry is visible between the header and Print bar');
  check(await retry.evaluate(el=>el.matches(':focus-visible')),`keyboard reaches Retry ${width}`);
  await draft.keyboard.press('Enter');
  check(await warning.isVisible()&&await retry.evaluate(el=>el===document.activeElement),`failed Retry keeps focus ${width}`);
  await draft.waitForFunction(()=>!document.querySelector('#printButton').disabled);
  check(await print.isVisible()&&await print.isEnabled(),`printing remains available without storage ${width}`);
  await draft.emulateMedia({media:'print'});
  check(await warning.isHidden()&&await draft.locator('.paper-text').isVisible()&&
   await draft.locator('.paper-text').textContent()==='受付 Desk',`print shows text without the save warning ${width}`);
  await draft.emulateMedia({media:'screen'});
  check(await warning.isVisible(),`printing does not dismiss the warning ${width}`);
  await draft.evaluate(()=>{window.restoreStorage();});
  // Switching to print media hides the focused button and can clear focus.
  if(width===320)await retry.tap();else await retry.press('Enter');
  await checkFocus(editor,'successful Retry shows the editor');
  const saved=await draft.evaluate(()=>JSON.parse(localStorage.getItem('max-text-print:v1')));
  check(await warning.isHidden()&&saved?.text==='受付 Desk'&&saved.language==='en',`Retry saves the current draft ${width}`,saved);
  await draft.close();
 }
 await page.goto(source);await page.locator('#editor').fill('「受付」ABC 123、。\nご案内（２階）');
 const ready=()=>page.waitForFunction(()=>!document.querySelector('#printButton').disabled);
 const setting=async(id,value)=>{await page.locator('#'+id).selectOption(value);await ready();};
 const geometry=()=>page.evaluate(()=>{
  const p=document.querySelector('.paper.is-preview-active'),c=p.querySelector('.paper-content'),t=p.querySelector('.paper-text');
  const r=document.createRange();r.selectNodeContents(t);const cr=c.getBoundingClientRect();
  return {paper:{width:p.style.width,height:p.style.height},font:parseFloat(t.style.fontSize),writing:getComputedStyle(t).writingMode,text:t.textContent,
   outside:[...r.getClientRects()].filter(b=>b.width&&b.height&&(b.left<cr.left-.8||b.right>cr.right+.8||b.top<cr.top-.8||b.bottom>cr.bottom+.8)).map(b=>({left:b.left-cr.left,right:b.right-cr.right,top:b.top-cr.top,bottom:b.bottom-cr.bottom}))};
 });
 await ready();
 for(const language of ['ja','en']){
  if(await page.locator('html').getAttribute('lang')!==language) await page.locator('#languageButton').click();
  check(await page.locator('#lineHeight').getAttribute('aria-label')===(language==='ja'?'行間':'Line height'),`slider name ${language}`);
  for(const width of [1360,320]){
   await page.setViewportSize({width,height:900});
   const main=page.getByRole('main');
   check(await main.count()===1 && await main.locator('#editor').isVisible(),`single main landmark contains the editor ${language}/${width}`);
   check(await main.locator('[data-i18n="introLead"]').isVisible(),`intro in main ${language}/${width}`);
   if(width>980)check(await main.locator('[data-i18n="localOnly"]').isVisible(),`local processing notice in main ${language}/${width}`);
   if(width===320){
    const targets=await page.evaluate(()=>{
      const size=id=>{const r=document.querySelector(id).getBoundingClientRect();return {width:r.width,height:r.height};};
      return {help:size('#helpButton'),language:size('#languageButton')};
    });
    for(const [id,rect] of Object.entries(targets)){
      check(rect.width>=44&&rect.height>=44,`mobile ${id} meets 44px tap size ${language}`,rect);
    }
    check(await page.locator('#customMargin').getAttribute('aria-label')===(language==='ja'?'余白を指定（mm）':'Custom margin (mm)'),`localized custom margin label ${language}`);
    check(await page.locator('.local-badge').isHidden(),`mobile local badge hidden ${language}`);
    check(await page.locator('#mobileSettingsToggle').isVisible(),`mobile settings disclosure visible ${language}`);
    check(await page.locator('#settingsBody').isHidden(),`mobile settings collapsed ${language}`);
    await page.locator('#mobileSettingsToggle').click();
    check(await page.locator('#settingsBody').isVisible(),`mobile settings expanded ${language}`);
    check(await page.locator('#extraSettingsBody').isHidden(),`mobile optional settings collapsed ${language}`);
    await page.locator('#mobileExtraSettingsToggle').click();
    check(await page.locator('#extraSettingsBody').isVisible(),`mobile optional settings expanded ${language}`);
    check(await page.locator('#autoWrapToggle').isVisible(),`mobile wrapping option reachable ${language}`);
    await page.locator('#mobileExtraSettingsToggle').click();
    check(await page.locator('#extraSettingsBody').isHidden(),`mobile optional settings can reclose ${language}`);
    await page.locator('#mobileSettingsToggle').click();
   }
   check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`no horizontal page overflow ${language}/${width}`);
   await page.locator('#helpButton').click();
   check(await page.locator('#closeHelpButton').isVisible(),`Help header close reachable ${language}/${width}`);
   check(await page.locator('#helpOkButton').count()===0,`Help footer close removed ${language}/${width}`);
   const shell=await page.evaluate(()=>{
    const footer=document.querySelector('.app-footer'),link=footer.querySelector('a.footer-link');
    return {title:document.querySelector('header h1')?.textContent.trim(),lead:document.querySelector('.page-intro p')?.textContent.trim(),
     headerVersion:!!document.querySelector('#versionBadge'),footerVisible:!!footer.getClientRects().length,
     footerText:footer.textContent,repo:link?.href};
   });
   check(shell.title===config.name&&!shell.headerVersion&&!!shell.lead,`compact heading and introduction ${language}/${width}`,shell);
   check(shell.footerVisible===(width>980)&&shell.footerText.includes('MIT')&&shell.repo===repo,`desktop-only repository footer ${language}/${width}`,shell);
   const about=page.locator('#helpDialog .build-details > summary');
   const licenseSummary=page.locator('#helpDialog .license-details > summary');
   check((await about.innerText()).trim()===(language==='ja'?'アプリ情報':'About this app'),`localized app information ${language}/${width}`);
   // Keyboard-generated clicks have zero coordinates; they are not backdrop clicks.
   await about.press('Enter');
   await licenseSummary.press('Space');
   check(await page.locator('#appLicenseText').isVisible()&&(await page.locator('#appLicenseText').textContent()).trim()===license,`keyboard opens full MIT license ${language}/${width}`);
   check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.dialog-body').scrollWidth<=document.querySelector('.dialog-body').clientWidth+1),`open license fits ${language}/${width}`);
   await licenseSummary.press('Space');await about.press('Enter');
   await page.keyboard.press('Escape');
   check(!(await page.locator('#helpDialog').evaluate(el=>el.open)),`Help Esc ${language}/${width}`);
  }
 }
 // Typing a custom margin used to leave native printing at 10 mm and make
 // the first click disable Print on blur. Check real browser event ordering.
 for(const width of [1360,320]){
  const custom=await browser.newPage({viewport:{width,height:width===320?568:900},locale:'ja-JP'});
  await custom.goto(source);
  await custom.locator('#editor').fill('本日休業');
  if(width===320)await custom.locator('#mobileSettingsToggle').click();
  await custom.locator('#marginGroup [data-value="custom"]').click();
  await custom.waitForFunction(()=>!document.querySelector('#printButton').disabled);
  await custom.evaluate(()=>{
   window.handoffs=[];
   window.print=()=>window.handoffs.push(document.querySelector('.paper-content').style.left);
   addEventListener('beforeprint',()=>{window.printMargin=document.querySelector('.paper-content').style.left;});
  });
  await custom.locator('#customMargin').fill('35');
  const pdf=await PDFDocument.load(await custom.pdf({preferCSSPageSize:true,printBackground:true}));
  const native=await custom.evaluate(()=>({margin:window.printMargin,focused:document.activeElement.id,calls:window.handoffs.length}));
  check(pdf.getPageCount()===1&&native.margin==='35mm'&&native.focused==='customMargin'&&!native.calls,`focused margin reaches native print ${width}`,native);
  await custom.locator(width===320?'#mobilePrintButton':'#printButton').click();
  await custom.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  const calls=await custom.evaluate(()=>window.handoffs);
  check(calls.length===1&&calls[0]==='35mm',`first direct Print click uses the edited margin ${width}`,calls);
  await custom.close();
 }
 // Mobile uses a continuous editor -> settings -> preview flow rather than tabs.
 // Use a separate browser context so viewport and print-setting changes cannot
 // influence the desktop PDF geometry regression suite.
 {
 const mobileErrors=[];
 const mobilePage=await browser.newPage({viewport:{width:390,height:844},locale:'ja-JP'});
 mobilePage.on('pageerror',e=>mobileErrors.push(e.message));
 const page=mobilePage;
 const mobileReady=()=>page.waitForFunction(()=>!document.querySelector('#mobilePrintButton').disabled);
 await page.goto(source);
 await page.setViewportSize({width:390,height:844});
 await page.locator('#editor').fill('本日休業');await mobileReady();
 const mobileRects=await page.evaluate(()=>{
  const rect=id=>{const r=document.querySelector(id).getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};};
  return {editor:rect('#editor'),settings:rect('#settingsSection'),preview:rect('#previewSection'),print:rect('#mobilePrintButton')};
 });
 check(mobileRects.editor.bottom<=mobileRects.settings.top&&mobileRects.settings.bottom<=mobileRects.preview.top,'mobile order: editor, settings, preview',mobileRects);
 check(mobileRects.print.left>=0&&mobileRects.print.right<=390&&mobileRects.print.bottom<=844,'mobile Print action within viewport',mobileRects.print);
 check(!(await page.locator('#printChecklist').evaluate(el=>el.open)),'mobile preprint checklist collapsed by default');
 check(await page.locator('#fitChip').isVisible(),'fitted paper size visible');
 const editorHeight=await page.locator('#editor').evaluate(el=>el.getBoundingClientRect().height);
 check(editorHeight<=96,'mobile editor reduced so preview appears sooner',editorHeight);
 check(await page.locator('#mobilePageSplitSelect option').count()===3,'mobile split selector has three options');
 check(await page.locator('.print-hint svg').count()===0,'PDF guidance has no ambiguous info icon');
 await page.locator('#mobilePageSplitSelect').selectOption('char');await mobileReady();
 check(await page.locator('.paper').count()===4,'mobile page split select generates four pages');
 check(await page.locator('#mobilePrintButton').isEnabled(),'mobile Print enabled for valid input');
 await page.locator('#mobileSettingsToggle').click();
 check(await page.locator('#verticalWritingNote').isHidden(),'vertical writing note hidden in horizontal mode');
 await page.locator('#writingMode').selectOption('vertical-rl');await mobileReady();
 check(await page.locator('#verticalWritingNote').isVisible(),'vertical writing note visible for vertical mode');
 await page.locator('#writingMode').selectOption('horizontal-tb');await mobileReady();
 check(await page.locator('#verticalWritingNote').isHidden(),'vertical writing note rehidden after horizontal mode');
 check(await page.locator('#mobileExtraSettingsToggle').isVisible(),'mobile optional settings control visible');
 check(await page.locator('#extraSettingsBody').isHidden(),'mobile extra options initially collapsed');
 await page.locator('#mobileExtraSettingsToggle').click();
 await page.locator('#textAlign').selectOption('left');await mobileReady();
 check(await page.locator('#textAlign').inputValue()==='left','mobile alignment options remain functional');
 await page.locator('#mobileExtraSettingsToggle').click();
 await page.locator('#paperSize').selectOption('A5');await mobileReady();
 check((await page.locator('#mobileSettingsSummary').innerText()).includes('A5'),'mobile settings summary updated');
 await page.locator('#marginGroup [data-value="0"]').click();await mobileReady();
 check(await page.locator('#printEdgeWarning').isVisible(),'0 mm edge warning visible when checklist closed');
 // Restore defaults so subsequent PDF geometry checks use their original safe margin.
 await page.locator('#marginGroup [data-value="10"]').click();await mobileReady();
 await page.locator('#mobileSettingsToggle').click();
 await page.locator('#mobilePageSplitSelect').selectOption('single');await mobileReady();
 await page.locator('#mobileSettingsToggle').click();
 await page.locator('#paperSize').selectOption('A4');await mobileReady();
 await page.locator('#mobileSettingsToggle').click();
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:path.join(out,'screenshot-mobile-ja.png'),fullPage:true});
 // Regress the reported extra blank sheet in a narrow mobile print layout.
 await page.locator('#mobileSettingsToggle').click();
 await page.locator('#fontFamily').selectOption('mono');await mobileReady();
 await page.locator('#mobileExtraSettingsToggle').click();
 // Earlier UI checks deliberately choose Left. Restore the user's actual
 // Center/Center selections before measuring the one-sheet PDF regression.
 await page.locator('#textAlign').selectOption('center');await mobileReady();
 await page.locator('#verticalAlign').selectOption('center');await mobileReady();
 await page.locator('#lineHeight').evaluate(el=>{el.value='1.29';el.dispatchEvent(new Event('input',{bubbles:true}));});await mobileReady();
 await page.locator('#letterSpacing').evaluate(el=>{el.value='0.20';el.dispatchEvent(new Event('input',{bubbles:true}));});await mobileReady();
 check(await page.locator('.paper').count()===1,'reported settings keep one mobile preview page');
 await page.emulateMedia({media:'print'});
 const mobilePrintPdf=await page.pdf({path:path.join(out,'mobile-A4-mono-line129-spacing020.pdf'),preferCSSPageSize:true,printBackground:true});
 const mobilePrintDocument=await PDFDocument.load(mobilePrintPdf);
 check(mobilePrintDocument.getPageCount()===1,'reported mobile print settings generate exactly one page',mobilePrintDocument.getPageCount());
 await page.emulateMedia({media:'screen'});
 await page.locator('#mobileResetSettingsButton').click();await mobileReady();
 await page.locator('#mobileSettingsToggle').click();
 for(const {width,height} of [{width:393,height:252},{width:844,height:390}]){
  await page.setViewportSize({width,height});
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`mobile landscape no horizontal overflow ${width}x${height}`);
  const bottom=await page.locator('#mobilePrintButton').evaluate(el=>el.getBoundingClientRect().bottom);
  check(bottom<=height,`mobile Print stays inside viewport ${width}x${height}`,bottom);
 }
 check(mobileErrors.length===0,'mobile no JavaScript errors',mobileErrors);
 await mobilePage.close();
 }
 await page.setViewportSize({width:1360,height:900});
 for(const paper of ['A3','A4','A5','Letter'])for(const orientation of ['portrait','landscape'])for(const writing of ['horizontal-tb','vertical-rl'])for(const wrap of [true,false]){
  await setting('paperSize',paper);await page.locator(`#orientationGroup [data-value="${orientation}"]`).click();await setting('writingMode',writing);await page.locator('#autoWrapToggle').setChecked(wrap);await ready();
  await page.locator('#editor').fill('「受付」ABC 123、。\nご案内（２階）');await ready();
  const g=await geometry();check(!g.outside.length,`fit ${paper}/${orientation}/${writing}/wrap${wrap}`,g);
 }
 await setting('paperSize','A4');await page.locator('#autoWrapToggle').uncheck();
 for(const writing of ['horizontal-tb','vertical-rl'])for(const alignment of ['left','center','right'])for(const vertical of ['start','center','end']){
  await setting('writingMode',writing);await setting('textAlign',alignment);await setting('verticalAlign',vertical);
  await page.locator('#editor').fill('日本語ABCDE'.repeat(30));await ready();const g=await geometry();check(!g.outside.length,`nowrap alignment ${writing}/${alignment}/${vertical}`,g);
 }
 await setting('textAlign','center');await setting('verticalAlign','center');
 await page.locator('details.advanced').evaluate(el=>{el.open=true;});
 await setting('outline','1.4');
 await page.locator('#lineHeight').evaluate(el=>{el.value='0.85';el.dispatchEvent(new Event('input',{bubbles:true}));});await ready();
 for(const writing of ['horizontal-tb','vertical-rl'])for(const wrap of [true,false]){
  await setting('writingMode',writing);await page.locator('#autoWrapToggle').setChecked(wrap);
  await page.locator('#editor').fill('「大歓迎」ABC 123、。\n（ご案内）gjpq');await ready();
  const g=await geometry();check(!g.outside.length,`tight leading and outline ${writing}/${wrap}`,g);
 }
 await setting('outline','0');await page.locator('#lineHeight').evaluate(el=>{el.value='1.05';el.dispatchEvent(new Event('input',{bubbles:true}));});await ready();
 await setting('textAlign','center');await setting('verticalAlign','center');await page.locator('#autoWrapToggle').check();
 await page.locator('#pageSplitGroup [data-value="line"]').click();await page.locator('#editor').fill('受付\nこちらでご案内します');await ready();
 const fonts=()=>page.locator('.paper-text').evaluateAll(els=>els.map(el=>parseFloat(el.style.fontSize)));
 const independent=await fonts();check(independent[0]!==independent[1],'independent font maxima',independent);
 await page.locator('#uniformFontToggle').check();await ready();const common=await fonts();check(common[0]===common[1]&&common[0]===Math.min(...independent),'common maximum',common);
 await page.emulateMedia({media:'print'});check(!(await page.locator('.print-summary').isVisible()),'print summary is not printed');await page.emulateMedia({media:'screen'});
 for(const [paper,dims] of [['A3',[297,420]],['A4',[210,297]],['A5',[148,210]],['Letter',[215.9,279.4]]])for(const orientation of ['portrait','landscape'])for(const writing of ['horizontal-tb','vertical-rl']){
  await setting('paperSize',paper);await page.locator(`#orientationGroup [data-value="${orientation}"]`).click();await setting('writingMode',writing);
  await page.emulateMedia({media:'print'});
  const pdf=await page.pdf({path:path.join(out,`${paper}-${orientation}-${writing}.pdf`),preferCSSPageSize:true,printBackground:true});const doc=await PDFDocument.load(pdf);
  await page.emulateMedia({media:'screen'});
  const expected=orientation==='landscape'?[dims[1],dims[0]]:dims;
  check(doc.getPageCount()===2,`PDF page count ${paper}/${orientation}/${writing}`,doc.getPageCount());
  for(const p of doc.getPages()){const {width,height}=p.getSize();check(Math.abs(width-expected[0]*72/25.4)<1.2&&Math.abs(height-expected[1]*72/25.4)<1.2,`PDF paper ${paper}/${orientation}/${writing}`,{width,height});}
 }
 // A single A4 sheet must never produce a blank second page at the reported settings.
 await page.locator('#pageSplitGroup [data-value="single"]').click();
 await setting('paperSize','A4');
 await page.locator('#orientationGroup [data-value="auto"]').click();
 await setting('writingMode','horizontal-tb');
 await setting('fontFamily','mono');
 await page.locator('#marginGroup [data-value="10"]').click();
 await page.locator('#autoWrapToggle').check();
 await page.locator('#boldToggle').check();
 await page.locator('#lineHeight').evaluate(el=>{el.value='1.29';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#letterSpacing').evaluate(el=>{el.value='0.20';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#editor').fill('本日休業');await ready();
 check(await page.locator('.paper').count()===1,'reported settings create one preview page');
 await page.emulateMedia({media:'print'});
 const exactPdf=await page.pdf({path:path.join(out,'one-page-A4-mono-line129-spacing020.pdf'),preferCSSPageSize:true,printBackground:true});
 const exactDocument=await PDFDocument.load(exactPdf);
 check(exactDocument.getPageCount()===1,'reported settings print one page without blank sheet',exactDocument.getPageCount());
 const sizes=await page.locator('.paper').evaluate(el=>{
   const r=el.getBoundingClientRect();
   return {width:r.width,height:r.height,physicalWidth:210*96/25.4,physicalHeight:297*96/25.4};
 });
 check(sizes.width<sizes.physicalWidth&&sizes.height<sizes.physicalHeight,'printed page reserves rounding tolerance',sizes);
 // Browser text-align:center includes trailing letter-spacing in its advance width.
 // Subtract half that extra spacing from the Range center to estimate ink centering.
 const opticalCenter=()=>page.evaluate(()=>{
   const paper=document.querySelector('.paper.is-preview-active');
   const text=paper.querySelector('.paper-text');
   const range=document.createRange();range.selectNodeContents(text);
   const r=range.getBoundingClientRect(),p=paper.getBoundingClientRect(),cs=getComputedStyle(text);
   const spacing=parseFloat(cs.letterSpacing)||0, vertical=cs.writingMode.startsWith('vertical');
   const center=vertical?(r.top+r.bottom-p.top-p.bottom)/2:(r.left+r.right-p.left-p.right)/2;
   return {axis:vertical?'vertical':'horizontal',rangeCenter:center,spacing,
     inkCenterOffset:center-spacing/2,inlineStart:parseFloat(cs.paddingInlineStart),inlineEnd:parseFloat(cs.paddingInlineEnd)};
 });
 const horizontalCenter=await opticalCenter();
 check(Math.abs(horizontalCenter.inkCenterOffset)<2,'positive letter spacing keeps visible glyphs centered',horizontalCenter);
 check(Math.abs(horizontalCenter.inlineStart-horizontalCenter.inlineEnd-horizontalCenter.spacing)<.5,'balanced inline padding accounts for letter spacing',horizontalCenter);
 await page.emulateMedia({media:'screen'});
 await page.locator('#letterSpacing').evaluate(el=>{el.value='-0.08';el.dispatchEvent(new Event('input',{bubbles:true}));});await ready();
 await page.emulateMedia({media:'print'});
 const negativeCenter=await opticalCenter();
 check(Math.abs(negativeCenter.inkCenterOffset)<2,'negative letter spacing also centers visible glyphs',negativeCenter);
 await page.emulateMedia({media:'screen'});
 await page.locator('#letterSpacing').evaluate(el=>{el.value='0.20';el.dispatchEvent(new Event('input',{bubbles:true}));});await ready();
 await setting('writingMode','vertical-rl');
 await page.emulateMedia({media:'print'});
 const verticalCenter=await opticalCenter();
 check(Math.abs(verticalCenter.inkCenterOffset)<2,'vertical centered text compensates trailing letter spacing',verticalCenter);
 const verticalCenteredPdf=await page.pdf({path:path.join(out,'one-page-A4-vertical-centered-spacing020.pdf'),preferCSSPageSize:true,printBackground:true});
 const verticalCenteredDocument=await PDFDocument.load(verticalCenteredPdf);
 check(verticalCenteredDocument.getPageCount()===1,'vertical letter spacing still prints one page',verticalCenteredDocument.getPageCount());
 await page.emulateMedia({media:'screen'});
 // A fallback glyph may paint outside its DOM Range. Compare the same
 // print-media sheet with and without the inner clip, not just its line boxes.
 await page.locator('#letterSpacing').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 for(const leading of ['0.85','0.90']){
  await page.locator('#lineHeight').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},leading);await ready();
  await page.emulateMedia({media:'print'});
  const sheet=page.locator('.paper'),content=sheet.locator('.paper-content');
  const guarded=await content.evaluate(el=>getComputedStyle(el).overflow==='hidden');
  const clipped=await sheet.screenshot();
  await content.evaluate(el=>{el.style.overflow='visible';});
  const full=await sheet.screenshot();
  await content.evaluate(el=>{el.style.overflow='';});
  check(guarded&&clipped.equals(full),`vertical monospace CJK ink fits at line height ${leading}`);
  await page.emulateMedia({media:'screen'});
 }
 // Fallback glyph ink may extend beyond the font metric box, including
 // Arabic descenders. Test ordinary Arabic with and without vowel marks in
 // real print media, retaining all existing CJK/letter-spacing checks above.
 await setting('fontFamily','sans');
 await page.locator('#lineHeight').evaluate(el=>{el.value='1.05';el.dispatchEvent(new Event('input',{bubbles:true}));});
 for(const text of ['مرحبا بالعالم','مَرْحَبًا بالعالم']){
  await page.locator('#editor').fill(text);await ready();
  for(const writing of ['horizontal-tb','vertical-rl']){
   await setting('writingMode',writing);
   for(const leading of ['1.05','0.85']){
    await page.locator('#lineHeight').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},leading);await ready();
    await page.emulateMedia({media:'print'});
    const sheet=page.locator('.paper'),content=sheet.locator('.paper-content');
    const clipped=await sheet.screenshot();
    await content.evaluate(el=>{el.style.overflow='visible';});
    const full=await sheet.screenshot();
    await content.evaluate(el=>{el.style.overflow='';});
    check(clipped.equals(full),`Arabic ink stays inside the safe area ${text}/${writing}/${leading}`);
    await page.emulateMedia({media:'screen'});
   }
  }
 }
 await setting('writingMode','horizontal-tb');
 await page.locator('#pageSplitGroup [data-value="line"]').click();
 await page.locator('#uniformFontToggle').check();await ready();
 await page.locator('#lineHeight').evaluate(el=>{el.value='1.05';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#letterSpacing').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 // Use a count of DOM measurement calls, not a machine-specific time limit.
 // Repeated page content shares one measurement, and unchanged print rechecks
 // only the final geometry rather than running the complete binary search.
 await page.locator('#editor').fill(Array(200).fill('受付 Desk').join('\n'));await ready();
 await page.evaluate(()=>document.fonts.ready);
 const measurementCount=await page.evaluate(()=>{
  const original=document.createRange;let count=0;
  document.createRange=function(){count++;return original.call(this);};
  try{
   window.dispatchEvent(new Event('beforeprint'));const cached=count;
   count=0;
   document.fonts.dispatchEvent(new Event('loadingdone'));
   window.dispatchEvent(new Event('beforeprint'));
   return {cached,invalidated:count};
  }finally{document.createRange=original;}
 });
 check(measurementCount.cached<=2&&measurementCount.invalidated>10&&measurementCount.invalidated<80,
  'repeated pages and unchanged print reuse fits; font events invalidate the cache',measurementCount);
 await page.locator('#editor').fill(Array.from({length:200},(_,i)=>`Page ${i+1}`).join('\n'));await ready();
 check(await page.locator('.paper').count()===200,'200 pages rendered');
 const manySizes=await fonts();check(new Set(manySizes).size===1,'200 pages share common size');
 await page.locator('#pageNumber').fill('180');await page.locator('#goPageButton').click();check(await page.locator('.paper.is-preview-active').getAttribute('data-page-index')==='179','direct jump to page 180');
 await page.locator('#editor').fill(Array.from({length:201},(_,i)=>`Page ${i+1}`).join('\n'));
 await page.waitForFunction(()=>document.querySelector('#pageLimitWarning').classList.contains('show'));check(!(await page.locator('#printButton').isEnabled()),'201 pages disable printing');
 // Native Ctrl+P cannot be canceled. Show a clear warning sheet instead of
 // silently treating the current preview as a valid complete print job.
 await page.emulateMedia({media:'print'});
 let blocked=await PDFDocument.load(await page.pdf({preferCSSPageSize:true,printBackground:true}));
 check(blocked.getPageCount()===1&&await page.locator('#printGuard').isVisible()&&
   !(await page.locator('#pagesContainer').isVisible())&&/201/.test(await page.locator('#printGuard').textContent())&&/200/.test(await page.locator('#printGuard').textContent()),
  'native print of an over-limit job contains a warning, not a partial sign');
 await page.emulateMedia({media:'screen'});
 check(await page.locator('.paper.is-preview-active').isVisible(),'over-limit page remains available for preview');

 await page.locator('#editor').fill('受付\nこちらでご案内します');await ready();
 await page.emulateMedia({media:'print'});
 check(!(await page.locator('#printGuard').isVisible())&&await page.locator('#pagesContainer').isVisible(),'valid job restores real print output after warning');
 await page.emulateMedia({media:'screen'});
 await page.locator('#pageSplitGroup [data-value="single"]').click();await setting('paperSize','A4');
 await page.locator('#marginGroup [data-value="0"]').click();await ready();
 await page.locator('#backgroundColor').fill('#164a47');await ready();
 await page.emulateMedia({media:'print'});
 const colored=await PDFDocument.load(await page.pdf({path:path.join(out,'zero-margin-color.pdf'),preferCSSPageSize:true,printBackground:true}));
 check(colored.getPageCount()===1&&await page.evaluate(()=>document.querySelector('#printPageStyle').sheet.cssRules[0].style.backgroundColor==='rgb(22, 74, 71)'),
  'full-page background is independent of the one-pixel print flow tolerance');
 await page.emulateMedia({media:'screen'});
 await page.locator('#backgroundColor').fill('#ffffff');await ready();
 await page.locator('#marginGroup [data-value="10"]').click();await ready();
 await setting('writingMode','vertical-rl');await page.locator('#editor').fill('「受付」ABC 123、。\nご案内（２階）');await ready();
 await page.emulateMedia({media:'print'});await page.pdf({path:path.join(out,'vertical-mixed.pdf'),preferCSSPageSize:true,printBackground:true});await page.emulateMedia({media:'screen'});
 await page.emulateMedia({media:'screen'});await setting('paperSize','A4');await setting('writingMode','vertical-rl');await page.locator('#pageSplitGroup [data-value="single"]').click();await page.locator('#editor').fill('春の文化祭\n開催のご案内');await ready();
 if(await page.locator('html').getAttribute('lang')!=='ja')await page.locator('#languageButton').click();await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:path.join(out,'screenshot-ja.png')});
 await page.locator('#languageButton').click();await page.screenshot({path:path.join(out,'screenshot-en.png')});
 for(const variant of ['dist/index.html','dist/index.self-extract.html','max-text-print.html']){
  const local=await browser.newPage();const localErrors=[];local.on('pageerror',e=>localErrors.push(e.message));
  await local.goto(pathToFileURL(path.join(root,variant)).href);await local.locator('#editor').fill('Local file');
  await local.waitForFunction(()=>!document.querySelector('#printButton').disabled);
  const version=await local.evaluate(()=>({
   app:document.querySelector('#buildVersion')?.textContent,footer:document.querySelector('#footerVersion')?.textContent,
   header:!!document.querySelector('#versionBadge')
  }));
  check(version.app===config.version&&version.footer==='v'+config.version&&!version.header&&!localErrors.length,`file opening ${variant}`,{version,localErrors});
  await local.close();
 }
 check(requests.filter(url=>/^https?:/.test(url)&&url!==source).length===0,'no runtime network requests',requests);
 check(errors.length===0,'no console errors',errors);
 await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,failures},null,2));
 console.log(`${results.length} browser/PDF assertions; ${failures.length} failures`);for(const f of failures)console.log(JSON.stringify(f));assert.equal(failures.length,0);
})().catch(e=>{console.error(e);process.exitCode=1;});
