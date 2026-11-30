/** LS06C1: declarative original utterances; no state writes, network or new rewards.
 * Rules are selected on the actual live pair, not when a command is queued.
 * Static IDs preserve what was said even if the source event later expires.
 * The old catalogue remains intact; semantic aliases reuse native reactions.
 */
import {biographyRows} from './life-biography.js';
import {recallContext} from './life-memory.js';
import {getPair} from './social-graph.js';
import {knownPreferences} from './social-compatibility.js';
import {acquiredHobbyInterests} from './hobby-habits.js';
import {householdBillView} from './household-bills.js';
import {sportsTeam} from './sports-catalog.js';
import {ASPIRATIONS} from './life-aspirations.js';
import {CONVERSATION_TOPICS,CONVERSATION_ACTS} from './dialogue-catalog.js';

const DAY=1440;
const rule=(topic,id,semantic,when,label,line,yes,no)=>({topic,id,semantic,when,label,line,yes,no});
const authored=[
 rule('daily','daily.context.shift','daily.news','worked-shift','Рассказать о рабочем дне','Я уже вернулся с работы. Можно немного отвлечься от рабочих дел?','Давай поговорим о чём-нибудь приятном.','Мне сейчас не до разговора.'),
 rule('daily','daily.context.tired','daily.listen','own-tired','Рассказать об усталости','Сегодня у меня мало сил. Хочется немного передохнуть.','Понимаю. Можно никуда не спешить.','Мне сейчас тоже нужна передышка.'),
 rule('hobbies','hobbies.context.art','hobbies.extra','own-art','Рассказать о картине','У меня есть недавняя работа — картина. Хочешь поговорить о том, как её можно придумать?','Да, интересно, с чего начинается такая работа.','Мне сейчас не хочется обсуждать искусство.'),
 rule('hobbies','hobbies.context.learned','hobbies.extra','own-learned','Обсудить новый интерес','У меня появилось увлечение, к которому хочется возвращаться. Как ты находишь занятия по душе?','Пробую разные вещи, пока что-нибудь не зацепит.','Мне хватает привычных занятий.'),
 rule('humor','humor.context.playful','humor.joke','own-playful','Придумать нелепый вопрос','А если бы у дивана было право голоса, за что он потребовал бы отпуск?','За все вечера, когда на нём сидят без перерыва!','Мне сейчас не до шуток.'),
 rule('support','support.context.tired','support.extra','own-tired','Попросить немного компании','У меня сейчас мало сил. Можно просто немного побыть рядом, без советов?','Давай. Не обязательно всё решать сразу.','Мне тоже хочется побыть в одиночестве.'),
 rule('support','support.context.refusal','support.repair','previous-refused','Уважить отказ','Не будем продолжать эту тему, если тебе не хочется.','Спасибо, это приятно.','Давай на этом закончим.'),
 rule('plans','plans.context.home','plans.idea','own-home-goal','Обсудить обустройство дома','Хочу сделать наш дом удобнее. С чего, по-твоему, лучше начать?','С того, чем мы пользуемся каждый день.','Я пока не хочу строить планы.'),
 rule('conflict','conflict.context.shared','conflict.extra','shared-conflict','Вернуться к недавнему спору','Мы недавно поссорились. Можно спокойно поговорить об этом, без обвинений?','Попробуем выслушать друг друга.','Мне пока нужно время.'),
 rule('sports','sports.context.club','sports.extra','own-club','Обсудить любимую команду','Я слежу за футбольной командой. Что, по-твоему, делает боление интересным?','Наверное, ожидание и переживания за игру.','Мне футбол не очень интересен.'),
 rule('memories','memories.context.swim','memories.ask','own-swim','Вспомнить первое плавание','Мне запомнилось первое плавание. Есть ли занятие, которое тебе хотелось бы попробовать?','Хороший вопрос. Иногда стоит начать с малого.','Мне сейчас не хочется говорить о прошлом.'),
 rule('career','career.context.promotion','career.share','own-promotion','Поделиться повышением','Меня недавно повысили на работе. Хочется поделиться этой новостью.','Поздравляю! Как ты относишься к переменам?','Сейчас не лучший момент для разговора о работе.'),
 rule('career','career.context.shift','career.share','worked-shift','Обсудить прошедшую смену','Я закончил рабочую смену. Как лучше переключиться с работы на домашние дела?','Может, начать с небольшого отдыха.','Мне не хочется сейчас обсуждать работу.'),
 rule('dreams','dreams.context.goal','dreams.ask','own-goal','Обсудить личную цель','У меня есть цель, к которой хочется идти. Как сохранить интерес, если результат ещё далеко?','Наверное, замечать маленькие шаги.','Не хочу сейчас рассуждать о целях.'),
 rule('money','money.context.bill','money.share','household-bill','Обсудить семейный счёт','У нас есть неоплаченный счёт. Как лучше распределить ближайшие расходы?','Можно сначала обсудить самое необходимое.','Не хочу сейчас говорить о деньгах.'),
 rule('family','family.context.home','family.share','shared-home','Обсудить совместный быт','Мы живём в одном доме. Как нам удобнее распределять домашние дела?','Договориться о том, кому что удобно.','Мне сейчас не хочется решать бытовые вопросы.'),
 rule('relationships','relationships.context.friend','relationships.ask','shared-close','Поговорить о нашей дружбе','Мы стали близкими друзьями. Что помогает сохранить дружбу, даже если мнения различаются?','Мне кажется, важно не забывать выслушивать друг друга.','Я не хочу сейчас обсуждать наши отношения.'),
 rule('philosophy','philosophy.context.practical','philosophy.share','own-practical','Обсудить пользу перемен','Мне интересно посмотреть на перемены с практической стороны. Что отличает полезный опыт от простой привычки?','Наверное, то, как он меняет наши решения.','Не хочется сейчас об этом размышлять.'),
 rule('gossip','gossip.context.knownmusic','gossip.share','known-music','Уточнить услышанное о музыке','Мне запомнилось, что тебе нравится музыка. Я правильно понял твои слова?','Хорошо, что ты решил уточнить.','Не хочется сейчас обсуждать мои вкусы.')
];
const recent=(at,now,days=7)=>Number.isFinite(at)&&at>=0&&at<=now&&now-at<=days*DAY;
const owns=(o,k)=>Object.hasOwn(o||{},k);
function sameHome(root,a,b){
 if(!root.population)return ['alex','mira'].includes(a)&&['alex','mira'].includes(b);
 const x=root.population.linksByResident?.[a]?.dwellingId;
 return Boolean(x&&root.population.linksByResident?.[b]?.dwellingId===x);
}
function factSet(root,a,b,previous,actor){
 const self=actor(root,a),peer=actor(root,b),now=root?.minutes;
 if(!self||!peer||a===b||!Number.isFinite(now)||now<0||!sameHome(root,a,b))return null;
 const pair=getPair(root.socialGraph,a,b),rows=biographyRows(root,a).filter(x=>x.owner===a&&recent(x.at,now));
 const contract=root.careerSystem?.byResident?.[a],shift=contract?.lastShift;
 const goal=root.lifeAspirations?.schema===1?root.lifeAspirations.byResident?.[a]:null;
 const ownGoal=Boolean(goal&&owns(ASPIRATIONS,goal.definitionId)&&recent(goal.selectedAt,now,Number.MAX_SAFE_INTEGER));
 const traits=self.personality?.traitIds||[],energy=self.needs?.energy;
 const facts={
  'worked-shift':Boolean(contract?.residentId===a&&shift?.outcome==='worked'&&recent(shift.finishedAt,now,1)&&!['departing','working','waiting','returning'].includes(contract.currentShift?.phase)),
  'own-tired':Number.isFinite(energy)&&energy<40,
  'own-art':rows.some(x=>x.key==='artwork'),
  'own-learned':acquiredHobbyInterests(self,a,now).length>0,
  'own-playful':traits.includes('tone.playful')||traits.includes('temperament.cheerful'),
  'previous-refused':previous?.accepted===false,
  'own-home-goal':ownGoal&&goal.definitionId==='home',
  'shared-conflict':recallContext(root,a,'social',b).some(x=>['hurt','regret','resentment'].includes(x.kind)&&recent(x.at,now)),
  'own-club':Boolean(sportsTeam(self.sportsFan?.favoriteTeamId)&&root.sportsWorld?.results?.length),
  'own-swim':recallContext(root,a,'leisure','pool').length>0,
  'own-promotion':rows.some(x=>x.key==='promotion'),
  'own-goal':ownGoal,
  'household-bill':householdBillView(root).unpaidCount>0,
  'shared-home':true,
  'shared-close':pair?.friendship==='close',
  'own-practical':traits.includes('approach.pragmatic')||traits.includes('tone.serious'),
  'known-music':knownPreferences(pair,a).some(x=>x.tag==='music'&&x.stance==='likes'&&recent(x.at,now,Number.MAX_SAFE_INTEGER))
 };
 return facts;
}
export const CONTEXT_DIALOGUE_ACTS=Object.freeze(Object.fromEntries(authored.map(r=>{
 const base=CONVERSATION_ACTS[r.semantic];
 if(!base||!owns(CONVERSATION_TOPICS,r.topic)||!r.id.startsWith(r.topic+'.context.')||
    !r.semantic.startsWith(r.topic+'.'))throw Error('Invalid contextual dialogue rule: '+r.id);
 return [r.id,Object.freeze({...base,...r})];
})));
export function dialogueSemanticId(id){return owns(CONTEXT_DIALOGUE_ACTS,id)?CONTEXT_DIALOGUE_ACTS[id].semantic:id;}
const admissible=(r,f,previous)=>Boolean(f?.[r.when]&&
 (r.when==='previous-refused'||previous?.accepted!==false)&&
 (!r.branch||r.branch==='any'||(previous&&(r.branch==='accepted')===previous.accepted)));
export function contextDialogueAllowed(root,a,b,id,previous,actor){
 if(!owns(CONTEXT_DIALOGUE_ACTS,id))return true;
 return admissible(CONTEXT_DIALOGUE_ACTS[id],factSet(root,a,b,previous,actor),previous);
}
export function contextDialogueOptions(root,a,b,topic,previous,used,actor){
 const facts=factSet(root,a,b,previous,actor);
 return Object.values(CONTEXT_DIALOGUE_ACTS).filter(r=>r.topic===topic&&!used.has(r.id)&&admissible(r,facts,previous)).map(r=>r.id);
}
