// Bounded independent decode of already structure-checked, metadata-stripped image
// bytes. A configured local decoder is required by the PostgreSQL host.
import {spawn} from 'node:child_process';
import {isAbsolute} from 'node:path';
import {access,constants} from 'node:fs/promises';
import {fail} from './constants.mjs';
const formats={'image/png':'png_pipe','image/jpeg':'jpeg_pipe','image/webp':'webp_pipe'};
export async function createImageDecodeVerifier(path){
 if(typeof path!=='string'||!isAbsolute(path))throw Error('Explicit local image decoder required');
 await access(path,constants.X_OK);
 return async ({bytes,mimeType,width,height,pixelCount})=>{
  if(!formats[mimeType]||width<1||height<1||pixelCount>33554432)throw fail(415,'INVALID_IMAGE_BINARY','Invalid image');
  const args=['-hide_banner','-nostdin','-v','error','-xerror','-max_alloc','268435456','-protocol_whitelist','pipe','-threads','1','-err_detect','explode','-max_pixels','33554432','-f',formats[mimeType],'-i','pipe:0','-map','0:v:0','-frames:v','1','-f','null','-'];
  await new Promise((resolve,reject)=>{
   let settled=false,timer;
   const child=spawn(path,args,{stdio:['pipe','ignore','ignore'],shell:false});
   const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);ok?resolve():reject(fail(415,'INVALID_IMAGE_BINARY','Image decode failed or exceeded safe limits'))};
   child.once('error',()=>finish(false));child.once('close',code=>finish(code===0));
   child.stdin.on('error',()=>{});
   timer=setTimeout(()=>{child.kill('SIGKILL');finish(false)},5000);
   child.stdin.end(bytes)
  })
 }
}
