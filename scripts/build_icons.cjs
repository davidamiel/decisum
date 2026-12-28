// Optional maintenance command with sharp. Outputs are checked in for Pages.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const dir=path.resolve(__dirname,'../dist/brand');
const read=n=>fs.readFileSync(path.join(dir,n),'utf8');
const write=(n,v)=>fs.writeFileSync(path.join(dir,n),v);
const fan=read('fan.svg').replace(/<svg[^>]*>/,'').replace('</svg>','').trim().replaceAll(' fill="#8F693F"','');
const small=Array.from({length:6},(_,i)=>'<path transform="rotate('+60*i+')" d="M-7 -12L-19 -40Q0 -51 19 -40L7 -12Z"/>').join('')+'<circle r="9"/>';
function badge(mask=false,tiny=false){
 const regularScale=tiny?1:.94;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="512" height="512"><title>Decisum</title><rect x="-50" y="-50" width="100" height="100" rx="${mask?0:16}" fill="#213449"/><g fill="#EBC28C" transform="scale(${mask?.76:regularScale})">${tiny?small:fan}</g></svg>`;
}
(async()=>{
 write('favicon.svg',badge(false,true));write('app-icon.svg',badge());write('app-icon-maskable.svg',badge(true));
 for(const name of ['bench','folio','night-reader','ninefold'])write(name+'.svg',read('fan.svg'));
 write('concepts.html','<!doctype html><html lang="en"><meta charset="utf-8"><title>Decisum</title><meta name="viewport" content="width=device-width,initial-scale=1"><body><a href="../">Decisum home</a></body></html>');
 const chunks=[];
 for(const [size,name,mask] of [[16,'favicon-16'],[32,'favicon-32'],[48,'favicon-48'],[180,'apple-touch-icon',true],[192,'icon-192'],[512,'icon-512'],[512,'icon-maskable-512',true]]){
  const bytes=await sharp(Buffer.from(badge(mask,size<=32))).resize(size,size).png().toBuffer();
  write(name+'.png',bytes);if(size<=48)chunks.push({size,bytes});
 }
 const hdr=Buffer.alloc(6+16*chunks.length);hdr.writeUInt16LE(1,2);hdr.writeUInt16LE(chunks.length,4);
 let ptr=hdr.length;
 chunks.forEach(({size,bytes},i)=>{let start=6+i*16;hdr[start]=hdr[start+1]=size;hdr.writeUInt16LE(1,start+4);hdr.writeUInt16LE(32,start+6);hdr.writeUInt32LE(bytes.length,start+8);hdr.writeUInt32LE(ptr,start+12);ptr+=bytes.length});
 write('favicon.ico',Buffer.concat([hdr,...chunks.map(c=>c.bytes)]));
 const word=read('decisum.svg').replace(/<svg[^>]*>/,'').replace('</svg>','');
 const share=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#faf9f6"/><g transform="translate(273,176) scale(3)">${word}</g><path stroke="#213449" stroke-width="2" d="M72 360h1056"/><g transform="translate(600 424)" fill="#8F693F">${fan}</g><path stroke="#809bb6" stroke-width="2" d="M72 488h1056"/></svg>`;
 write('share.png',await sharp(Buffer.from(share)).png().toBuffer());
})().catch(error=>{console.error(error);process.exitCode=1});
