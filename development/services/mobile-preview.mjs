// Opt-in Android candidate, served by the established authenticated DICE host.
import {readFileSync} from 'node:fs';
const names=['shell.css','messenger.css','tasks.css','calendar-mail.css','meetings-projects.css','shell.js','messenger.js','date-parser.js','tasks.js','task-gestures.js','calendar-mail.js','meetings-projects.js','guides.js'];
const known=new Set(names);
export function mobilePreviewAsset(path){
 const name=path.slice('/ui/mobile/'.length);
 if(!path.startsWith('/ui/mobile/')||!known.has(name))return null;
 return {mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8',content:readFileSync(new URL('../apps/web/mobile/'+name,import.meta.url))};
}
export function mobilePreviewDocument(html){
 if(!html.includes('<html lang="en">')||!html.includes('</head>'))throw Error('Unsupported mobile host document');
 const tags=names.map(n=>n.endsWith('.css')?'<link rel="stylesheet" href="/ui/mobile/'+n+'">':'<script defer src="/ui/mobile/'+n+'"></script>').join('\n');
 return html.replace('<html lang="en">','<html lang="en" data-dice-mobile="true">').replace('width=device-width,initial-scale=1','width=device-width,initial-scale=1,viewport-fit=cover').replace('</head>',tags+'\n</head>');
}
