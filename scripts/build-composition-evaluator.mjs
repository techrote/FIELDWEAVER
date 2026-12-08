import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const read=p=>readFile(new URL(p,root),'utf8');
const [html,css,engine,originals,png,workshop]=await Promise.all(['workshop.html','src/experimental/composition/workshop.css','src/experimental/composition/engine.js','src/experimental/composition/originals.js','scripts/experimental-png.mjs','src/experimental/composition/workshop.js'].map(read));
const strip=s=>s.replace(/^export .*;$/gm,'').replace(/^import .*;$/gm,'');
const studio=strip(workshop).trim().replace(/\nstudio\(E, originals, pngRGB\);$/,'');
const bundle=strip(engine)+'\nconst E=engine;\n'+strip(originals)+'\nconst originals=()=>authoredOriginals(E);\n'+strip(png)+'\n'+studio+'\nstudio(E, originals, pngRGB);\n';
function assemble(h,c,b,hash){if(b.includes("</script")||c.includes("</style"))throw Error("Unsafe bundle delimiters");return h.replace("script-src 'self'; style-src 'self';","script-src 'sha256-"+hash(b)+"'; style-src 'sha256-"+hash(c)+"';").replace('img-src \'self\' data: blob:','img-src data: blob:').replace('<link rel="stylesheet" href="./src/experimental/composition/workshop.css">',"<style>"+c+"</style>").replace('<script type="module" src="./src/experimental/composition/workshop.js"></script>',"<script type=\"module\">"+b+"</script>").replace('<a href="./index.html" id="legacy-link">Original instrument</a>',"<span>Standalone offline evaluator</span>");}
const output=assemble(html,css,bundle,s=>createHash('sha256').update(s).digest('base64'));
const path=process.argv[2]??'composition-evaluator.html';
await writeFile(path,output);console.log('Wrote '+path+' ('+Buffer.byteLength(output)+' bytes)');
