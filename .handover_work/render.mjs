import fs from 'node:fs/promises';
const root='D:/personal/Ritesh/Handover Documents';
const src=await fs.readFile(root+'/Clean_Laundry_Master_Backend_Handover.md','utf8');
const ascii=s=>s.replace(/[–—]/g,'-').replace(/×/g,'x').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^\x20-\x7e\n]/g,'');
const esc=s=>s.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
const pages=[]; let ops=[], y=0, code=false;
function put(s,x,yy,font='F1',size=10,color='0.14 0.20 0.26') {ops.push(`BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${yy} Tm (${esc(s)}) Tj ET`)}
function page(){if(ops.length)pages.push(ops);ops=[];y=782;put('CLEAN LAUNDRY  /  BACKEND HANDOVER',48,815,'F2',9,'0.04 0.36 0.39');ops.push('0.72 0.80 0.82 RG 48 802 m 547 802 l S')}
function room(h){if(y-h<55)page()}
// Conservative width estimates keep text inside the page margins.
const widths={ ' ':278, '!':278, '"':355, '#':556, '$':556, '%':889, '&':667, "'":191, '(':333, ')':333, '*':389, '+':584, ',':278, '-':333, '.':278, '/':278, ':':278, ';':278, '<':584, '=':584, '>':584, '?':556, '@':1015, '[':278, '\\':278, ']':278, '^':469, '_':556, '{':334, '|':260, '}':334, '~':584 };
'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((c,i)=>widths[c]=[667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611][i]);
'abcdefghijklmnopqrstuvwxyz'.split('').forEach((c,i)=>widths[c]=[556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500][i]);
function measure(s){return [...s].reduce((a,c)=>a+(widths[c]??556),0)}
function wrap(s,max){let limit=max===32?17000:max===55?28000:46000;let out=[],line='';for(let word of s.split(/\s+/)){if(!word)continue;if(measure((line+' '+word).trim())>limit&&line){out.push(line);line=''}while(measure(word)>limit){let n=1;while(measure(word.slice(0,n+1))<=limit)n++;out.push(word.slice(0,n));word=word.slice(n)}line=(line+' '+word).trim()}if(line)out.push(line);return out}
page();
for(let raw of ascii(src).split('\n')){
 let s=raw.trim();if(s.startsWith('```')){code=!code;y-=5;continue}if(!s){y-=5;continue}
 if(/^\|\s*[-: ]+\|/.test(s))continue;
 if(s.startsWith('|')){let cells=s.split('|').map(x=>x.trim()).filter(Boolean);s='- '+cells.join(' - ')}
 let head=/^(#{1,3})\s+(.*)/.exec(s);
 if(head){let level=head[1].length;let size=level===1?26:level===2?16:12;room(50);y-=level===1?5:8;for(let l of wrap(head[2],level===1?32:55)){put(l,48,y,'F2',size,'0.04 0.30 0.34');y-=size+4}y-=5;continue}
 s=s.replace(/\*\*/g,'').replace(/`/g,'').replace(/^>\s*/,'');
 let bullet=s.startsWith('- ')||/^\d+\. /.test(s);let lines=wrap(s,code?78:92);let first=true;
 for(let l of lines){room(15);put(l,bullet&&!first?61:48,y,code?'F3':'F1',code?9:10);y-=14;first=false}y-=2;
}
if(ops.length)pages.push(ops);
for(let i=0;i<pages.length;i++){ops=pages[i];ops.push('0.72 0.80 0.82 RG 48 42 m 547 42 l S');put('Implementation baseline for review',48,27,'F1',8,'0.32 0.39 0.44');put(`${i+1} / ${pages.length}`,515,27,'F1',8,'0.32 0.39 0.44')}
let objects=[null,'<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>','<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>'];
let kids=[];for(let p of pages){let id=objects.length;kids.push(`${id} 0 R`);let stream=p.join('\n');objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${id+1} 0 R >>`);objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`)}objects[2]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
let pdf='%PDF-1.4\n',offset=[0];for(let i=1;i<objects.length;i++){offset.push(Buffer.byteLength(pdf));pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`}let x=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;for(let o of offset.slice(1))pdf+=`${String(o).padStart(10,'0')} 00000 n \n`;pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;await fs.writeFile(root+'/Clean_Laundry_Master_Backend_Handover.pdf',pdf);export const pageCount=pages.length;
