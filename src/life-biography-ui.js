import {memoryProfile} from './life-memory.js';
import {familyBiographyFacts,FAMILY_ACTIVITIES} from './family-plans.js';
import {calendarAt} from './calendar-core.js';
import {chainRows,chainArchiveFull} from './life-chains.js';
import {storyRows,storyArchiveFull} from './life-stories.js';
import {biographyRows} from './life-biography.js';
import {careerDefinition} from './career-catalog.js';
import {specializationDefinition,careerRankForContract} from './career-specializations.js';
import {HOBBY_SKILLS,HOBBY_CONTENT} from './hobby-reading.js';
import {furnitureProduct} from './furniture-products.js';
import {formatCalendarDay} from './calendar-core.js';
const rendered=new WeakMap();
function context(root,row){
 if(row.familyTradition)return row.participants.map(id=>({alex:'Алекс',mira:'Мира'})[id]||root.population?.residentsById?.[id]?.identity?.firstName||'Другой персонаж').join(' · ');
 if(row.key.startsWith('story-'))return (row.peer?(({alex:'Алекс',mira:'Мира'})[row.peer]||root.population?.residentsById?.[row.peer]?.identity?.firstName||'Другой персонаж')+' · ':'')+'Начало: '+formatCalendarDay(row.fromDate,{includeYear:true});
 if(['artwork','sale','display'].includes(row.key))return HOBBY_CONTENT.entries[row.context]?.label||'Картина';
 if(row.key==='hire')return careerDefinition(row.context)?.title||'Профессия';
 if(row.key==='promotion'){
  const [rank,branch]=String(row.detail||'').split(':');
  return careerRankForContract({careerId:row.context,level:Number(rank),specialization:branch?{id:branch}:null})?.title||careerDefinition(row.context)?.title||'Карьера';
 }
 if(row.key==='specialization')return specializationDefinition(row.context,row.detail)?.title||careerDefinition(row.context)?.title||'Карьера';
 if(row.key==='friendship'||row.key==='romance')return ({alex:'Алекс',mira:'Мира'})[row.context]||root.population?.residentsById?.[row.context]?.identity?.firstName||'Другой персонаж';
 if(row.key==='ability')return (HOBBY_SKILLS.skills[row.context]?.label||'Навык')+(HOBBY_CONTENT.entries[row.detail]?.label?' · '+HOBBY_CONTENT.entries[row.detail].label:'');
 if(row.key==='home')return 'Семейное событие · '+(furnitureProduct(row.context)?.name||'Обустройство дома');
 return '';
}
export function renderBiography(host,root,id){
 if(!host)return;
 const traditions=familyBiographyFacts(root,id).map(t=>({...t,key:'family-tradition:'+t.key,familyTradition:true,title:'Сложилась традиция: '+FAMILY_ACTIVITIES[t.activity],date:calendarAt(root.calendar,t.at).iso}));
 const rows=[...biographyRows(root,id),...storyRows(root,id),...traditions].sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key)),chains=chainRows(root,id),full=storyArchiveFull(root)||chainArchiveFull(root),memory=memoryProfile(root,id),key=JSON.stringify([id,rows,chains,full,memory]);
 if(rendered.get(host)===key)return;rendered.set(host,key);
 const open=new Set([...host.querySelectorAll('details[data-chain-id][open]')].map(e=>e.dataset.chainId));
 const memoryOpen=!!host.querySelector('details[data-memory-profile][open]');
 const d=host.ownerDocument,info=d.createElement('p');info.className='gc-biography-note';
 info.textContent='Здесь — реальные события, записанные с появления биографии. Прошлое до этого не восстановлено.'+(full?' Архив историй заполнен; прежние записи сохранены.':'');
 const list=d.createElement('ol');list.className='gc-biography-list';
 for(const row of rows){
  const li=d.createElement('li');li.dataset.milestone=row.key;
  const title=d.createElement('strong');title.textContent=row.title;
  const detail=d.createElement('span');detail.textContent=context(root,row);
  const date=d.createElement('time');date.dateTime=row.date;date.textContent=formatCalendarDay(row.date,{includeYear:true});
  li.append(date,title,detail);list.append(li);
 }
 const chainList=d.createElement('section');chainList.className='gc-chain-list';
 if(chains.length){const heading=d.createElement('strong');heading.textContent='Жизненные истории';chainList.append(heading);}
 for(const c of chains){const item=d.createElement('details');item.dataset.chainId=c.id;item.className='gc-chain-item';item.open=open.has(c.id);const summary=d.createElement('summary');summary.textContent=c.title+(c.peer?' · '+(({alex:'Алекс',mira:'Мира'})[c.peer]||root.population?.residentsById?.[c.peer]?.identity?.firstName||'Другой персонаж'):'')+' · '+(c.phase==='done'?'Завершена':c.phase==='changed'?'Изменилась':'Продолжается');item.append(summary);const list=d.createElement('ol');list.className='gc-biography-list';for(const step of c.steps){const li=d.createElement('li'),date=d.createElement('time'),label=d.createElement('span');date.dateTime=step.date;date.textContent=formatCalendarDay(step.date,{includeYear:true});label.textContent=step.label;li.append(date,label);list.append(li);}item.append(list);chainList.append(item);}
 const recall=d.createElement('details');recall.dataset.memoryProfile='true';recall.className='gc-chain-item';recall.open=memoryOpen;
 const heading=d.createElement('summary');heading.textContent='Значимые воспоминания';recall.append(heading);
 const notes=d.createElement('ul');notes.className='gc-biography-list';
 const add=t=>{const li=d.createElement('li');li.textContent=t;notes.append(li);};
 if(memory?.first!==null&&memory?.first!==undefined)add('Первое плавание: '+formatCalendarDay(calendarAt(root.calendar,memory.first).iso,{includeYear:true}));
 if(memory?.last!==null&&memory?.last!==undefined)add('Опыт плавания: '+(memory.active?'ещё может влиять на свободный выбор досуга.':'влияние ослабло.'));
 if(memory?.cared)add('Помнит уход за растениями: '+memory.cared+'.');
 if(memory?.bloom)add('Помнит цветение растений: '+memory.bloom+'.');
 if(!notes.children.length)add('Пока нет записанного значимого опыта садоводства или плавания.');
 add('Воспоминания об отношениях — в карточках отношений; карьера и творчество — в биографии ниже.');recall.append(notes);
 if(!rows.length&&!chains.length){const empty=d.createElement('p');empty.className='gc-biography-empty';empty.textContent='Пока нет записанных событий. Живи как хочется — важное останется здесь.';host.replaceChildren(info,empty,recall);}
 else host.replaceChildren(info,chainList,list,recall);
}
