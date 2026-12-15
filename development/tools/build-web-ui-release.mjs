// Create an immutable release artifact in a caller-selected build directory.
// Publish all approved artifacts to every node before switching active HTML.
// No deployment, automatic pruning, or overwrite of an existing artifact.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiRelease,readWebUiRelease} from '../services/web-ui-cache.mjs';
const dir=process.argv[2];
if(!dir||!fs.statSync(dir).isDirectory())throw Error('Usage: build-web-ui-release EXISTING_OUTPUT_DIRECTORY');
const release=createWebUiRelease(loadDesktopUiRoutes());
const dest=path.join(dir,release.build+'.json');
if(fs.existsSync(dest)){
 if(readWebUiRelease(dest).build!==release.build)throw Error('Existing release artifact mismatch');
 console.log(JSON.stringify({build:release.build,assets:release.assets.length,file:dest,reused:true}));
}else{
 const temp=path.join(dir,'.web-ui-'+randomUUID()+'.pending');
 const fd=fs.openSync(temp,'wx',0o600);
 try{
  try{fs.writeFileSync(fd,JSON.stringify(release)+'\n');fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  readWebUiRelease(temp);
  try{fs.linkSync(temp,dest)}catch(e){if(e.code!=='EEXIST'||readWebUiRelease(dest).build!==release.build)throw e} // atomic create/reuse, never overwrite
 }finally{fs.unlinkSync(temp)}
 console.log(JSON.stringify({build:release.build,assets:release.assets.length,file:dest,reused:false}));
}
