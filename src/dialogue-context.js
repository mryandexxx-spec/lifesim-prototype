import {parseReputationAct} from './reputation.js';
/** LS06C1: declarative original utterances; no state writes, network or new rewards.
 * Rules are selected on the actual live pair, not when a command is queued.
 * Static IDs preserve what was said even if the source event later expires.
 * The old catalogue remains intact; semantic aliases reuse native reactions.
 */
import {biographyRows} from './life-biography.js';
import {familyPairFacts} from './family-plans.js';
import {recallContext} from './life-memory.js';
import {getPair,communicationSummary} from './social-graph.js';
import {relationshipFacts,relationshipSituations} from './relationship-context.js';
import {knownPreferences} from './social-compatibility.js';
import {acquiredHobbyInterests} from './hobby-habits.js';
import {householdBillView} from './household-bills.js';
import {sportsTeam} from './sports-catalog.js';
import {hasCompletedSportsResult} from './sports-fandom.js';
import {ASPIRATIONS} from './life-aspirations.js';
import {CONVERSATION_TOPICS,CONVERSATION_ACTS} from './dialogue-catalog.js';

const DAY=1440;
const rule=(topic,id,semantic,when,label,line,yes,no)=>({topic,id,semantic,when,label,line,yes,no});
const authored=[
 rule('plans','plans.context.ls09proposal','plans.idea','ls09-proposal','Обсудить предложенный совместный план','У нас есть предложение провести время вместе. Тебе удобно обсудить его?','Давай посмотрим время и участников в телефоне.','Мне пока не хочется решать; можно отказаться или перенести.'),
 rule('plans','plans.context.ls09agreed','plans.idea','ls09-agreed','Обсудить согласованный план','Мы договорились провести время вместе. Если обстоятельства изменятся, можем перенести встречу.','Да, важно, чтобы нам было удобно.','Мне сейчас не хочется обсуждать планы.'),
 rule('family','family.context.ls09tradition','family.share','ls09-tradition','Вспомнить общую традицию','У нас уже сложилась общая традиция. Хотелось бы иногда возвращаться к ней, когда всем удобно.','Хорошо, если это будет по желанию.','Мне сейчас хочется заняться своими делами.'),
 rule('relationships','relationships.context.ls08space','relationships.share','ls08-peer-space','Уважить просьбу о пространстве','Ты просил немного пространства. Не буду настаивать на совместных делах.','Спасибо, мне важно, что ты это помнишь.','Мне пока нужно побыть наедине.'),
 rule('relationships','relationships.context.ls08own','relationships.share','ls08-own-space','Напомнить о своей просьбе','Мне по-прежнему важно иметь время на себя.','Понимаю, не будем торопиться.','Давай поговорим об этом позже.'),
 rule('relationships','relationships.context.ls08agreement','relationships.ask','ls08-agreement','Обсудить действующую договорённость','Мы договорились оставлять друг другу личное пространство. Тебе всё ещё удобно так общаться?','Да, важно учитывать желания друг друга.','Я пока не хочу обсуждать нашу договорённость.'),

 rule('daily','daily.context.shift','daily.news','worked-shift','Рассказать о рабочем дне','Рабочий день уже позади. Можно немного отвлечься от рабочих дел?','Давай поговорим о чём-нибудь приятном.','Мне сейчас не до разговора.'),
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
 rule('career','career.context.shift','career.share','worked-shift','Обсудить прошедшую смену','Рабочая смена закончилась. Как лучше переключиться с работы на домашние дела?','Может, начать с небольшого отдыха.','Мне не хочется сейчас обсуждать работу.'),
 rule('dreams','dreams.context.goal','dreams.ask','own-goal','Обсудить личную цель','У меня есть цель, к которой хочется идти. Как сохранить интерес, если результат ещё далеко?','Наверное, замечать маленькие шаги.','Не хочу сейчас рассуждать о целях.'),
 rule('money','money.context.bill','money.share','household-bill','Обсудить семейный счёт','У нас есть неоплаченный счёт. Как лучше распределить ближайшие расходы?','Можно сначала обсудить самое необходимое.','Не хочу сейчас говорить о деньгах.'),
 rule('family','family.context.home','family.share','shared-home','Обсудить совместный быт','Мы живём в одном доме. Как нам удобнее распределять домашние дела?','Договориться о том, кому что удобно.','Мне сейчас не хочется решать бытовые вопросы.'),
 rule('relationships','relationships.context.friend','relationships.ask','shared-close','Поговорить о нашей дружбе','Мы стали близкими друзьями. Что помогает сохранить дружбу, даже если мнения различаются?','Мне кажется, важно не забывать выслушивать друг друга.','Я не хочу сейчас обсуждать наши отношения.'),
 rule('philosophy','philosophy.context.practical','philosophy.share','own-practical','Обсудить пользу перемен','Мне интересно посмотреть на перемены с практической стороны. Что отличает полезный опыт от простой привычки?','Наверное, то, как он меняет наши решения.','Не хочется сейчас об этом размышлять.'),
 rule('gossip','gossip.context.knownmusic','gossip.share','known-music','Уточнить услышанное о музыке','Мне запомнилось, что тебе нравится музыка. Это по-прежнему так?','Хорошо, что ты решил уточнить.','Не хочется сейчас обсуждать мои вкусы.'),

 rule('daily','daily.context.hungry','daily.news','own-hungry','Подумать об обеде','Уже хочется есть. Что можно приготовить без особой спешки?','Можно выбрать что-нибудь простое.','Давай поговорим об этом позже.'),
 rule('hobbies','hobbies.context.sale','hobbies.extra','own-sale','Поделиться продажей картины','Мне удалось продать свою картину. Как думаешь, творчество стоит превращать в работу?','Наверное, важно сохранить удовольствие от самого занятия.','Мне сейчас не хочется обсуждать заработок.'),
 rule('humor','humor.context.cooking','humor.story','own-cooking','Пошутить о готовке','Иногда кажется, что рецепт — это инструкция к приключению, а не к ужину.','Главное, чтобы приключение закончилось съедобно!','Сегодня у меня нешуточное настроение.'),
 rule('support','support.context.company','support.listen','own-lonely','Попросить общения','Мне не хватает общения. Можем немного поговорить?','Конечно, давай побудем вместе.','Мне сейчас хочется тишины.'),
 rule('plans','plans.context.creative','plans.idea','own-creative-goal','Обсудить творческие планы','Хочу добиться большего в творчестве. Может, начать с небольшого проекта?','Небольшой проект — хороший способ попробовать.','Давай не будем сейчас планировать.'),
 rule('conflict','conflict.context.boundary','conflict.apologize','previous-refused','Признать отказ','Не хочу давить. Мы можем оставить этот вопрос открытым.','Спасибо, мне так спокойнее.','Мне всё ещё нужно время.'),
 rule('sports','sports.context.interest','sports.result','own-club','Обсудить ожидания от матча','Болея за команду, замечаешь даже небольшие изменения в её игре. На что ты обращаешь внимание?','Мне интереснее всего, как команда действует вместе.','Я не очень слежу за матчами.'),
 rule('memories','memories.context.art','memories.share','own-art','Вспомнить создание картины','Недавно мне удалось написать картину. Интересно, какие занятия остаются в памяти надолго?','Наверное, те, в которые вкладываешь что-то своё.','Не хочется сейчас вспоминать прошлое.'),
 rule('career','career.context.hire','career.share','own-hire','Рассказать о трудоустройстве','Мне недавно удалось устроиться на работу. Хочется привыкнуть к новому ритму.','Перемены требуют времени, не стоит торопиться.','Давай не будем сейчас о работе.'),
 rule('dreams','dreams.context.company','dreams.share','own-company-goal','Обсудить мечту о близких людях','Мне хотелось бы больше хорошего общения в жизни. Что помогает людям сближаться?','Наверное, нужно уделять друг другу время.','Не хочу сейчас говорить об отношениях.'),
 rule('money','money.context.art','money.ask','own-sale','Обсудить доход от творчества','У меня недавно был заработок от продажи картины. Стоит ли часть таких доходов откладывать?','Можно заранее решить, какую часть сохранить.','Деньги сейчас обсуждать не хочется.'),
 rule('family','family.context.improvement','family.ask','shared-improvement','Вспомнить улучшение дома','Мы уже кое-что улучшили в доме. Что ещё может сделать жизнь здесь удобнее?','Лучше всего начать с повседневных мелочей.','Пока меня всё устраивает.'),
 rule('relationships','relationships.context.bond','relationships.share','shared-bond','Обсудить близость','Мне важно, чтобы в наших отношениях было место и близости, и личному пространству. Что ты об этом думаешь?','Давай будем говорить о том, что нам удобно.','Мне сейчас нужно немного пространства.'),
 rule('philosophy','philosophy.context.curiosity','philosophy.ask','own-curious','Обсудить любопытство','Мне интересно пробовать новое. Как отличить любопытство от желания всё менять без причины?','Может быть, стоит спросить себя, чему это научит.','Сегодня не хочется размышлять.'),
 rule('gossip','gossip.context.knownbooks','gossip.share','known-books','Уточнить интерес к книгам','Мне запомнилось, что тебе нравятся книги. Это ещё актуально?','Здорово, что ты решил уточнить, а не додумывать.','Не хочу сейчас говорить о своих вкусах.'),
 rule('relationships','relationships.context.reconnect','relationships.ask','ls07-reconnect','Возобновить общение','Мы давно не разговаривали по душам. Как у тебя дела?','Хорошо снова поговорить.','Мне сейчас не до общения.'),
 rule('relationships','relationships.context.supportive','relationships.share','ls07-supportive','Ценить дружескую поддержку','Мне приятно, что у нас получалось поддерживать друг друга. Что помогает сохранить это?','Хочется продолжать слышать друг друга.','Мне пока не хочется об этом говорить.'),
 rule('humor','humor.context.friendplay','humor.joke','ls07-playful','Поделиться дружеской шуткой','Представь, если бы наши тапочки объявили себя хозяевами дома!','Тогда им пришлось бы платить за свет!','Давай сегодня без шуток.'),
 rule('support','support.context.friendlisten','support.listen','ls07-friend','Предложить дружескую поддержку','Если захочешь чем-то поделиться, я готов выслушать без советов.','Приятно, что ты рядом.','Мне хочется справиться самостоятельно.'),
 rule('hobbies','hobbies.context.sharedtime','hobbies.extra','ls07-leisure','Вспомнить совместный досуг','Недавно мы проводили время вместе. Какое занятие тебе хотелось бы повторить?','Можно выбрать что-нибудь по настроению.','Мне сейчас хочется заняться своими делами.'),
 rule('conflict','conflict.context.friendrepair','conflict.apologize','ls07-disagreement','Попробовать сохранить дружбу','Мы недавно поспорили. Не хочу, чтобы один спор перечеркнул всё хорошее.','Давай спокойно попробуем разобраться.','Мне ещё нужно время.'),
 rule('relationships','relationships.context.achievement','relationships.share','ls07-own-achievement','Поделиться радостью с другом','Недавно у меня получилось кое-что важное. Хочется поделиться этой радостью с тобой.','Расскажи, что для тебя было самым важным.','Мне сейчас трудно сосредоточиться на разговоре.'),
 rule('relationships','relationships.context.caredaily','relationships.ask','ls07-steady','Поговорить о заботе','Что из маленьких ежедневных поступков помогает нам чувствовать себя ближе?','Наверное, внимание к мелочам.','Не хочется сейчас обсуждать это.'),
 rule('relationships','relationships.context.caredistance','relationships.ask','ls07-romance-distant','Обсудить нехватку внимания','Кажется, мы давно не находили времени друг для друга. Может, обсудим, что нам удобно?','Давай попробуем найти время.','Мне пока нужно пространство.'),
 rule('conflict','conflict.context.couple','conflict.apologize','ls07-romance-strained','Обсудить разногласие в паре','После нашего спора мне хотелось бы понять твою точку зрения.','Попробуем спокойно поговорить.','Я пока не готов к этому.'),
 rule('relationships','relationships.context.recovery','relationships.share','ls07-romance-recovering','Обсудить восстановление близости','Мне важно не торопить нас после недавнего примирения. Как тебе сейчас комфортнее?','Лучше двигаться постепенно.','Мне нужно ещё немного времени.'),
 rule('relationships','relationships.context.former','relationships.share','ls07-former','Поговорить о дальнейшем общении','Наши отношения изменились. Можно обсудить, как нам общаться дальше, без обязательств?','Мне кажется, уважение важно в любом случае.','Я не хочу сейчас обсуждать прошлое.')
];
const recent=(at,now,days=7)=>Number.isFinite(at)&&at>=0&&at<=now&&now-at<=days*DAY;
const owns=(o,k)=>Object.hasOwn(o||{},k);
function sameHome(root,a,b){
 if(!root.population)return ['alex','mira'].includes(a)&&['alex','mira'].includes(b);
 const x=root.population.linksByResident?.[a]?.dwellingId;
 return Boolean(x&&root.population.linksByResident?.[b]?.dwellingId===x);
}
export function dialogueContextFacts(root,a,b,previous,actor){
 const self=actor(root,a),peer=actor(root,b),now=root?.minutes;
 if(!self||!peer||a===b||!Number.isFinite(now)||now<0||!sameHome(root,a,b))return null;
 const relationship=relationshipFacts(root.socialGraph,a,b,now);
 const situations=relationshipSituations(root.socialGraph,a,b,now);
 const pair=getPair(root.socialGraph,a,b),rows=biographyRows(root,a).filter(x=>x.owner===a&&recent(x.at,now));
 const contract=root.careerSystem?.byResident?.[a],shift=contract?.lastShift;
 const goal=root.lifeAspirations?.schema===1?root.lifeAspirations.byResident?.[a]:null;
 const ownGoal=Boolean(goal&&owns(ASPIRATIONS,goal.definitionId)&&recent(goal.selectedAt,now,Number.MAX_SAFE_INTEGER));
 const traits=self.personality?.traitIds||[],energy=self.needs?.energy;
 const communication=relationship?.met?communicationSummary(pair,a,now):null;
 const family=familyPairFacts(root,a,b);
 const facts={
  'ls09-proposal':family.plans.some(p=>p.status==='proposed'),
  'ls09-agreed':family.plans.some(p=>p.status==='agreed'||p.status==='running'),
  'ls09-tradition':family.traditions.some(t=>t.status==='active'||t.status==='dormant'),
  'ls08-peer-space':communication?.peerSpace===true,
  'ls08-own-space':communication?.ownSpace===true,
  'ls08-agreement':communication?.agreement===true,
  'worked-shift':Boolean(contract?.residentId===a&&shift?.outcome==='worked'&&recent(shift.finishedAt,now,1)&&!['departing','working','waiting','returning'].includes(contract.currentShift?.phase)),
  'own-tired':Number.isFinite(energy)&&energy<40,
  'own-art':rows.some(x=>x.key==='artwork'),
  'own-sale':rows.some(x=>x.key==='sale'),
  'own-hire':rows.some(x=>x.key==='hire'),
  'own-hungry':Number.isFinite(self.needs?.hunger)&&self.needs.hunger<40,
  'own-lonely':Number.isFinite(self.needs?.social)&&self.needs.social<40,
  'own-cooking':self.personality?.preferences?.likes?.includes('cooking')===true,
  'own-curious':traits.includes('novelty.curious'),
  'own-creative-goal':ownGoal&&goal.definitionId==='creative',
  'own-company-goal':ownGoal&&goal.definitionId==='relationships',
  'shared-improvement':biographyRows(root,a).some(x=>x.owner==='household'&&x.key==='home'&&recent(x.at,now)),
  'shared-bond':Boolean(relationship?.committed),
  'known-books':knownPreferences(pair,a).some(x=>x.tag==='books'&&x.stance==='likes'&&recent(x.at,now,Number.MAX_SAFE_INTEGER)),
  'own-learned':acquiredHobbyInterests(self,a,now).length>0,
  'own-playful':traits.includes('tone.playful')||traits.includes('temperament.cheerful'),
  'previous-refused':previous?.accepted===false,
  'own-home-goal':ownGoal&&goal.definitionId==='home',
  'shared-conflict':recallContext(root,a,'social',b).some(x=>['hurt','regret','resentment'].includes(x.kind)&&recent(x.at,now)),
  'own-club':Boolean(sportsTeam(self.sportsFan?.favoriteTeamId)&&hasCompletedSportsResult(root)),
  'own-swim':recallContext(root,a,'leisure','pool').length>0,
  'own-promotion':rows.some(x=>x.key==='promotion'),
  'own-goal':ownGoal,
  'household-bill':householdBillView(root).unpaidCount>0,
  'shared-home':true,
  'shared-close':Boolean(relationship?.close),
  'ls07-friend':Boolean(situations?.friend),
  'ls07-reconnect':Boolean(situations?.reconnect),
  'ls07-supportive':Boolean(situations?.supportive),
  'ls07-playful':Boolean(situations?.playful),
  'ls07-leisure':Boolean(situations?.sharedLeisure),
  'ls07-disagreement':Boolean(situations?.disagreement),
  'ls07-own-achievement':Boolean(situations?.friend&&rows.some(x=>['promotion','artwork','sale','hire'].includes(x.key))),
  'ls07-steady':situations?.climate==='steady',
  'ls07-romance-distant':situations?.climate==='distant',
  'ls07-romance-strained':situations?.climate==='strained',
  'ls07-romance-recovering':situations?.climate==='recovering',
  'ls07-former':Boolean(situations?.former),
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
export function dialogueSemanticId(id){return parseReputationAct(id)?'gossip.share':owns(CONTEXT_DIALOGUE_ACTS,id)?CONTEXT_DIALOGUE_ACTS[id].semantic:id;}
const admissible=(r,f,previous)=>Boolean(f?.[r.when]&&
 (r.when==='previous-refused'||previous?.accepted!==false)&&
 (!r.branch||r.branch==='any'||(previous&&(r.branch==='accepted')===previous.accepted)));
export function contextDialogueAllowed(root,a,b,id,previous,actor){
 if(!owns(CONTEXT_DIALOGUE_ACTS,id))return true;
 return admissible(CONTEXT_DIALOGUE_ACTS[id],dialogueContextFacts(root,a,b,previous,actor),previous);
}
export function contextDialogueOptions(root,a,b,topic,previous,used,actor){
 const facts=dialogueContextFacts(root,a,b,previous,actor);
 return Object.values(CONTEXT_DIALOGUE_ACTS).filter(r=>r.topic===topic&&!used.has(r.id)&&admissible(r,facts,previous)).map(r=>r.id);
}
