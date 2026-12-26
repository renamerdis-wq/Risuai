// 1.47.0 사전 교체 시험판. 앱에 직접 연결하지 않는다.
import original from '../../src/data/lexicon/lexicon-300.json';
import type { LexEntry, LexToken } from '../../src/core/lexicon';
export const entries = structuredClone(original) as LexEntry[];
function edit(id:string) {
 const entry=entries.find(e=>e.id==='en.'+id)!;
 entry.revision++;
 return entry;
}
const out=edit('let_out'), on=edit('put_obj_on'), down=edit('put_obj_down');
export const changed=[out,on,down];
function tokens(s:string):LexToken[]{
 return s.split(' ').map(t=>t==='@'?{slot:'np'}:t.includes('|')?{oneOf:t.split('|')}:t);
}
function add(e:LexEntry,sense:string,template:string,verb:number,particle:number,notNext?:string[]){
 e.patterns.push({t:tokens(template),span:[verb,particle],mask:[particle],sense,auto:false,...(notNext?{notNext}:{})});
}
const letV='let|lets|letting', put='put|puts|putting';
const det='a|an|the|his|her|my|their|our|your|its';
const sound='laugh|chuckle|giggle|sigh|groan|cry|whimper|whine|gasp|shriek|scream|yelp|whistle|sob|moan|snort|grunt|roar|howl|squeak|cheer|shout|noise|sound|screech|hiss|whoop|yowl|cackle|bark|wail|squeal';
// No bare "let out" default.
out.patterns=out.patterns.filter(p=>!(p.sense==='emit'&&p.t.length===2));
const adj='long|slow|short|loud|low|soft|quiet|weary|great|booming|small|little|undignified|sharp|shaky|deep|heavy|relieved|nervous|bitter|dry|faint|high|muffled|stifled';
for(const modifiers of ['',adj+' ',adj+' '+adj+' ']){
 const obj=det+' '+modifiers+sound;
 add(out,'emit',letV+' out '+obj,0,1);
 add(out,'emit',letV+' '+obj+' out',0,tokens(obj).length+1);
}
add(out,'exhale',letV+' '+det+' long|slow|deep|shaky breath out',0,4);
add(out,'release',letV+' out all the prisoners|debtors|inmates|captives|dogs|cats|goats',0,1);
add(out,'release',letV+' '+det+' goats|horses|sheep|chickens out',0,3);
add(out,'finish','meeting|session|lecture finally|eventually|just '+letV+' out',2,3,['@det','@poss','@obj','of']);
add(out,'finish','meeting|session|lecture '+letV+' out',1,2,['@det','@poss','@obj','of']);
out.senses.push({id:'rent',ko:'(방·집 등을) 세놓다',levelHint:'B2'});
add(out,'rent',letV+' out '+det+' attic|spare|guest room',0,1);
add(out,'reveal',letV+' '+det+' secret|news out',0,3);
function passive(e:LexEntry,sense:string,subjects:string,verb:string){
 for(const aux of ['was|were|is|are','had|has|have been']){
  const i=tokens(aux).length+1;
  add(e,sense,subjects+' '+aux+' '+verb,i,i+1,['of','@det','@obj','@poss']);
 }
}
passive(out,'release','dog|dogs|cat|cats|goats|prisoners|inmates','let out');
passive(out,'widen','lining|waistband|seams|trousers|skirt','let out');
passive(out,'rent','flat|apartment|room|cottage|house','let out');
passive(down,'suppress','rebellion|revolt|uprising|mutiny','put down');
passive(down,'euthanize','mare|stallion|dog|cat|horse','put down');
const block=['@det','@obj','@poss','top','display','sale','fire','hold','trial','purpose','ice','stage','loan','duty','record','board','someone','another'];
function pair(sense:string,obj:string){
 add(on,sense,put+' on '+obj,0,1);
 add(on,sense,put+' '+obj+' on',0,tokens(obj).length+1,block);
}
pair('main','@ heavy|warm|thick|old wool|winter|leather coat|jacket');
pair('main',det+' heavy|warm|thick|old wool|winter|leather coat|jacket');
pair('main',det+' cracked|old|new|round|broken reading glasses');
pair('switch',det+' porch|hall|kitchen|bedroom|ceiling light|lights');
pair('stage','a|the puppet|magic|talent show');
add(on,'play',put+' on some of that|the slow|soft|old jazz|music',0,1);
add(down,'register',put+' '+det+' name|names down for',0,3);
