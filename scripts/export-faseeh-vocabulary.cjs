/* Export the current combined MoSA vocabulary, excluding DLI and MoSA Modules. */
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
const data=new Function('window','document','localStorage','navigator','with(window){'+scripts+'\n;return {vocab:ALL_V,collections:COLLECTIONS,verbs:window.MOSA_VERB_PRACTICE,broken:brokenPluralEntries()};}')(win,doc,storage,{});
const excluded=new Set(['dli-basic','mosa-modules']);
const scope=new Set(data.collections.filter(c=>!excluded.has(c.id)).map(c=>c.id));
const key=s=>String(s||'').normalize('NFC').replace(/\u0640/g,'').replace(/\s+/g,' ').trim();
const targets=new Map(),cardKeys={};
function add(ar,en='',id){
 if(typeof ar!=='string'||!/[ء-ي]/u.test(ar))return;
 const k=key(ar);
 if(!k)return;
 // Read written alternatives separately, without speaking formatting symbols.
 const spoken=k.replace(/\s*·\s*[0-9٠-٩]+\s*$/u,'')
  .replace(/\s*[/؛;+\u2013\u2014…]+\s*/gu,'، ').replace(/\s+/gu,' ').trim()
  .replace(/[،\s]+$/u,'');
 if(!spoken||!/[ء-ي]/u.test(spoken))return;
 if(!targets.has(k))targets.set(k,{id:'fv-'+crypto.createHash('sha256').update(k).digest('hex').slice(0,24),ar:k,spoken,en});
 if(id){const keys=cardKeys[id]??=[];if(!keys.includes(k))keys.push(k);}
}
function word(w){
 if(!w)return;
 for(const field of ['ar','f','mp','fp','masculine','sourcePastAr','sourcePresentAr'])add(w[field],w.en||'',w.id&&(field==='ar'?w.id:w.id+'-'+field));
}
function chapter(ch){for(const w of ch.vocab||[])word(w);for(const sub of Object.values(ch.subchapters||{}))chapter(sub);}
const cards=data.vocab.filter(w=>scope.has(w.collectionId));
for(const w of cards)word(w);
for(const collection of data.collections.filter(c=>scope.has(c.id))){
 for(const w of collection.vocab||[])word(w);
 for(const ch of Object.values(collection.chapters||{}))chapter(ch);
}
for(const v of data.verbs.filter(v=>v.memberships?.some(m=>scope.has(m.collectionId))))for(const f of ['present','past','noun'])add(v[f]?.ar,v.meaning||'',v.id+'-'+f);
for(const b of data.broken.filter(b=>b.sources?.some(s=>scope.has(s.id))))for(const f of ['singular','plural'])add(b[f]?.ar,b.meaning||'',b[f]?.id);
const entries=[...targets.values()].sort((a,b)=>a.id.localeCompare(b.id));
if(cards.length<2000||cards.length>6000||entries.length<3000||entries.length>6500||new Set(entries.map(x=>x.id)).size!==entries.length)throw Error('Unexpected scope count; generation blocked');
if(cards.some(w=>!cardKeys[w.id]?.includes(key(w.ar))))throw Error('Unmapped selected vocabulary card');
const report={version:1,excluded:[...excluded],collections:data.collections.filter(c=>scope.has(c.id)).map(c=>({id:c.id,name:c.name,cards:cards.filter(w=>w.collectionId===c.id).length})),cardCount:cards.length,entries,cardKeys};
fs.writeFileSync(path.join(root,'faseeh-vocab-targets.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({cards:cards.length,uniqueReadings:entries.length,rawCharacters:entries.reduce((a,t)=>a+[...t.spoken].length,0),charactersWithoutMarks:entries.reduce((a,t)=>a+[...t.spoken.replace(/\p{M}/gu,'')].length,0)}));
