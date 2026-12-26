// Candidate dictionary replacements only. No application import or global mutation.
import original from '../../src/data/lexicon/lexicon-300.json';
import type {LexEntry, LexToken} from '../../src/core/lexicon';

const one=(s:string):LexToken=>({oneOf:s.split(' ')});
const det=one('a an the this that these those my your his her our their its');
const put=one('put puts putting'), letVerb=one('let lets letting');
const table=JSON.parse(JSON.stringify(original)) as LexEntry[];
function extend(id:string, senses:Record<string,string>){
  const e=table.find(x=>x.id==='en.'+id)!;
  e.revision++;
  for(const [key,ko] of Object.entries(senses))e.senses.push({id:key,ko,levelHint:'B2'});
  return e;
}
const on=extend('put_obj_on',{
  switch:'(불·기기를) 켜다',
  play:'(음악·음반을) 틀다', gain:'체중이 늘다', pretend:'표정이나 말투를 꾸며 내다',
  stage:'공연을 올리다',
});
const down=extend('put_obj_down',{
  hangup:'전화기를 내려놓다 / 전화를 끊다', suppress:'반란 등을 진압하다',
  belittle:'깎아내리다 / 비하하다', euthanize:'(동물을) 안락사시키다',
});
const out=extend('let_out',{
  release:'밖으로 내보내다 / 풀어 주다', widen:'(옷의) 품을 늘리다',
  reveal:'비밀을 누설하다', finish:'(학교·수업이) 끝나다',
});
// Keep the object out of the card for adjacent forms. For split forms mask only the particle.
function add(e:LexEntry,sense:string,obj:LexToken[],order:'both'|'adjacent'|'split'='both',block:string[]=[]){
  const verb=e===out?letVerb:put, particle=e===on?'on':e===down?'down':'out';
  if(order!=='split')e.patterns.push({t:[verb,particle,...obj],span:[0,1],mask:[1],sense,auto:false});
  if(order!=='adjacent')e.patterns.push({t:[verb,...obj,particle],mask:[obj.length+1],sense,auto:false,
    ...(block.length?{notNext:block}:{})});
}
const location=['@det','@poss','@obj','top','display','sale','fire','hold','trial','purpose','ice','stage','loan','duty','record','board','someone','another'];
const clothing=one('coat jacket hat shoes boots shirt scarf sweater jumper gloves glasses sunglasses spectacles mask helmet dress socks uniform ring watch necklace apron trousers pants cloak vest cardigan');
const portable=one('book books notebook letter pen pencil bag box cup mug glass bottle lantern keys key knife fork spoon plate tray bowl suitcase basket torch newspaper map backpack package parcel umbrella camera wallet sword gun pistol');
const colour=one('old new heavy thick thin red blue black white green brown grey gray dark wool woollen woolen leather winter favourite favorite reading spare wet');
for(const mods of [[],[colour]]){
  add(on,'main',[det,...mods,clothing],'both',location);
  add(down,'main',[det,...mods,portable],'both',['@det','@poss','there','here']);
}
add(on,'switch',[det,one('light lights lamp radio television tv heater fan')],'both',location);
const media=one('record album song music cd');
for(const mods of [[],[one('old new favourite favorite jazz classical')],[one('old new'),one('jazz classical')]])
  add(on,'play',[det,...mods,media],'both',location);
add(on,'gain',['weight'],'adjacent');
add(on,'gain',[one('some more extra'),'weight'],'adjacent');
add(on,'gain',['a','little','weight'],'adjacent');
add(on,'pretend',['a','brave','face'],'adjacent');
for(const mods of [[],[one('thick fake false foreign northern southern')],['thick',one('northern southern')]])
  add(on,'pretend',[det,...mods,'accent'],'adjacent');
add(on,'stage',[det,one('play show performance concert')],'adjacent');
add(down,'hangup',[det,one('phone receiver handset')],'both');
add(down,'suppress',[det,one('revolt rebellion uprising mutiny riot')]);
add(down,'belittle',[one('myself yourself herself himself ourselves themselves yourselves')],'split');
add(out,'release',[det,one('cat cats dog dogs puppy kitten bird birds horse prisoner prisoners son daughter children kids boy girl')],'both',['of','to']);
add(out,'widen',[det,one('dress skirt trousers pants seams waist')]);
out.patterns.push({t:[letVerb,'it','out',one('an one'),'inch'],span:[0,2],mask:[2],sense:'widen',auto:false});
add(out,'reveal',[det,one('secret secrets')],'adjacent');
for(const noun of ['school','class'])out.patterns.push({t:[noun,letVerb,'out'],span:[1,2],mask:[2],sense:'finish',auto:false,notNext:['@det','@poss','@obj']});
export const entries=table;
export const changed=[on,down,out];
