/* Shared vocabulary catalog: source priority, gender counterparts and plural metadata. */
(function(){
  const priority=['alkitaab1','mango-msa','madina-book1','madina-book2','alif-baa','alkitaab2','mosa-modules','remaining-a1-a2','dli-basic'];
  const rank=id=>{const n=priority.indexOf(id);return n<0?priority.length:n;};
  const plain=s=>String(s||'').normalize('NFC').replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06edـ]/g,'').replace(/\s+/g,' ').trim();
  // Keep lexicalized articles: اليوم means today, whereas يوم means a day.
  const key=s=>plain(s)==='عيد الميلاد'?'عيد الميلاد':plain(s).replace(/ٱ/g,'ا').replace(/[؟?!.,،؛…]/g,'').split(' ').map(w=>['الله','اليوم','الليلة','الآن','الأحد','الاثنين','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].includes(w)?w:w.replace(/^ال(?=.)/,'')).join(' ');
  const variants=s=>String(s||'').split(/\s*[/؛;]\s*/).filter(v=>v&&v!=='—');
  const forms=w=>variants(w.ar);
  const isDli=w=>w.collectionId==='dli-basic';
  const isOxford=w=>w.collectionId==='remaining-a1-a2';
  // DLI sometimes teaches another sense of the same spelling.
  const differentDliSenses={
    'dli-c4-2':['madina-book2-323'], // lieutenant general / team
    'dli-c12-2':['madina-book2-275'], // class / row
    'dli-c19-1':['c2-5'], // stand-alone preposition / translation from or to
    'dli-c19-17':['mosa-m5-s4-v1'], // Amman / two paternal uncles
    'dli-c23-11':['mosa-m36-s2-v13'], // article / frying pans
    'dli-c23-14':['ak2-c4-23-masdar'], // situation / placing
    'dli-c30-16':['mango-c19-10'], // introduce / submit
    'dli-c33-11':['ak2-c10-79'], // transfer / copy
    'dli-c41-4':['mango-c19-10'], // serve / submit
    'dli-c41-8':['madina-book1-47'], // café / coffee
    'dli-c51-10':['ak2-c10-79-masdar'], // transportation / copying
    'dli-c52-20':['mango-c18-32'], // vote / sound
    'dli-c52-21':['mango-c18-32-plural'], // votes / sounds
    'dli-c54-7':['ak-c12-37'], // report / deciding
    'dli-c56-13':['c3-18'], // about what / paternal uncle
    'dli-c59-23':['madina-book2-129'], // duties / homework
    'dli-c64-4':['mango-c7-1-form-2'], // independence / boarding
    'dli-c65-11':['c4-11'], // colleague / classmate
    'dli-c90-12':['mosa-m33-s8-v9'], // school subject / ingredient
    'dli-c90-13':['mosa-m33-s8-v10'], // school subjects / ingredients
    'dli-c93-17':['ak2-c10-36-masdar'], // goal / aiming
    'dli-c93-37':['ak-c12-11'], // most knowledgeable / I know
    'dli-c99-71':['mosa-m33-s4-v3'], // address a topic / eat
  };
  const feminineHeadwords=new Set('أخت أذن أرض أفعى أم أتان إبط إصبع بئر بنت جهنم دار دنيا دلو دعوى ذراع ذكرى رحم ريح روح ساق سكين سماء سن شمس صحراء ضبع عصا عقرب عنكبوت عروس عين فتوى فخذ قدم قدر قوس كبد كتف كف كأس نار نفس يد يمين نعل حرب حلوى شكوى خمر'.split(' '));
  const feminineHomographs={أم:/mother|mom|mum/i,رجل:/leg|foot/i,عين:/eye|spring/i,سن:/tooth|teeth|age/i,قدر:/pot|cauldron/i,نفس:/self|soul|person/i,عروس:/bride/i,إصبع:/finger|toe/i};
  function feminineWithoutTaMarbuta(w){
    if(w.singularId||/plural|dual/i.test(w.pos||''))return false;
    const head=plain(w.ar).split(/\s+/)[0].replace(/^ال(?=.)/,'');
    if(!head||head.endsWith('ة'))return false;
    if(/pronoun|determiner|verb|preposition|conjunction|particle|adverb|suffix/i.test(w.pos||''))return false;
    if(/\((?:f|feminine(?: singular)?)\)\s*$/i.test(w.en||''))return true;
    if(/adjective/i.test(w.pos||''))return false;
    const sense=feminineHomographs[head];
    return sense?sense.test(w.en||''):feminineHeadwords.has(head);
  }
  const noun=w=>!/verb|pronoun|preposition|conjunction|suffix/i.test(w.pos||'')&&!/^I\s/i.test(w.en||'');
  function vocalization(s,ignoreCase){
    let a=String(s).normalize('NFC').replace(/ـ/g,'').split(/\s+/).map(token=>{
      if(!token.startsWith('ال'))return token;
      const bare=token.replace(/^ال[\u064b-\u065f]*/,'');
      return /^[تثدذرزسشصضطظلن]/.test(bare)?bare.replace(/^(.)([\u064b-\u0650\u0652]*)ّ/,'$1$2'):bare;
    }).join(' ').replace(/[\u064b-\u064d\u0652\u0670]/g,'');
    if(ignoreCase)a=a.replace(/[\u064e-\u0650]+(?=\s|$)/g,'');
    const out=[];
    for(const ch of a){if(/[\u064e-\u0651]/.test(ch)){if(out.length)out[out.length-1].marks+=ch;}else if(/[ء-ي]/.test(ch))out.push({ch,marks:''});}
    return out;
  }
  function compatible(a,b,wa,wb){
    if(key(a)!==key(b)||/^ـ/.test(a)!==/^ـ/.test(b))return false;
    const meaning=w=>String(w.en||'').toLowerCase().replace(/^(?:the|a|an) /,'').replace(/[.,!?]/g,'').trim();
    if(noun(wa)&&noun(wb)&&meaning(wa)===meaning(wb))return true;
    const x=vocalization(a,noun(wa)&&noun(wb)),y=vocalization(b,noun(wa)&&noun(wb));
    if(x.length!==y.length)return false;
    for(let i=0;i<x.length;i++){
      const av=x[i].marks.match(/[\u064e-\u0650]/)?.[0],bv=y[i].marks.match(/[\u064e-\u0650]/)?.[0];
      if(av&&bv&&av!==bv)return false;
      // Shadda distinguishes, for example, أدرس (study) and أدرّس (teach).
      if(x[i].marks.includes('ّ')!==y[i].marks.includes('ّ')&&/[\u064e-\u0651]/.test(a)&&/[\u064e-\u0651]/.test(b))return false;
    }
    // Preserve distinct senses with different grammatical roles.
    const role=w=>/adjective/i.test(w.pos||'')?'adjective':/^Noun\b/i.test(w.pos||'')?'noun':/^Adverb\b/i.test(w.pos||'')?'adverb':null;
    if(role(wa)&&role(wb)&&role(wa)!==role(wb)&&meaning(wa)!==meaning(wb))return false;
    return true;
  }
  const humanStems=new Set('والد خال عم جد زوج ابن حفيد خطيب طفل مراسل تلميذ أستاذ معلم صديق ممرض طالب رئيس ياباني طبيب مهندس مدير عامل كاتب مترجم موظف زميل'.split(' '));
  // Distinct English names remain separate vocabulary, even when Arabic forms
  // the female term by adding ة. Match the head gloss, not explanatory examples.
  function distinctFemaleName(w){
    const en=String(w.en||'').split(/\s[—–]\s/)[0].normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return /\b(?:mother|grandmother|daughter|granddaughter|wife|aunt|niece|sister|woman|girl|fiancee|bride|widow|mrs|madam|lady|actress|waitress|stewardess|hostess|queen|princess|duchess|empress|nun|goddess|lioness|tigress|mare|hen|ewe)\b/i.test(en);
  }
  function femaleBase(w,cards){
    const a=key(w.ar),parts=a.split(' ');if(distinctFemaleName(w)||!parts[0].endsWith('ة')||/adverb|preposition|conjunction|particle/i.test(w.pos||'')||/unit of time|especially|in particular/i.test(w.en||''))return null;
    const stem=[parts[0].slice(0,-1),...parts.slice(1)].join(' ');
    const labelled=/female|feminine|\(f\)/i.test(w.en||'');
    const declared=cards.find(m=>m.f&&m.f!=='—'&&key(m.f)===a&&key(m.ar)===stem&&compatible(w.ar,m.f,w,{...m,en:'declared feminine counterpart'}));
    if(!humanStems.has(parts[0].slice(0,-1))&&!labelled&&!declared)return null;
    // A language name is vocabulary in its own right, rather than a female person.
    if(['عربي','إنجليزي','تركي'].includes(stem)&&!labelled)return null;
    return cards.find(m=>key(m.ar)===stem&&noun(m)&&!/^plural of/i.test(m.en||'')&&compatible(w.ar.replace(/ة[\u064b-\u065f]*(?=\s|$)/,''),m.ar,w,m));
  }
  function normalize(collections,keepCardIds=new Set()){
    const cards=[],seenIds=new Set(),lessons=[];
    function chapter(c){lessons.push(c);for(const w of c.vocab||[])add(w);for(const sub of Object.values(c.subchapters||{}))chapter(sub);}
    function add(w){if(w.id&&!seenIds.has(w.id)){seenIds.add(w.id);cards.push(w);}}
    for(const c of collections){for(const w of c.vocab||[])add(w);for(const ch of Object.values(c.chapters||{}))chapter(ch);}
    const byId=new Map(cards.map(w=>[w.id,w]));
    const combined={
      'alif-baa-2':[['قهْوة عربيّة','Arabic coffee','qahwa ʿarabiyya'],['قهْوة تركيّة','Turkish coffee','qahwa turkiyya']],
      'alif-baa-4':[['حليب','milk','ḥalīb'],['لبن','milk','laban']],
      'alif-baa-26':[['هُوَ','he','huwa','Pronoun'],['هِيَ','she','hiya','Pronoun']],
      'alif-baa-27':[['أَنْتَ','you (masculine singular)','anta','Pronoun'],['أَنْتِ','you (feminine singular)','anti','Pronoun']],
      'alif-baa-107':[['تُرِيدُ','you want (masculine singular)','turīdu','Verb'],['تُرِيدِينَ','you want (feminine singular)','turīdīna','Verb']]
    };
    for(const [id,entries] of Object.entries(combined)){
      const original=byId.get(id);if(!original)continue;
      entries.forEach(([ar,en,tr,pos],i)=>{const w=i?{...original,id:id+'-variant-'+i,audioKind:'vocabulary'}:original;Object.assign(w,{ar,en,tr,pos:pos||original.pos});if(i)add(w);});
    }
    const good=byId.get('alif-baa-15');if(good)Object.assign(good,{ar:'كويس -- كويسة',en:'feeling well/good (m-f)'});
    const egg=byId.get('madina-book2-75');if(egg)Object.assign(egg,{ar:'بَيْضَة',en:'egg',tr:'bayḍa',mp:'بَيْض'});
    // Alif Baa stores some forms in one string. Put those forms into the same
    // fields used by the other courses before comparing the headwords.
    for(const w of cards)if(w.collectionId==='alif-baa'&&/ -- | - /.test(w.ar)){
      const parts=w.ar.split(/\s+(?:--|-)\s+/),tr=String(w.tr||'').split(/\s+[—–-]\s+/);
      if(parts.length===2&&(/\(s\)|\(ies\)|\(men\)|\(women\)|\(boys\)|\(cities\)|\(girls\)|Arabs/i.test(w.en)||/\(m-f\)/i.test(w.en))){
        w.ar=parts[0];w.tr=tr[0];
        if(/\(m-f\)/i.test(w.en))w.f=parts[1];else w.mp=parts[1];
        w.en=w.en.replace(/\s*\((?:s|ies|men|women|boys|cities|girls|m-f)\)/gi,'');
      }
    }
    // Source-listed standalone Madina plurals need the same metadata as the
    // plural cards in the other courses. Only reviewed singular/plural pairs.
    const extraPairs={'قروش':'قرش','حقول':'حقل','شيوخ':'شيخ','حجاج':'حاج','غرف':'غرفة','فتية':'فتى','نصارى':'نصراني','كسالى':'كسول','مخاد':'مخدة','دكاكين':'دكان','نوافذ':'نافذة','خطوط':'خط','نساء':'امرأة','حفدة':'حفيد','علماء':'عالم','فناجين':'فنجان','أمهات':'أم','ركاب':'راكب','قمصان':'قميص','دقائق':'دقيقة','حروف':'حرف','مفاتيح':'مفتاح','مناديل':'منديل'};
    const pluralBases=new Map();
    const addPlural=(ar,base)=>{const k=key(ar);if(!pluralBases.has(k))pluralBases.set(k,[]);pluralBases.get(k).push({ar,base});};
    for(const w of cards)for(const f of ['mp','fp'])for(const ar of variants(w[f]))if(key(ar)!==key(w.ar)){
      addPlural(ar,w);
    }
    for(const [p,s] of Object.entries(extraPairs)){const base=cards.find(w=>key(w.ar)===s&&!/plural/i.test(w.pos||''));if(base&&!pluralBases.has(p))addPlural(p,base);}
    for(const w of cards)if(/^madina/.test(w.collectionId)&&!/^I\b/.test(w.en)){
      const base=(pluralBases.get(key(w.ar))||[]).find(p=>compatible(w.ar,p.ar,w,{en:'verified plural reading',pos:'Noun'}))?.base;
      if(base&&key(base.ar)!==key(w.ar)){
        w.pos=(/adjective/i.test(base.pos||'')||base.adjectiveBrokenPlurals?.length?'Adjective':'Noun')+(/ات$|ون$|ين$/.test(key(w.ar))?' (sound plural)':' (broken plural)');
        w.singularId=base.id;w.sourceListedPlural=!w.supplementalAdjectivePlural;
        if(!base.mp||base.mp==='—')base.mp=w.ar;
      }
    }
    const ordered=cards.map((w,i)=>({w,i})).sort((a,b)=>rank(a.w.collectionId)-rank(b.w.collectionId)||a.i-b.i).map(v=>v.w);
    const aliases={},femaleIds=new Set();
    for(const w of ordered){const base=isOxford(w)||keepCardIds.has(w.id)?null:femaleBase(w,ordered);if(base){aliases[w.id]=base.id;femaleIds.add(w.id);if(!base.f||base.f==='—')base.f=w.ar;}}
    // Remove standalone gender duplicates from lessons as well, while retaining
    // the feminine form on the masculine card. Lesson sentences stay untouched.
    for(const c of [...collections,...lessons])if(c.vocab)c.vocab=c.vocab.filter(w=>!femaleIds.has(w.id));
    const catalog=[],index=new Map(),crossCollectionDli=new Set();
    for(const w of ordered){
      if(femaleIds.has(w.id))continue;
      // Keep Oxford prompts and cards with their own recordings when Arabic overlaps.
      // Index their Arabic readings so the DLI chapters can still drop duplicates.
      const readings=forms(w);
      const matches=readings.map(ar=>isOxford(w)||keepCardIds.has(w.id)?[]:(index.get(key(ar))||[]).filter(v=>
        !differentDliSenses[w.id]?.includes(v.word.id)&&compatible(ar,v.ar,w,v.word)));
      const retained=matches[0]?.find(candidate=>matches.every(
        choices=>choices.some(v=>!isDli(w)||v.word===candidate.word)
      ))?.word;
      if(retained){
        aliases[w.id]=retained.id;
        if(isDli(w)&&!isDli(retained))crossCollectionDli.add(w.id);
        retained.duplicateSources??=[{id:retained.id,collectionId:retained.collectionId}];
        retained.duplicateSources.push({id:w.id,collectionId:w.collectionId});
        if(w.grammarNote&&!retained.grammarNote?.includes(w.grammarNote))retained.grammarNote=(retained.grammarNote||'')+w.grammarNote;
        // Retain useful form metadata when the preferred course lacks it.
        for(const f of ['f','mp','fp'])if((!retained[f]||retained[f]==='—')&&w[f]&&w[f]!=='—')retained[f]=w[f];
        continue;
      }
      catalog.push(w);for(const ar of readings){const k=key(ar);if(!index.has(k))index.set(k,[]);index.get(k).push({word:w,ar});}
    }
    const resolve=id=>{const seen=new Set();while(aliases[id]&&!seen.has(id)){seen.add(id);id=aliases[id];}return id;};
    for(const id of Object.keys(aliases))aliases[id]=resolve(id);
    for(const w of cards)if(w.singularId)w.singularId=resolve(w.singularId);
    for(const c of lessons)if(c.vocab)c.vocab=c.vocab.filter(w=>!crossCollectionDli.has(w.id));
    return {vocab:catalog,aliases,removedFeminine:[...femaleIds],sourcePriority:priority,originalCount:cards.length};
  }
  window.MOSA_VOCABULARY_NORMALIZATION={normalize,key,compatible,rank,feminineWithoutTaMarbuta};
})();
