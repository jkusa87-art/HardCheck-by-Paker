const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8').replace(/\r\n/g,'\n');
test('SDK scripts load before existing settings gear',()=>{
 for(const dir of ["web"]){const index=read(dir+'/index.html');const names=['paker-settings-sdk.js','settings-profile-ui.js','paker-theme.js'];for(const n of names)assert.ok(index.includes('src="'+n+'"'));assert.ok(index.indexOf(names[0])<index.indexOf(names[1])&&index.indexOf(names[1])<index.indexOf(names[2]));assert.match(index,/href="settings-profile\.css"/);assert.match(read(dir+'/paker-theme.js'),/profileCleanup = window.PakerProfileUI.mount/);}
});
test('all profile UI locale rows are complete',()=>{const m=read('web/settings-profile-ui.js').match(/const labels=([\s\S]+?);\n  function mount/);assert.ok(m);const labels=JSON.parse(m[1]);assert.equal(Object.keys(labels).length,14);for(const v of Object.values(labels)){assert.equal(v.length,10);assert.ok(v.every(x=>typeof x==='string'&&x.trim()));}});
test('offline cache includes local SDK files',()=>{const sw=read('web/sw.js');for(const n of ['paker-settings-sdk.js','settings-profile-ui.js','settings-profile.css'])assert.ok(sw.includes("'"+n+"'"));});

