/* Reproduce MoSA's Original vocabulary only and Broken plurals filters exactly. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
const tags=[...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
const scripts=tags.map(m=>{
 const src=m[1].match(/src=["']([^"']+)/)?.[1];
 if(src){const file=path.resolve(root,src.split('?')[0]);if(!file.startsWith(root+path.sep))throw Error('Invalid script path');return fs.readFileSync(file,'utf8');}
 return m[2].trim()==='render();'?'':m[2];
}).join('\n;\n');
const el=()=>({style:{},classList:{add(){},remove(){},contains(){return false}},addEventListener(){},querySelector:()=>el(),querySelectorAll:()=>[],appendChild(){},setAttribute(){},innerHTML:''});
const win={addEventListener(){}},doc={querySelector:()=>el(),querySelectorAll:()=>[],addEventListener(){},createElement:()=>el()},storage={getItem:()=>null,setItem(){},removeItem(){}};
const data=new Function('window','document','localStorage','navigator','with(window){'+scripts+'\n;state.filters.collections=new Set(COLLECTIONS.map(c=>c.id).filter(id=>!["dli-basic","mosa-modules"].includes(id)));state.filters.chapters=new Set();state.filters.strengths=new Set();state.filters.verbFamilies=new Set(["original"]);state.filters.brokenPlurals=new Set(["source"]);return {cards:filteredVocabulary(),collections:COLLECTIONS};}')(win,doc,storage,{});
const excluded=['dli-basic','mosa-modules'];
const filters={verbFamilies:['original'],brokenPlurals:['source']};
const key=s=>String(s||'').normalize('NFC').replace(/\u0640/g,'').replace(/\s+/g,' ').trim();
const targets=new Map(),cardKeys={};
function add(w){
 if(typeof w.ar!=='string'||!/[ء-ي]/u.test(w.ar)||!w.id)throw Error('Missing source vocabulary reading: '+w.id);
 const k=key(w.ar);
 const spoken=k.replace(/\s*·\s*[0-9٠-٩]+\s*$/u,'')
  .replace(/\s*[/؛;+\u2013\u2014…]+\s*/gu,'، ').replace(/\s+/gu,' ').trim()
  .replace(/[،\s]+$/u,'');
 if(!spoken||!/[ء-ي]/u.test(spoken))throw Error('Invalid spoken vocabulary: '+w.id);
 if(!targets.has(k))targets.set(k,{id:'fv-'+crypto.createHash('sha256').update(k).digest('hex').slice(0,24),ar:k,spoken,en:w.en||''});
 // One displayed Arabic reading per filtered card; do not expand gender,
 // plural, past tense, masdar, lesson-only or practice-only fields.
 if(cardKeys[w.id])throw Error('Duplicate filtered card ID: '+w.id);
 cardKeys[w.id]=[k];
}
const cards=data.cards;
for(const card of cards)add(card);
const entries=[...targets.values()].sort((a,b)=>a.id.localeCompare(b.id));
if(cards.length!==2688||entries.length!==2637||Object.keys(cardKeys).length!==cards.length||
   new Set(entries.map(x=>x.id)).size!==entries.length||cards.some(w=>excluded.includes(w.collectionId)))
 throw Error('Filtered scope changed: expected exactly 2,688 cards / 2,637 unique readings. No audio requests made.');
const report={version:2,excluded,filters,collections:data.collections.filter(c=>!excluded.includes(c.id)).map(c=>({id:c.id,name:c.name,cards:cards.filter(w=>w.collectionId===c.id).length})).filter(c=>c.cards>0),cardCount:cards.length,entries,cardKeys};
fs.writeFileSync(path.join(root,'faseeh-vocab-targets.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({cards:cards.length,uniqueReadings:entries.length,rawCharacters:entries.reduce((a,t)=>a+[...t.spoken].length,0),charactersWithoutMarks:entries.reduce((a,t)=>a+[...t.spoken.replace(/\p{M}/gu,'')].length,0),collections:report.collections}));
