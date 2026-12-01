/** LP-10: ephemeral provenance of an admitted automatic action.
 * No save fields, scoring, policy or speculative UI evaluation. The exact
 * action object is the receipt key, so cancellation/replacement/reload cannot
 * inherit a reason. Only the initiator owns a social decision. */
const receipts=new WeakMap();
const copy=Object.freeze({
  'need-hunger':'Хочется есть.',
  'need-energy':'Нужен отдых.',
  'need-hygiene':'Хочется освежиться.',
  'need-bladder':'Нужно в туалет.',
  'need-fun':'Хочется развлечься.',
  'night-rest':'Пора отдохнуть ночью.',
  'work-recovery':'Нужен отдых после работы.',
  'personal-wish':'Хочется исполнить личное желание.',
  'dirty-dishes':'Накопилась грязная посуда.',
  'neat-dishes':'Хочется поддерживать порядок.',
  'sports':'Хочется посмотреть интересный матч.',
  'ready-meal':'Хочется есть, а в холодильнике есть готовая еда.',
  'family-social':'Хочется провести время вместе: есть согласованный семейный план.',
  'family-meal':'Хочется поесть вместе: есть согласованный семейный план.',
  'cook-meal':'Хочется есть; есть продукты и время приготовить еду.',
  'liked-books':'Хочется почитать любимые книги.',
  'liked-music':'Хочется заняться любимой музыкой.',
  'liked-drawing':'Хочется заняться любимым рисованием.',
  'learned-books':'Чтение стало новым увлечением.',
  'learned-music':'Музыка стала новым увлечением.',
  'learned-drawing':'Рисование стало новым увлечением.',
  'garden':'Растению скоро понадобится полив.',
  'pool':'Есть свободное время и возможность поплавать.',
  'memory-pool':'Удачное плавание в прошлом повлияло на выбор досуга.',
  'mirror':'Не хватает общения — можно потренировать речь.',
  'social-repair':'Хочется помириться после ссоры.',
  'social-conflict':'Накопилось недовольство в отношениях.',
  'social-shared':'Хочется провести время за общим увлечением.',
  'social-need':'Не хватает общения.',
  'social-fun':'Хочется развлечься в компании.',
  'social-company':'Хочется провести время вместе.',
  'social-reputation':'При выборе компании учтены известные поступки знакомых.',
  'social-respect-space':'Хочется общения, но важно учитывать просьбу о личном пространстве; выбран другой собеседник.'
});
export function careReason(candidate){
  if(!candidate)return null;
  if(candidate.reason==='low-social-real-mirror')return 'mirror';
  if(['night-rest','work-recovery','personal-wish'].includes(candidate.reason))return candidate.reason;
  if(['urgent-need','need-deficit'].includes(candidate.reason)){
    const code='need-'+(candidate.need||({fridge:'hunger',bed:'energy',shower:'hygiene',toilet:'bladder',sofa:'fun'})[candidate.id]);
    return Object.hasOwn(copy,code)?code:null;
  }
  return null;
}
export function rememberAutonomyReason(root,id,action,code){
  if(!root||typeof id!=='string'||action?.automatic!==true||!Object.hasOwn(copy,code))return false;
  receipts.set(action,{root,id,code});return true;
}
export function currentAutonomyReason(root,id,actor){
  const social=root?.socialAction||root?.additionalSocial;
  const action=social?.initiator===id?social:actor?.action;
  if(action?.automatic!==true)return null;
  const receipt=receipts.get(action);
  return receipt?.root===root&&receipt.id===id?copy[receipt.code]:null;
}
