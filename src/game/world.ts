import {options,difficultyNames} from './model.ts';
import type {World,Country,Options,Metric,Ledger} from './model.ts';
import {scenario,start,lands,clamp,defs,fmt} from './catalog.ts';
export function random(w:World){w.rng=(Math.imul(w.rng,1664525)+1013904223)>>>0;return w.rng/4294967296}
export function log(w:World,actor:string,text:string){w.journal.push({actor,text,at:w.at})}
export function emptyLedger(open:number):Ledger{return {open,income:0,expense:0,loans:0,repaid:0,other:0,close:open,tax:0,customs:0,assets:0,admin:0,social:0,education:0,works:0,interest:0,investment:0}}
export function merge(to:Ledger,l:Ledger){for(const key of Object.keys(l) as (keyof Ledger)[])if(key!=='open'&&key!=='close')to[key]+=l[key];to.close=l.close}
export function settle(w:World,c:Country,l:Ledger){
 l.income=l.tax+l.customs+l.assets;l.expense=l.admin+l.social+l.education+l.works+l.interest+l.investment;
 const balance=l.open+l.income-l.expense-l.repaid+l.other;
 l.loans=Math.max(0,-balance);l.close=balance+l.loans;c.cash=l.close;c.debt+=l.loans-l.repaid;
 const year=String(Math.floor(w.at/12)),book=w.annual[c.id];merge(book[year]??=emptyLedger(l.open),l);
}
export function plan(w:World,c:Country){
 const ps=lands(w,c.id),pop=ps.reduce((t,p)=>t+p.pop,0),ratio=pop/c.basePop;
 const treaties=w.treaties.filter(t=>t.kind==='Торговля'&&(t.a===c.id||t.b===c.id)).length;
 const base=c.baseRevenue*ratio*c.economy/100*c.prices;
 const hardship=[.91,.96,1,1.07,1.15][difficultyNames.indexOf(w.opts.difficulty)];
 const cost=(c.baseCost-(defs[c.id].id==='nov'?105:Math.round(c.baseRevenue*.16*.05)))*ratio*c.prices*hardship;
 const buildings=ps.reduce((s,p)=>s+p.buildings.length,0);
 const l=emptyLedger(c.cash);l.tax=Math.round(base*.65*c.tax);l.customs=Math.round(base*.23*(.5+c.trade/(2*(c.id==='nov'?84:62)))*(1+.06*treaties));l.assets=Math.round(base*.12);
 l.social=Math.round(cost*.14);l.education=Math.round(cost*.08+buildings*14);l.works=Math.round(cost*.19+buildings*25);
 l.admin=Math.round(cost)-Math.round(cost*.14)-Math.round(cost*.08)-Math.round(cost*.19)+w.wars.filter(a=>a.a===c.id||a.b===c.id).length*Math.round(base*.22);
 l.interest=Math.round(c.debt*.05);l.investment=c.projects.filter(p=>!p.paused).reduce((s,p)=>s+Math.min(p.cost-p.paid,Math.ceil(p.cost/p.months)*12),0);
 l.income=l.tax+l.customs+l.assets;l.expense=l.admin+l.social+l.education+l.works+l.interest+l.investment;return l;
}
export function metric(w:World,c:Country):Metric{
 const ps=lands(w,c.id),pop=ps.reduce((s,p)=>s+p.pop,0),mean=(k:'school'|'health')=>ps.reduce((s,p)=>s+p[k]*p.pop,0)/Math.max(1,pop);
 return {at:w.at,pop,area:ps.reduce((s,p)=>s+p.area,0),cash:c.cash,debt:c.debt,economy:c.economy,perCapita:c.baseRevenue*8*c.economy/100/c.basePop,literacy:mean('school'),life:20+mean('health')*.5,stability:c.stability,power:c.power,science:c.tech.length};
}
export function checkpoint(w:World){for(const c of Object.values(w.countries)){const h=w.history[c.id],m=metric(w,c);if(h.at(-1)?.at===w.at)h[h.length-1]=m;else h.push(m)}}
export const basic:Options={player:'nov',name:'',house:'',seed:14000301,difficulty:'Нормальная',mode:'Исторический реализм',events:'Обычные',endYear:2026};
export function create(input:Options,identifier:string):World{
 const opts=options.parse(input);if(!defs[opts.player])throw Error('Неизвестная держава');
 const w:World={version:1,id:identifier,rev:0,opts,at:start,rng:opts.seed,countries:{},provinces:{},annual:{},history:{},relations:{},treaties:[],wars:[],journal:[],reports:[],pending:null,remaining:0,lastSigned:{}};
 for(const d of scenario){
 const nov=d.id==='nov',rev=nov?12400:Math.round(11100*(d.pop/320000)**.76),house=d.id===opts.player&&opts.house||d.house;
 const born=start-(nov?44:32+Math.floor(random(w)*18))*12;
 const person=(name:string,born:number,parent:number|null)=>({name,born,parent,house,died:null,skill:Math.round(48+random(w)*35),diplomacy:Math.round(40+random(w)*43),health:82});
 const c:Country={id:d.id,name:d.name,form:d.form,capital:d.provinces[0].id,basePop:d.pop,baseRevenue:rev,baseCost:nov?10800:Math.round(rev*.87),cash:nov?18500:Math.round(rev*1.4),debt:nov?2100:Math.round(rev*.16),reserve:0,tax:1,economy:100,power:nov?92:Math.round(85*(d.pop/320000)**.22),stability:68,trade:nov?84:62,defence:nov?46:53,authority:64,prices:1,tech:[],knowledge:8,ruler:0,people:[person(d.id===opts.player&&opts.name||d.ruler,born,null),person(successorName(w,d.id),born+25*12,0)],heir:1,projects:[],defaultAt:-10000,production:100,demand:100,migration:0};
 w.countries[d.id]=c;w.history[d.id]=[];w.annual[d.id]={};
 let left=d.pop;
 d.provinces.forEach((p,i)=>{const pop=i===d.provinces.length-1?left:Math.round(d.pop*(d.provinces.length-i)/(d.provinces.length*(d.provinces.length+1)/2));left-=pop;
 w.provinces[p.id]={id:p.id,name:p.name,owner:d.id,city:p.city,pop,area:d.area/d.provinces.length,infra:35,school:11.5,health:25,urban:12,grain:80,culture:d.culture,faith:d.faith,buildings:[]};});
 }
 for(const [a,b] of [['den','nor'],['den','swe'],['nor','swe'],['pol','lit']])w.treaties.push({a,b,kind:'Союз',at:start});
 log(w,opts.player,'Открыта государственная летопись. '+w.countries[opts.player].name+' начинает кампанию.');checkpoint(w);return w;
}
function successorName(w:World,id:string){
 const choices=({nov:['Фёдор','Онисим','Михаил','Андрей'],mos:['Иван','Василий','Юрий'],hor:['Тимур','Улуг','Ахмед'],ott:['Мехмед','Мурад','Сулейман'],eng:['Генрих','Эдуард','Ричард'],fra:['Людовик','Карл','Филипп'],byz:['Иоанн','Мануил','Константин'],swe:['Эрик','Карл','Олаф'],den:['Кристиан','Эрик','Олуф'],nor:['Хокон','Олаф','Эрик'],pol:['Ян','Казимир','Владислав'],lit:['Казимир','Александр','Сигизмунд'],hre:['Фридрих','Альбрехт','Карл'],liv:['Конрад','Готфрид','Отто']} as Record<string,string[]>)[id]??['Иван','Юрий','Фёдор'];
 return choices[Math.floor(random(w)*choices.length)];
}
export function succession(w:World,c:Country,abdicate=false){
 const old=c.people[c.ruler];if(!abdicate)old.died=w.at;
 const republican=c.form.includes('еспублика');
 if(republican||c.heir===null){
 c.people.push({name:successorName(w,c.id),house:republican?(random(w)<.55?old.house:'Дом '+successorName(w,c.id)):old.house,born:w.at-(30+Math.floor(random(w)*18))*12,died:null,parent:null,health:87,skill:Math.round(40+random(w)*45),diplomacy:Math.round(38+random(w)*46)});c.ruler=c.people.length-1;
 }else c.ruler=c.heir;
 const ruler=c.people[c.ruler];c.heir=null;
 log(w,c.id,(abdicate?'Отречение. ': 'Скончался правитель '+old.name+'. ')+(republican?'Вече избрало: ':'Власть принимает: ')+ruler.name+' · '+ruler.house+'.');
 c.authority=clamp(40+ruler.skill*.3);if(!republican&&w.at-ruler.born<16*12)log(w,c.id,'Учреждено регентство до совершеннолетия наследника.');
}
export function characters(w:World,c:Country){
 const ruler=c.people[c.ruler],age=(w.at-ruler.born)/12;
 if(c.heir===null&&age>20&&random(w)<.018){c.people.push({name:successorName(w,c.id),house:ruler.house,born:w.at,died:null,parent:c.ruler,health:95,skill:Math.round(35+random(w)*40),diplomacy:Math.round(35+random(w)*45)});c.heir=c.people.length-1;log(w,c.id,'В семье правителя родился ребёнок: '+c.people[c.heir].name+'.');}
 ruler.health=clamp(ruler.health-(age>48?.12:.025));
 if(age>90||age>48&&random(w)<(age-47)/12000){
 const dispute=!c.form.includes('еспублика')&&c.heir===null;succession(w,c);
 if(dispute&&c.id===w.opts.player&&!w.pending)w.pending={kind:'succession',title:'Спор о престоле',body:'Совет провозгласил правителя. Сословия требуют подтверждения его прав.'};
 }
}
export function money(w:World,c:Country,amount:number,kind:'investment'|'other'|'repaid'='investment'){
 if(amount>c.cash)throw Error('В казне недостаточно средств: требуется '+fmt(amount)+' ₽');
 const l=emptyLedger(c.cash);if(kind==='other')l.other=-amount;else l[kind]=amount;settle(w,c,l);
}

