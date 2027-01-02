'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {test}=require('node:test');
const {boot}=require('./interaction-harness.cjs');
const targets=process.argv.slice(2);
if(!targets.length)targets.push('src/index.template.html','dist/index.html','max-text-print.html','dist/index.self-extract.html');
const storageKey='max-text-print:v1';
class DraftStorage extends Map {
  set(key,value){
    if(this.full) throw new Error('Storage full');
    return super.set(key,value);
  }
}
for(const target of targets)for(const language of ['ja','en']){
  const file=path.resolve(__dirname,'..',target),label=`${target} / ${language}`;
  const setup=()=>{
    const stored=new DraftStorage(),a=boot(file,language,stored);
    a.type('Original sign');
    return {a,b:boot(file,language,stored),stored};
  };
  test(`${label}: a stale settings change cannot resurrect cleared text or overwrite another setting`,()=>{
    const {a,b}=setup();
    a.el('clearButton').click();a.setting('orientationGroup','landscape');
    // Deliberately do not deliver a storage event before saving.
    b.el('languageButton').click();
    assert.equal(b.saved().text,'');
    assert.equal(b.saved().orientation,'landscape');
    assert.equal(b.saved().language,language==='en'?'ja':'en');
    assert.equal(b.el('editor').value,'Original sign');
    assert.equal(b.el('draftConflictWarning').hidden,false);
    assert.equal(b.window.dispatch('beforeunload').defaultPrevented,true);
    b.el('loadSavedText').click();b.fit();
    assert.equal(b.el('editor').value,'');
    assert.equal(b.el('draftConflictWarning').hidden,true);
    assert.equal(b.window.dispatch('beforeunload').defaultPrevented,false);
    assert.equal(b.saved().text,'');
  });
  test(`${label}: editing after remote change stays local until explicit resolution`,()=>{
    const {a,b}=setup();
    a.type('Changed in first tab');
    b.window.dispatch('storage',{key:storageKey});
    assert.equal(b.el('draftConflictWarning').hidden,false);
    b.type('New local sign');
    assert.equal(b.saved().text,'Changed in first tab');
    assert.equal(b.el('editor').value,'New local sign');
    b.el('keepLocalText').click();
    assert.equal(b.saved().text,'New local sign');
    assert.equal(b.el('draftConflictWarning').hidden,true);
    assert.equal(boot(file,language,b.stored).el('editor').value,'New local sign');
  });
  test(`${label}: failed conflict resolution preserves pending text and warning`,()=>{
    const {a,b,stored}=setup();
    a.el('clearButton').click();
    stored.full=true;
    b.type('Pending text');
    b.el('keepLocalText').click();
    assert.equal(b.el('draftWarning').hidden,false);
    assert.equal(b.el('draftConflictWarning').hidden,false);
    assert.equal(b.saved().text,'');
    stored.full=false;
    b.el('retryDraft').click();
    assert.equal(b.el('draftWarning').hidden,true);
    assert.equal(b.el('draftConflictWarning').hidden,false);
    assert.equal(b.saved().text,'');
    b.el('keepLocalText').click();
    assert.equal(b.saved().text,'Pending text');
    assert.equal(b.el('draftConflictWarning').hidden,true);
    assert.equal(b.window.dispatch('beforeunload').defaultPrevented,false);
  });
  test(`${label}: a storage clear cannot be undone by saving stale language or layout`,()=>{
    const {a,b,stored}=setup();
    stored.clear();b.window.dispatch('storage',{key:null});b.setting('marginGroup','5');
    assert.equal(b.saved().text,'');
    assert.equal(b.saved().marginPreset,'5');
    assert.equal(b.el('draftConflictWarning').hidden,false);
    b.el('loadSavedText').click();
    assert.equal(b.el('editor').value,'');
  });
  test(`${label}: excess input remains editable and persisted, with warning until shortened`,()=>{
    const app=boot(file,language);
    const tooLong='A'.repeat(11999)+'😀'+'END';
    assert.doesNotMatch(app.html,/<textarea[^>]*id="editor"[^>]*maxlength=/);
    app.type(tooLong);
    assert.equal(app.el('editor').value,tooLong);
    assert.equal(app.saved().text,tooLong);
    assert.equal(app.el('textLengthWarning').hidden,false);
    assert.equal(boot(file,language,app.stored).el('textLengthWarning').hidden,false);
    // Fitting/printing an oversized input is prohibited by the combined print lane.
    app.type('A'.repeat(11999)+'B');app.fit();
    assert.equal(app.el('textLengthWarning').hidden,true);
    assert.equal(app.el('editorMeta').hidden,false);
    app.type('Sign');app.fit();
    assert.equal(app.el('printButton').disabled,false);
  });
}
