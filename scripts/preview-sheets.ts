/** Dev helper: stack the generated sheets at 4x into one PNG. Usage: tsx scripts/preview-sheets.ts <genDir> <out.png> */
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";
const dir = process.argv[2]!;
const files = ["castelo","quadra","visconde","rodo","carol-e-ju","extra"].map(a=>`${dir}/tiles-${a}.png`).concat([`${dir}/fx.png`]);
const imgs = files.map(f=>PNG.sync.read(readFileSync(f)));
const scale=4, gap=8;
const W=Math.max(...imgs.map(i=>i.width))*scale, H=imgs.reduce((h,i)=>h+i.height*scale+gap,0);
const out=new PNG({width:W,height:H}); 
for(let i=0;i<out.data.length;i+=4){out.data[i]=60;out.data[i+1]=60;out.data[i+2]=70;out.data[i+3]=255;}
let oy=0;
for(const im of imgs){for(let y=0;y<im.height*scale;y++)for(let x=0;x<im.width*scale;x++){const s=((Math.floor(y/scale))*im.width+Math.floor(x/scale))*4;const a=im.data[s+3]!/255;const d=((oy+y)*W+x)*4;for(let k=0;k<3;k++)out.data[d+k]=Math.round(im.data[s+k]!*a+out.data[d+k]!*(1-a));}oy+=im.height*scale+gap;}
writeFileSync(process.argv[3]!,PNG.sync.write(out));
