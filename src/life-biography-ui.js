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
 const rows=[...biographyRows(root,id),...storyRows(root,id)].sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key)),chains=chainRows(root,id),full=storyArchiveFull(root)||chainArchiveFull(root),key=JSON.stringify([id,rows,chains,full]);
 if(rendered.get(host)===key)return;rendered.set(host,key);
 const open=new Set([...host.querySelectorAll('details[data-chain-id][open]')].map(e=>e.dataset.chainId));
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
 if(!rows.length&&!chains.length){const empty=d.createElement('p');empty.className='gc-biography-empty';empty.textContent='Пока нет записанных событий. Живи как хочется — важное останется здесь.';host.replaceChildren(info,empty);}
 else host.replaceChildren(info,chainList,list);
}
