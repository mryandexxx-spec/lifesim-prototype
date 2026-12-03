/** UX3-09: presentation-only device identity and app-level navigation. */
import {PHONE_APPS,phoneAppRoute} from './phone-app-registry.js';
export const DEVICE_GRID=Object.freeze(['work','food','sports','family']);
export const DEVICE_DOCK=Object.freeze(['calls','finance','notifications']);
export const DEVICE_LABELS=Object.freeze({work:'Hunter'});
const art={
work:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V5c0-1 .5-2 2-2h4c1.5 0 2 1 2 2v2M3 13h18m-11 0v2h4v-2"/>',
food:'<path d="M5 8h14l2 13H3L5 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
finance:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-14 5h4m4 0h3"/>',
calls:'<path d="M6 3l4 4-2 3a14 14 0 0 0 6 6l3-2 4 4-2 3C10 22 2 14 3 5l3-2Z"/>',
sports:'<circle cx="12" cy="12" r="9"/><path d="M12 7l5 4-2 6H9l-2-6 5-4Zm0-4v4m9 3-4 1m1 8-3-2m-6 0-3 2m1-8-4-1"/>',
family:'<path d="M3 11l9-8 9 8v10H3V11Z"/><path d="M12 16c-4-2-4-5-2-5 1 0 2 1 2 1s1-1 2-1c2 0 2 3-2 5Z"/>',
notifications:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3c1 1 3 1 4 0"/>',
home:'<path d="m3 11 9-8 9 8M6 10v11h12V10m-9 11v-7h6v7"/>',
back:'<path d="m14 5-7 7 7 7"/>',arrow:'<path d="m9 5 7 7-7 7"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',check:'<path d="m5 12 4 4L19 6"/>'
};
export function deviceGlyph(id){
  const node=document.createElementNS('http://www.w3.org/2000/svg','svg');
  node.setAttribute('viewBox','0 0 24 24');node.setAttribute('aria-hidden','true');
  // Only original constant SVG paths, never user/game input.
  node.innerHTML=art[id]||'';
  return node;
}
export function deviceApps(ids){
  return ids.map(id=>PHONE_APPS.find(a=>a.id===id)).filter(Boolean);
}
export function createPhoneRoutes(){
  let stack=[];
  return {
    reset(id='home'){stack=[phoneAppRoute(id)];return stack[0];},
    push(id){const next=phoneAppRoute(id);if(stack.at(-1)!==next){if(stack.length>=8)stack.splice(1,1);stack.push(next);}return next;},
    back(){if(stack.length<=1)return null;stack.pop();return stack.at(-1);},
    home(){stack=['home'];return 'home';},
    clear(){stack=[];}
  };
}

export function deviceWallpaper(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','phone-device-wallpaper');svg.setAttribute('aria-hidden','true');
  svg.setAttribute('viewBox','0 0 320 650');svg.setAttribute('preserveAspectRatio','xMidYMid slice');
  svg.innerHTML='<path d="M-50 260C45 70 154 112 202 220S356 307 370 95V-50H-50Z" fill="#aac4a0" opacity=".29"/><path d="M-60 590C79 445 92 290 211 350S360 423 391 280V700H-60Z" fill="#96b8a2" opacity=".29"/><path d="M-70 695C-10 508 138 513 201 429S303 318 398 327" fill="none" stroke="#bfd5bb" opacity=".32" stroke-width="1.5"/><path d="M-75 712C-4 550 145 530 219 452S318 349 395 353" fill="none" stroke="#bfd5bb" opacity=".22" stroke-width="1.2"/><circle cx="267" cy="107" r="95" fill="#e1ddb0" opacity=".12"/>';
  return svg;
}
