'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname,'..');
const {sourceFiles} = JSON.parse(fs.readFileSync(path.join(root,'UNITY-DATA.json'),'utf8'));
assert.equal(Object.keys(sourceFiles).length,3);
for (const {file,sha256Utf8WithLf} of Object.values(sourceFiles)) {
  const html = fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n');
  assert.equal(createHash('sha256').update(html,'utf8').digest('hex'),sha256Utf8WithLf,file);
}
console.log('SHA-256 OK — три HTML соответствуют UNITY-DATA.json');
for (const file of ['export-data','regression-contract','regression-ux','regression-boundaries','regression-economy-actions','regression-economy-chains','regression-slot-integrity',
  'walkthrough','garden-mirror-test','supplier-batch','queue-cube-final','voyage-compat','offline','regression-ui','regression-spoilers','regression-balance','regression-saves','regression-integration','regression-clock-menu','regression-stale-actions','regression-navigation','regression-notices','regression-tea','regression-wave2-independent','regression-ui-fuzz','regression-last-slot','regression-modal','regression-modal-clock','regression-book','regression-key-repeat','regression-notice-visibility']) {
  console.log('=== '+file+' ===');
  const result = spawnSync(process.execPath,[path.join(__dirname,file+'.cjs')],{cwd:root,env:{...process.env,FINAL:'1',CHECK_EXPORT:'1'},stdio:'inherit'});
  if (result.error) throw result.error;
  assert.equal(result.status,0,file+' failed');
}
