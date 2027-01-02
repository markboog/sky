// Regenerates docs/version.json (OTA manifest). Run after any docs/ change:
//   node scripts/version.mjs [webBuild]
// webBuild defaults to previous + 1. Native fields mirror AndroidManifest.
import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const manifest=fs.readFileSync(path.join(root,'android/AndroidManifest.xml'),'utf8');
const prev=JSON.parse(fs.readFileSync(path.join(root,'docs/version.json'),'utf8').replace(/^\uFEFF/,'')||'{}');
const files=fs.readdirSync(path.join(root,'docs')).filter(f=>f!=='version.json').sort().map(name=>{
  const data=fs.readFileSync(path.join(root,'docs',name));
  return {name,size:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};
});
const out={webBuild:Number(process.argv[2]||(prev.webBuild||0)+1),
  nativeVersionCode:Number(manifest.match(/versionCode="(\d+)"/)[1]),
  nativeVersionName:manifest.match(/versionName="([^"]+)"/)[1],
  apkUrl:'https://github.com/markboog/sky/releases/latest',files};
fs.writeFileSync(path.join(root,'docs/version.json'),JSON.stringify(out,null,1)+'\n');
console.log('webBuild',out.webBuild,'files',files.length);
