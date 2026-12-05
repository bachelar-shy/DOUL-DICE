// Bounded PNG/JPEG header inspection. No SVG, HTML, PDF or active document rendering.
export function imageInfo(raw){
 const b=Buffer.from(raw);
 const dimensions=(mime,width,height)=>Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&width<=8192&&height<=8192&&width*height<=16000000?{mime,width,height}:null;
 if(b.length>=33&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.readUInt32BE(8)===13&&b.toString('ascii',12,16)==='IHDR')return dimensions('image/png',b.readUInt32BE(16),b.readUInt32BE(20));
 if(b.length>=12&&b[0]===255&&b[1]===216){
  let i=2;
  while(i+4<=b.length&&i<262144){
   if(b[i++]!==255)return null;while(b[i]===255)i++;
   const marker=b[i++];if(marker===217||marker===218)return null;if(marker===1||(marker>=208&&marker<=215))continue;
   if(i+2>b.length)return null;const length=b.readUInt16BE(i);if(length<2||i+length>b.length)return null;
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){if(length<8)return null;return dimensions('image/jpeg',b.readUInt16BE(i+5),b.readUInt16BE(i+3))}
   i+=length;
  }
 }
 return null
}
