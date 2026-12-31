'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
const {boot,loadHtml}=require('./interaction-harness.cjs');
const root=path.join(__dirname,'..');

function expandAboutSource() {
  const script = "$t=[IO.File]::ReadAllText((Join-Path $PWD 'src/index.template.html'));" +
    "$s=& ./scripts/expand-app-info.ps1 -Template $t;" +
    "[Console]::Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($s)))";
  const bytes = execFileSync('pwsh', ['-NoProfile','-Command',script],
    {cwd: root, encoding:'utf8', maxBuffer: 12 * 1024 * 1024});
  return Buffer.from(bytes, 'base64').toString('utf8');
}

function normalizeAboutBuild(value) {
  return value.replace(/(<div data-bk-info [^>]*?) data-built="\d{4}-\d\d-\d\d \d\d:\d\d UTC" data-revision="(?:[a-f0-9]{40})?"/, '$1 data-built="BUILD_TIME" data-revision=""')
    .replace(/<a data-bk-source [^>]+>[^<]*<\/a>/, link=>link.replace(/\/tree\/[0-9a-f]{40}(?=["<])/g,''));
}

// Preserve all configuration, versions, embedded assets, and runtime code.
function normalizeDownload(html) {
  return normalizeAboutBuild(html.replace(/\r\n/g,'\n'))
    .replace(/(const BUILD_MANIFEST = \{[^\n]*?"generatedAtUtc":")\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z"/, '$1BUILD_TIME"');
}

const targets=process.argv.slice(2);
if(!targets.length)targets.push('src/index.template.html','dist/index.html','max-text-print.html','dist/index.self-extract.html');

if(targets.includes('dist/index.html')){
  const fresh=readFileSync(path.join(root,'dist/index.html'),'utf8');
  test('download comparison ignores only build provenance and line endings',()=>{
    const expected=normalizeDownload(fresh);
    const otherBuild=fresh.replace(/\r?\n/g,'\r\n')
      .replace(/data-built="[^"]+"/,'data-built="2000-01-01 00:00 UTC"')
      .replace(/data-revision="[^"]*"/,'data-revision=""')
      .replace(/\/tree\/[0-9a-f]{40}/g,'')
      .replace(/"generatedAtUtc":"[^"]+"/,'"generatedAtUtc":"2000-01-01T00:00:00.0000000Z"');
    assert.ok(normalizeDownload(otherBuild)===expected);
    for(const token of ['"version":','"builder":','data-bk-source','id="retryDraft"','function save()','const EMBEDDED_ASSET_BUNDLE']){
      assert.ok(normalizeDownload(fresh.replace(token,'stale'))!==expected,'must detect changes to '+token);
    }
  });
  // The standard build has already overwritten the working copy. On CI, read
  // the blob from the checkout commit, including on shallow PR merge checkouts.
  if(process.env.CI==='true')test('committed max-text-print.html matches the fresh build',()=>{
    const committed=execFileSync('git',['show','HEAD:max-text-print.html'],
      {cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});
    assert.ok(normalizeDownload(committed)===normalizeDownload(fresh),
      'max-text-print.html is stale. Run build-standalone.ps1 and commit the regenerated max-text-print.html.');
  });
}

class DraftStorage extends Map {
  set(key,value){
    if(this.full)throw new DOMException('Storage full','QuotaExceededError');
    return super.set(key,value);
  }
}
for(const target of targets)for(const language of ['ja','en']){
  const file=path.resolve(root,target),label=`${target} / ${language}`;
  const setup=()=>{const app=boot(file,language);app.type(language==='ja'?'以前の掲示':'Previous sign');app.el('clearButton').click();return app;};
  test(`${label}: Help tooltip matches the current-language accessible name`,()=>{
    const app=boot(file,language);
    assert.equal(app.el('helpButton').getAttribute('title'),language==='ja'?'使い方と注意事項':'How to use & notes');
    app.el('languageButton').click();
    assert.equal(app.el('helpButton').getAttribute('title'),language==='ja'?'How to use & notes':'使い方と注意事項');
  });
  test(`${label}: header keeps target-language labels and localized Help across toggle and reload`,()=>{
    const app=boot(file,language);
    const check=(instance,lang)=>{
      const button=instance.el('languageButton'),target=lang==='ja'?'英語に切り替え':'Switch to Japanese';
      assert.equal(instance.document.documentElement.lang,lang);
      assert.equal(button.textContent,lang==='ja'?'EN':'JA');
      assert.equal(button.getAttribute('aria-label'),target);
      assert.equal(button.getAttribute('title'),target);
      assert.equal(instance.el('helpButton').getAttribute('aria-label'),lang==='ja'?'使い方と注意事項':'How to use & notes');
      assert.equal(instance.el('helpButton').getAttribute('title'),lang==='ja'?'使い方と注意事項':'How to use & notes');
    };
    app.type('Keep this script');app.setting('pageSplitGroup','line');
    check(app,language);
    app.el('languageButton').click();check(app,language==='ja'?'en':'ja');
    assert.equal(app.el('editor').value,'Keep this script');assert.equal(app.saved().pageSplit,'line');
    check(boot(file,language,app.stored),language==='ja'?'en':'ja');
    app.el('languageButton').click();check(app,language);
    check(boot(file,language,app.stored),language);
  });
  test(`${label}: removed blank-line splitting is migrated to single-page mode`,()=>{
    const stored=new Map([['max-text-print:v1',JSON.stringify({text:'First\n\nSecond',pageSplit:'blank'})]]);
    const app=boot(file,language,stored);
    assert.equal(app.el('mobilePageSplitSelect').value,'single');
    assert.equal(app.document.querySelectorAll('#pageSplitGroup button').length,3);
    const selectHtml=app.html.slice(app.html.indexOf('id="mobilePageSplitSelect"')).split('</select>')[0];
    assert.equal((selectHtml.match(/<option /g)||[]).length,3);
    app.fit();
    assert.equal(app.el('pagesContainer').children.length,1);
    app.type('Updated');app.fit();
    assert.equal(app.saved().pageSplit,'single');
  });
  test(`${label}: malformed stored settings recover without losing valid defaults`,()=>{
    const stored=new Map([['max-text-print:v1',JSON.stringify({
      text:{unexpected:true},language:'unknown',pageSplit:'oops',paperSize:'A0',
      writingMode:'diagonal',orientation:'sideways',marginPreset:'bad',
      customMargin:999,fontFamily:'bogus',autoWrap:'yes',uniformFontSize:null,
      bold:1,textAlign:'start',verticalAlign:'left',textColor:'red',
      backgroundColor:'#oops',lineHeight:'infinite',letterSpacing:50,outline:20
    })]]);
    const app=boot(file,language,stored);
    assert.equal(app.el('editor').value,'');
    assert.equal(app.el('paperSize').value,'A4');
    assert.equal(app.el('mobilePageSplitSelect').value,'single');
    app.type('Recovered sign');app.fit();
    const saved=app.saved();
    assert.equal(saved.text,'Recovered sign');
    assert.equal(saved.pageSplit,'single');
    assert.equal(saved.paperSize,'A4');
    assert.equal(saved.orientation,'auto');
    assert.equal(saved.marginPreset,'10');
    assert.equal(saved.customMargin,40);
    assert.equal(saved.lineHeight,1.05);
    assert.equal(saved.letterSpacing,0.2);
    assert.equal(saved.outline,0);
    assert.equal(saved.backgroundColor,'#ffffff');
    assert.equal(saved.autoWrap,true);
    assert.equal(saved.bold,true);
    assert.equal(app.el('printButton').disabled,false);
    const badJson=boot(file,language,new Map([['max-text-print:v1','{truncated']]));
    assert.equal(badJson.el('editor').value,'');
    badJson.type('Ready');badJson.fit();
    assert.equal(badJson.el('printButton').disabled,false);
    const valid=boot(file,language,new Map([['max-text-print:v1',JSON.stringify({text:'Keep this text',orientation:'landscape',marginPreset:'5',bold:false})]]));
    assert.equal(valid.el('editor').value,'Keep this text');
    assert.equal(valid.el('paperSize').value,'A4');
    valid.type('Keep this text updated');
    assert.equal(valid.saved().orientation,'landscape');
    assert.equal(valid.saved().bold,false);
  });
  test(`${label}: failed saves guard the latest draft until Retry succeeds`,()=>{
    const stored=new DraftStorage(),app=boot(file,language,stored);
    const warning=app.el('draftWarning'),retry=app.el('retryDraft');
    const guarded=()=>app.window.dispatch('beforeunload').defaultPrevented;
    app.type('Saved');
    assert.equal(warning.hidden,true);
    assert.equal(guarded(),false);

    stored.full=true;
    app.setting('pageSplitGroup','line');
    assert.equal(warning.hidden,false,'a settings-only change can fail');
    assert.equal(guarded(),true);
    app.type('Latest\ndraft');
    app.el('languageButton').click();
    assert.equal(retry.textContent,language==='ja'?'Retry':'再試行');
    retry.click();app.fit();app.expire();
    assert.equal(app.focused,retry);
    assert.equal(warning.hidden,false);
    assert.equal(guarded(),true);
    assert.equal(app.saved().text,'Saved');
    assert.equal(app.el('editor').value,'Latest\ndraft');
    assert.equal(app.el('printButton').disabled,false);
    assert.equal(app.el('mobilePrintButton').disabled,false);
    let printed;
    app.window.print=()=>{printed=app.el('pagesContainer').children.map(p=>p.children[0].children[0].textContent);};
    app.el('printButton').click();app.flushFrames();
    assert.deepEqual(printed,['Latest','draft']);
    assert.equal(warning.hidden,false,'printing cannot dismiss a save warning');

    stored.full=false;
    retry.click();
    assert.equal(warning.hidden,true);
    assert.equal(guarded(),false);
    assert.equal(app.focused,app.el('editor'));
    const reloaded=boot(file,language,stored);
    assert.equal(reloaded.el('editor').value,'Latest\ndraft');
    assert.equal(reloaded.el('mobilePageSplitSelect').value,'line');
    assert.equal(reloaded.document.documentElement.lang,language==='ja'?'en':'ja');
  });
  test(`${label}: failed Clear leaves the previous save until the next successful autosave`,()=>{
    const stored=new DraftStorage(),app=boot(file,language,stored);
    app.type('Saved');
    stored.full=true;
    app.el('clearButton').click();
    assert.equal(app.el('editor').value,'');
    assert.equal(app.saved().text,'Saved');
    assert.equal(app.el('draftWarning').hidden,false);
    assert.equal(app.window.dispatch('beforeunload').defaultPrevented,true);
    stored.full=false;
    app.type('Replacement');
    assert.equal(app.saved().text,'Replacement');
    assert.equal(app.el('draftWarning').hidden,true);
    assert.equal(app.window.dispatch('beforeunload').defaultPrevented,false);
  });
  test(`${label}: mobile split selector and settings disclosure keep the same print state`,()=>{
    const app=boot(file,language);
    const split=app.el('mobilePageSplitSelect'),toggle=app.el('mobileSettingsToggle'),section=app.el('settingsSection');
    assert.equal(split.value,'single');
    assert.equal(toggle.getAttribute('aria-expanded'),'false');
    toggle.click();
    assert.equal(toggle.getAttribute('aria-expanded'),'true');
    assert.equal(section.classList.contains('is-open'),true);
    assert.equal(app.el('verticalWritingNote').hidden,true);
    app.el('writingMode').value='vertical-rl';app.el('writingMode').dispatch('change');
    assert.equal(app.el('verticalWritingNote').hidden,false);
    app.el('writingMode').value='horizontal-tb';app.el('writingMode').dispatch('change');
    assert.equal(app.el('verticalWritingNote').hidden,true);
    app.type('A\nB');
    split.value='line';split.dispatch('change');app.fit();
    assert.equal(app.saved().pageSplit,'line');
    assert.equal(app.el('pageNavStatus').textContent,'1 / 2');
    assert.equal(app.el('mobilePrintButton').disabled,false);
    app.setting('pageSplitGroup','char');
    assert.equal(split.value,'char');
    app.setting('orientationGroup','landscape');
    assert.ok(app.el('mobileSettingsSummary').textContent.includes('A4'));
    app.el('mobileResetSettingsButton').click();
    assert.equal(app.saved().orientation,'auto');
    assert.equal(split.value,'single');
    app.el('appToastAction').click();
    assert.equal(app.saved().orientation,'landscape');
    assert.equal(split.value,'char');
    toggle.click();
    assert.equal(toggle.getAttribute('aria-expanded'),'false');
    app.el('languageButton').click();
    assert.equal(app.el('mobileSettingsToggle').getAttribute('aria-expanded'),'false');
    assert.equal(app.el('mobileExtraSettingsToggle').getAttribute('aria-expanded'),'false');
    app.el('mobileSettingsToggle').click();
    app.el('mobileExtraSettingsToggle').click();
    assert.equal(app.el('mobileExtraSettingsToggle').getAttribute('aria-expanded'),'true');
    assert.equal(app.el('settingsSection').classList.contains('extra-open'),true);
    app.el('mobileExtraSettingsToggle').click();
    assert.equal(app.el('mobileExtraSettingsToggle').getAttribute('aria-expanded'),'false');
    assert.equal(app.el('mobileSettingsSummary').textContent.includes('A4'),true);
  });
  test(`${label}: immediate Clear Undo restores persisted text and preview`,()=>{
    const app=setup();assert.equal(app.el('editor').value,'');assert.equal(app.saved().text,'');assert.equal(app.focused,app.el('editor'));
    app.el('appToastAction').click();app.fit();assert.equal(app.el('editor').value,language==='ja'?'以前の掲示':'Previous sign');assert.equal(app.saved().text,app.el('editor').value);assert.equal(app.el('printButton').disabled,false);
    assert.equal(boot(file,language,app.stored).el('editor').value,app.el('editor').value);
  });
  for(const event of ['input','beforeinput','compositionstart'])test(`${label}: ${event} invalidates Clear Undo and captured callback`,()=>{
    const app=setup(),stale=app.el('appToastAction').onclick;
    if(event==='input')app.type(language==='ja'?'新しい掲示':'New sign');else app.el('editor').dispatch(event);
    assert.equal(app.el('appToastAction').hidden,true);assert.equal(app.el('appToastAction').onclick,null);
    stale();assert.equal(app.el('editor').value,event==='input'?(language==='ja'?'新しい掲示':'New sign'):'');
    if(event!=='input')app.type('新しい sign');
    stale();assert.equal(boot(file,language,app.stored).el('editor').value,app.el('editor').value);
  });
  test(`${label}: edit then delete does not revive old Undo`,()=>{
    const app=setup(),stale=app.el('appToastAction').onclick;app.type('new');app.type('');stale();assert.equal(app.saved().text,'');
  });
  test(`${label}: a second Clear owns its Undo; old callback cannot consume it`,()=>{
    const app=setup(),old=app.el('appToastAction').onclick;app.type('second');app.el('clearButton').click();const current=app.el('appToastAction').onclick;
    old();assert.equal(app.el('editor').value,'');assert.equal(app.el('appToastAction').onclick,current);current();assert.equal(app.saved().text,'second');old();assert.equal(app.saved().text,'second');
  });
  test(`${label}: expired and replaced Clear callbacks stay inert`,()=>{
    const app=setup(),expired=app.el('appToastAction').onclick;app.expire();expired();assert.equal(app.el('editor').value,'');assert.equal(app.el('appToastAction').hidden,true);
    app.type('again');app.el('clearButton').click();const replaced=app.el('appToastAction').onclick;app.el('sampleButton').click();const sample=app.el('editor').value;replaced();assert.equal(app.el('editor').value,sample);assert.equal(app.saved().text,sample);
  });
  test(`${label}: a replaced toast timer cannot hide a newer Clear Undo`,()=>{
    const app=setup(),oldTimer=[...app.timers.values()].find(t=>t.delay===5000).fn;
    app.type('second');app.el('clearButton').click();oldTimer();
    assert.equal(app.el('appToastAction').hidden,false);app.el('appToastAction').click();assert.equal(app.saved().text,'second');
  });
  test(`${label}: Clear callback also checks editor contents before an input event arrives`,()=>{
    const app=setup(),stale=app.el('appToastAction').onclick;app.el('editor').value='newer DOM text';stale();assert.equal(app.el('editor').value,'newer DOM text');
  });
  test(`${label}: settings/language changes preserve immediate text Undo`,()=>{
    const app=setup();app.setting('orientationGroup','landscape');app.setting('marginGroup','5');app.el('languageButton').click();app.el('appToastAction').click();assert.notEqual(app.saved().text,'');assert.equal(app.saved().orientation,'landscape');assert.equal(app.saved().marginPreset,'5');
  });
  test(`${label}: editing only invalidates Clear Undo, not settings-reset Undo`,()=>{
    const app=boot(file,language);app.setting('orientationGroup','landscape');app.el('resetSettingsButton').click();app.type('new');app.el('appToastAction').click();assert.equal(app.saved().orientation,'landscape');assert.equal(app.saved().text,'new');
  });
  test(`${label}: Help blocks page arrows without intercepting dialog keys; close restores navigation`,()=>{
    const app=boot(file,language);app.type('One\n二\nThree');app.setting('pageSplitGroup','line');app.fit();assert.equal(app.el('pageNavStatus').textContent,'1 / 3');app.el('helpButton').click();
    for(const key of ['ArrowRight','ArrowLeft'])assert.equal(app.press(key,app.el('closeHelpButton')).defaultPrevented,false);
    assert.equal(app.el('pageNavStatus').textContent,'1 / 3');app.el('closeHelpButton').click();assert.equal(app.press('ArrowRight').defaultPrevented,true);assert.equal(app.el('pageNavStatus').textContent,'2 / 3');
    for(const id of ['editor','customMargin','fontFamily'])assert.equal(app.press('ArrowRight',app.el(id)).defaultPrevented,false);
    assert.equal(app.press('ArrowRight',app.document.body,{ctrlKey:true}).defaultPrevented,false);assert.equal(app.el('pageNavStatus').textContent,'2 / 3');app.press('ArrowLeft');assert.equal(app.el('pageNavStatus').textContent,'1 / 3');
  });
  test(`${label}: header Help close and backdrop preserve input across repeated openings`,()=>{
    const app=boot(file,language);app.type('Keep this sign');app.setting('pageSplitGroup','line');app.fit();
    const before=JSON.stringify(app.saved()),dialog=app.el('helpDialog');
    for(const close of [()=>app.el('closeHelpButton').click(),()=>dialog.dispatch('click',{clientX:0,clientY:0})]){
      app.el('helpButton').click();assert.equal(dialog.open,true);
      dialog.dispatch('click',{clientX:20,clientY:20});assert.equal(dialog.open,true,'inside clicks keep Help open');
      close();assert.equal(dialog.open,false);assert.equal(app.el('editor').value,'Keep this sign');assert.equal(JSON.stringify(app.saved()),before);
    }
  });

  const pages=Array.from({length:200},(_,i)=>`Page ${i+1}`);
  const withPages=(count=3)=>{
    const app=boot(file,language);app.type(pages.slice(0,count).join('\n'));app.setting('pageSplitGroup','line');app.fit();app.flushFrames();
    app.prints=[];app.window.print=()=>app.prints.push(app.el('pagesContainer').children.map(p=>p.children[0].children[0].textContent));return app;
  };
  const jump=(app,value,enter=false)=>{
    const input=app.el('pageNumber');assert.ok(input,'page number input exists');input.value=value;input.dispatch('input');
    return enter?input.dispatch('keydown',{key:'Enter'}):app.el('goPageButton').click();
  };
  test(`${label}: the all-pages print summary appears only for printable jobs`,()=>{
    const app=withPages(3),summary=app.el('pagePrintSummary');
    assert.match(summary.textContent,/3/);
    app.type([...pages,'Page 201'].join('\n'));app.fit();
    assert.equal(summary.textContent,'');
    jump(app,'201');
    assert.match(app.el('pageLimitWarning').textContent,/201/);
    assert.equal(summary.textContent,'');
    const box=app.el('measureBox');
    box.scrollHeight=box.clientHeight+1;
    app.type('A\nB');app.fit();
    assert.ok(app.el('printButton').disabled);
    assert.equal(summary.textContent,'');
    box.scrollHeight=box.clientHeight;
    app.type(pages.join('\n'));app.fit();
    assert.match(summary.textContent,/200/);
  });
  test(`${label}: direct page jump selects 180 and 200 without changing all-page output`,()=>{
    const app=withPages(200),before=JSON.stringify(app.saved()),papers=app.el('pagesContainer').children;
    jump(app,'180');assert.equal(app.el('pageNavStatus').textContent,'180 / 200');assert.equal(app.el('pageNumber').value,'180');
    assert.equal(papers.filter(p=>p.classList.contains('is-preview-active')).length,1);assert.equal(papers[179].classList.contains('is-preview-active'),true);
    assert.match(app.el('previewStatus').textContent,/180\/200/);assert.equal(app.el('pagesContainer').children,papers);assert.equal(JSON.stringify(app.saved()),before);
    assert.equal(jump(app,'200',true).defaultPrevented,true);assert.equal(app.el('nextPageButton').disabled,true);
    app.el('prevPageButton').click();assert.equal(app.el('pageNumber').value,'199');app.press('ArrowLeft');assert.equal(app.el('pageNumber').value,'198');
    jump(app,'1');assert.equal(app.el('prevPageButton').disabled,true);app.el('printButton').click();jump(app,'180');app.flushFrames();assert.deepEqual(app.prints[0],pages);
  });
  test(`${label}: page input leaves intermediate typing alone and validates only Go or Enter`,()=>{
    const app=withPages(200),input=app.el('pageNumber');assert.ok(input,'page number input exists');
    for(const value of ['','0','-1','1.5','201','abc','1e2','Infinity']){
      input.value=value;input.dispatch('input');assert.equal(input.value,value);assert.equal(app.el('pageNavStatus').textContent,'1 / 200');
      input.dispatch('keydown',{key:'Enter'});assert.equal(input.value,value);assert.equal(app.el('pageNavStatus').textContent,'1 / 200');
      assert.equal(input.getAttribute('aria-invalid'),'true');assert.match(app.el('pageJumpError').textContent,language==='ja'?/1.*200.*整数/:/whole number.*1.*200/);
    }
    jump(app,'180');assert.equal(input.getAttribute('aria-invalid'),'false');assert.equal(app.el('pageJumpError').textContent,'');
    for(const key of ['ArrowLeft','ArrowRight'])assert.equal(app.press(key,input).defaultPrevented,false);
    assert.equal(app.el('pageNavStatus').textContent,'180 / 200');
    input.value='100';assert.equal(input.dispatch('keydown',{key:'Enter',isComposing:true}).defaultPrevented,false);assert.equal(app.el('pageNumber').value,'100');assert.equal(app.el('pageNavStatus').textContent,'180 / 200');
  });
  test(`${label}: direct page range follows newer text and split settings, including over-limit preview`,()=>{
    const app=withPages(200);jump(app,'180');app.type('A\nB');jump(app,'180');assert.equal(app.el('pageNavStatus').textContent,'2 / 2');assert.equal(app.el('pageNumber').max,'2');assert.equal(app.el('pageNumber').getAttribute('aria-invalid'),'true');
    jump(app,'1');assert.equal(app.el('pageNavStatus').textContent,'1 / 2');app.setting('pageSplitGroup','single');app.fit();assert.equal(app.el('pageNavBar').hidden,true);assert.equal(app.el('pageNumber').max,'1');
    app.setting('pageSplitGroup','line');app.type([...pages,'Page 201'].join('\n'));app.fit();jump(app,'201');assert.equal(app.el('pageNavStatus').textContent,'201 / 201');assert.equal(app.el('pagesContainer').children[0].children[0].children[0].textContent,'Page 201');assert.equal(app.el('printButton').disabled,true);
    app.type('');app.fit();assert.equal(app.el('pageNavBar').hidden,true);assert.equal(app.el('pageNumber').disabled,true);
  });
  for(const button of ['printButton','mobilePrintButton']){
    for(const replacement of ['',Array(201).fill('A').join('\n')])test(`${label}: ${button} rejects invalid text during pending fit`,()=>{
      const app=withPages();app.type(replacement);assert.equal(app.el('printButton').disabled,true);assert.equal(app.el('mobilePrintButton').disabled,true);
      app.el(button).dispatch('click');app.flushFrames();assert.equal(app.prints.length,0);
    });
    for(const when of [0,1])test(`${label}: ${button} cancels queued printing after edits at frame ${when}`,()=>{
      const app=withPages();app.el(button).click();if(when)app.frame();app.type('new valid text');app.fit();app.flushFrames();assert.equal(app.prints.length,0);
      app.el(button).click();app.flushFrames();assert.deepEqual(app.prints,[['new valid text']]);
    });
    for(const count of [1,3,200])test(`${label}: ${button} prints a valid ${count}-page job once`,()=>{
      const app=withPages(count);app.el(button).click();app.flushFrames();assert.deepEqual(app.prints,[pages.slice(0,count)]);
    });
  }
  for(const button of ['printButton','mobilePrintButton'])for(const replacement of ['',Array(201).fill('A').join('\n')])for(const settled of [false,true])test(`${label}: ${button} cancels an empty/over-limit queued job, settled=${settled}`,()=>{
    const app=withPages();app.el(button).click();app.frame();app.type(replacement);if(settled)app.fit();app.flushFrames();assert.equal(app.prints.length,0);
  });
  test(`${label}: language changes and preview arrows preserve a queued all-page print`,()=>{
    const app=withPages();app.el('printButton').click();app.el('languageButton').click();app.el('nextPageButton').click();app.flushFrames();assert.deepEqual(app.prints,[pages.slice(0,3)]);
  });
  test(`${label}: a direct Print event recomputes newly valid input before accepting it`,()=>{
    const app=withPages();app.type('');app.fit();app.type('Current text');app.el('mobilePrintButton').dispatch('click');app.flushFrames();assert.deepEqual(app.prints,[['Current text']]);
  });
  test(`${label}: each output setting invalidates a queued print`,()=>{
    const edits={customMargin:['change','20'],fontFamily:['change','serif'],boldToggle:['change',null],textAlign:['change','left'],verticalAlign:['change','start'],textColor:['input','#334455'],backgroundColor:['input','#ddeeff'],lineHeight:['input','1.5'],letterSpacing:['input','0.1'],outline:['change','1']};
    for(const [id,[event,value]] of Object.entries(edits)){const app=withPages();app.el('printButton').click();app.el(id).value=value;app.el(id).dispatch(event);assert.equal(app.el('printButton').disabled,true);app.fit();app.flushFrames();assert.equal(app.prints.length,0,id);}
  });
  test(`${label}: immediate Clear cancels queued print and cannot start an empty print`,()=>{
    const app=withPages();app.el('printButton').click();app.el('clearButton').click();app.el('printButton').dispatch('click');app.flushFrames();assert.equal(app.prints.length,0);
  });
  test(`${label}: output settings and both resets cancel queued printing even after refit`,()=>{
    const changes=[app=>app.setting('pageSplitGroup','single'),app=>app.setting('orientationGroup','landscape'),app=>app.setting('marginGroup','5'),app=>app.el('resetSettingsButton').click(),app=>app.el('resetAdvancedButton').click()];
    for(const change of changes){const app=withPages();app.el('printButton').click();app.frame();change(app);app.fit();app.flushFrames();assert.equal(app.prints.length,0);}
  });
  test(`${label}: final print handoff rechecks fit validity and newer print requests replace older ones`,()=>{
    const app=withPages();app.el('printButton').click();app.frame();app.el('measureBox').scrollHeight=1e9;app.flushFrames();assert.equal(app.prints.length,0);
    app.el('measureBox').scrollHeight=100;app.fit();app.el('printButton').dispatch('click');app.el('mobilePrintButton').dispatch('click');app.flushFrames();assert.equal(app.prints.length,1);
  });
  test(`${label}: a focused custom margin reaches native printing without swallowing the first button click`,()=>{
    for(const button of ['printButton','mobilePrintButton']){
      const app=withPages();
      app.setting('marginGroup','custom');app.fit();
      const input=app.el('customMargin');
      input.focus();input.value='35';input.dispatch('input');
      app.window.dispatch('beforeprint');
      const sheets=app.el('pagesContainer').children;
      assert.ok(sheets.every(p=>p.children[0].style.left==='35mm'&&p.children[0].style.top==='35mm'));
      assert.equal(app.saved().customMargin,35);
      assert.equal(app.prints.length,0,'typing never starts a print job');
      input.dispatch('change'); // A browser sends this as focus leaves for Print.
      assert.equal(app.el(button).disabled,false,'the unchanged value must not disable Print on blur');
      app.el(button).click();app.flushFrames();assert.deepEqual(app.prints,[pages.slice(0,3)]);
    }
  });
  test(`${label}: custom margin preserves partial edits and invalidates stale print requests`,()=>{
    const app=withPages(),input=app.el('customMargin');
    app.setting('marginGroup','custom');app.fit();
    for(const value of ['','45']){
      input.value=value;input.dispatch('input');
      assert.equal(input.value,value,'do not rewrite an intermediate value');
    }
    input.dispatch('change');app.fit();
    assert.equal(Number(input.value),40,'clamp on commit');
    app.el('printButton').click();app.frame();
    input.value='20';input.dispatch('input');app.fit();app.flushFrames();
    assert.equal(app.prints.length,0);
    assert.equal(app.el('pagesContainer').children[0].children[0].style.left,'20mm');
  });
  test(`${label}: beforeprint refresh and native print shortcut remain available`,()=>{
    const app=withPages();app.type('Latest\nSecond');assert.equal(app.press('p',app.document.body,{ctrlKey:true}).defaultPrevented,false);assert.equal(app.press('p',app.document.body,{metaKey:true}).defaultPrevented,false);
    app.window.dispatch('beforeprint');assert.deepEqual(app.el('pagesContainer').children.map(p=>p.children[0].children[0].textContent),['Latest','Second']);
  });
}
// Source contracts complement real-browser checks. They do not simulate CSS,
// native Escape/focus behavior, wheel scrolling, or dialog geometry.
for(const target of targets){
  const html=loadHtml(path.resolve(root,target));
  const styles=[...html.matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
  const screenStyles=styles.split('@media print')[0];
  test(`${target}: root and body scroll lock is scoped to native modal state`,()=>{
    const rule=screenStyles.match(/html:has\(dialog:modal\)\s*,\s*body:has\(dialog:modal\)\s*\{([^}]+)\}/);
    assert.ok(rule,'both html and body must lock only while a native dialog is modal');
    assert.match(rule[1],/(?:^|;)\s*overflow\s*:\s*hidden\s*(?:;|$)/);
    const normalPageRule=screenStyles.match(/(?:^|\n)\s*html\s*,\s*body\s*\{([^}]+)\}/);
    assert.ok(normalPageRule,'normal page styles remain separate');
    assert.doesNotMatch(normalPageRule[1],/overflow\s*:\s*(hidden|clip)/,'the closed page must not have a permanent scroll lock');
  });
  test(`${target}: Help keeps its existing inner scroll shell and print overflow override`,()=>{
    assert.match(screenStyles,/dialog\{max-height:calc\(100dvh - 20px\);margin:auto 10px 10px;/);
    assert.match(screenStyles,/\.dialog-body\{overflow:auto;max-height:calc\(100dvh - 105px\)\}/);
    assert.match(html,/<div class="dialog-head">[\s\S]*?id="closeHelpButton"/);
    assert.doesNotMatch(html,/id="helpOkButton"/,'redundant bottom Help button removed');
    assert.match(styles,/@media print\s*\{\s*html,body\{[^}]*overflow:visible!important/);
  });
  test(`${target}: local-processing badge preserves its decorative shield`,()=>{
    const badge=html.match(/<div class="local-badge">([\s\S]*?)<\/div>/);
    assert.ok(badge);
    assert.match(badge[1],/<svg[^>]*aria-hidden="true"/);
    assert.match(badge[1],/<path d="M12 3 5 6v5c0 4\.6 2\.8 8 7 10 4\.2-2 7-5\.4 7-10V6z"/);
  });
}
test('the header omits version information; Help and the footer use the canonical app version',()=>{
  const config=require('../app.config.json');
  for(const target of targets){
    const app=boot(path.resolve(root,target),'ja');
    const header=app.html.match(/<header\b[^>]*>([\s\S]*?)<\/header>/)[1];
    assert.doesNotMatch(header,/versionBadge|version-badge|\bv?\d+\.\d+\.\d+\b/,target);
    assert.equal(app.el('buildVersion').textContent,config.version,target);
    assert.equal(app.el('footerVersion').textContent,`v${config.version}`,target);
    const generated=app.window.__MAX_TEXT_PRINT_BUILD__.generatedAtUtc;
    if(!target.endsWith('.template.html')){
      assert.ok(generated,target);
      assert.equal(app.el('builtAt').textContent,generated.slice(0,16).replace('T',' ')+' UTC',target);
    }
  }
});
test('English unit labels follow the current counts after typing, splitting, and switching languages',()=>{
  for(const target of targets){
    const app=boot(path.resolve(root,target),'ja');
    app.type('A');app.fit();app.el('languageButton').click();app.fit();
    assert.equal(app.el('charUnit').textContent,'char');
    assert.equal(app.el('lineUnit').textContent,'line');
    assert.match(app.el('printJobSummary').textContent,/^1 page\b/);
    app.type('A\nB');app.setting('pageSplitGroup','line');app.fit();
    assert.equal(app.el('charUnit').textContent,'chars');
    assert.equal(app.el('lineUnit').textContent,'lines');
    assert.match(app.el('printJobSummary').textContent,/^2 pages\b/);
  }
});
if(targets.length>1)test('source and every release share the same runtime and help content',()=>{
  const stable=file=>normalizeAboutBuild(file==='src/index.template.html'?expandAboutSource():loadHtml(path.resolve(root,file))).replace(/\r\n/g,'\n').replace(/const APP_CONFIG = .*?;/,'const APP_CONFIG = {};').replace(/const BUILD_MANIFEST = .*?;/,'const BUILD_MANIFEST = {};').replace(/const EMBEDDED_ASSET_BUNDLE = .*?;/,'const EMBEDDED_ASSET_BUNDLE = {};');
  const parts=file=>{const h=stable(file);return [h.slice(h.indexOf('<!-- APP:HELP:BEGIN -->'),h.indexOf('<!-- APP:HELP:END -->')),h.slice(h.indexOf('<script>'),h.lastIndexOf('</script>'))];};
  for(const file of targets.slice(1))assert.deepEqual(parts(file),parts(targets[0]),file);
});
