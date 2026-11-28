import list from '../../data/scenario.json' with {type:'json'};
import type {World,Country} from './model.ts';
export const scenario=list;
export const defs=Object.fromEntries(list.map(c=>[c.id,c]));
export const allPlaces=Object.fromEntries(list.flatMap(c=>c.provinces.map(p=>[p.id,p])));
export const start=1400*12+2;
export const date=(at:number)=>['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'][at%12]+' '+Math.floor(at/12);
export const fmt=(x:number,d=0)=>x.toLocaleString('ru-RU',{maximumFractionDigits:d});
export const clamp=(v:number,lo=0,hi=100)=>Math.min(hi,Math.max(lo,v));
export const lands=(w:World,id:string)=>Object.values(w.provinces).filter(p=>p.owner===id);
export const pop=(w:World,id:string)=>lands(w,id).reduce((s,p)=>s+p.pop,0);
export const pair=(a:string,b:string)=>[a,b].sort().join(':');
export const relation=(w:World,a:string,b:string)=>w.relations[pair(a,b)]??0;
export const terms=[1,3,6,12,36,60,120,240,360,600,1200];
export interface Decree {id:string;name:string;group:string;cost:number;months:number;effect:string;risk:string;support:string;requires?:string;year?:number}
export const catalog:Decree[]=[
 {id:'school',name:'Учредить городскую школу',group:'Образование',cost:1250,months:14,effect:'Грамотность провинции +3 п. п., постоянный рост обучения.',risk:'Расходы на содержание.',support:'Духовенство и горожане'},
 {id:'road',name:'Проложить торговый тракт',group:'Строительство',cost:1800,months:18,effect:'Инфраструктура +9, торговый потенциал +2.',risk:'Задержки при нехватке рабочих.',support:'Купцы и землевладельцы'},
 {id:'clinic',name:'Открыть лечебный двор',group:'Социальная политика',cost:1100,months:12,effect:'Здоровье провинции +8, ниже смертность.',risk:'Постоянные социальные расходы.',support:'Духовенство и ремесленники'},
 {id:'granary',name:'Построить житницу',group:'Строительство',cost:950,months:9,effect:'Запас зерна и устойчивость к неурожаю.',risk:'Строительство занимает работников.',support:'Крестьяне'},
 {id:'port',name:'Расширить торговое подворье',group:'Торговля',cost:2300,months:24,effect:'Торговый потенциал +6, растут таможенные доходы.',risk:'Доход зависит от объёма торговли.',support:'Купеческие гильдии'},
 {id:'watch',name:'Укрепить городские стены',group:'Оборона',cost:1650,months:16,effect:'Оборонный потенциал +7.',risk:'Содержание стен требует средств.',support:'Городской совет'},
 {id:'academy',name:'Основать академию',group:'Национальные проекты',cost:5400,months:48,effect:'Грамотность +7, накопление знаний ускоряется.',risk:'Требуются школа и длительное финансирование.',support:'Учёные и духовенство',requires:'school'},
 {id:'survey',name:'Составить земельный кадастр',group:'Наука',cost:1450,months:20,effect:'Открытие «Землемерие», экономический индекс +2.',risk:'Нужен запас научных знаний.',support:'Землевладельцы'},
 {id:'press',name:'Освоить книгопечатание',group:'Наука',cost:2800,months:30,effect:'Открытие «Книгопечатание», рост грамотности.',risk:'Требуются землемерие и научные знания.',support:'Учёные и купцы',requires:'survey',year:1440},
 {id:'mechanics',name:'Развить прикладную механику',group:'Наука',cost:4200,months:36,effect:'Открытие «Механика», прирост производительности.',risk:'Требуется книгопечатание.',support:'Мастера и учёные',requires:'press',year:1500},
 {id:'taxup',name:'Повысить ставку сборов',group:'Бюджет',cost:0,months:0,effect:'Ставка +10 п. п., стабильность −3.',risk:'Высокие сборы замедляют рост.',support:'Казначейство'},
 {id:'taxdown',name:'Снизить ставку сборов',group:'Бюджет',cost:0,months:0,effect:'Ставка −10 п. п., стабильность +3.',risk:'Меньше поступлений в казну.',support:'Купцы и горожане'},
 {id:'repay',name:'Погасить часть долга',group:'Бюджет',cost:0,months:0,effect:'До 1 000 ₽ из казны на погашение основного долга.',risk:'Сокращение свободных средств.',support:'Кредиторы'},
 {id:'reserve',name:'Пополнить резерв',group:'Бюджет',cost:1000,months:0,effect:'Перевести 1 000 ₽ в государственный резерв.',risk:'Средства исключаются из оборотной казны.',support:'Казначейство'},
 {id:'release',name:'Открыть резерв',group:'Бюджет',cost:0,months:0,effect:'Вернуть до 1 000 ₽ из резерва в казну.',risk:'Уменьшение запаса на кризис.',support:'Городской совет'}
];
export const byId=Object.fromEntries(catalog.map(d=>[d.id,d]));
export const techNames:Record<string,string>={survey:'Землемерие',press:'Книгопечатание',mechanics:'Механика'};
export function restriction(w:World,c:Country,id:string,place:string){
 const d=byId[id],p=w.provinces[place];
 if(!d||!p||p.owner!==c.id)return 'Выберите свою провинцию';
 if(w.lastSigned[id]===w.at && c.id===w.opts.player)return 'Уже подписан в этом месяце';
 if(d.requires&&!(c.tech.includes(d.requires)||p.buildings.includes(d.requires)))return 'Требуется: '+byId[d.requires].name;
 if(d.year&&w.at/12<d.year-(w.opts.mode==='Альтернативная история'?25:0))return 'Доступно с '+(d.year-(w.opts.mode==='Альтернативная история'?25:0))+' года';
 if(c.projects.some(t=>t.kind===id&&(t.place===place||techNames[id])))return 'Уже выполняется';
 if(techNames[id]&&(c.tech.includes(id)||c.knowledge<8))return c.tech.includes(id)?'Уже открыто':'Требуется 8 единиц знаний';
 if(p.buildings.includes(id))return 'Уже построено';
 if(id==='repay'&&!c.debt)return 'Долг погашен';
 if(id==='release'&&!c.reserve)return 'Резерв пуст';
 if(id==='taxup'&&c.tax>=1.59||id==='taxdown'&&c.tax<=.51)return 'Предел ставки';
 return '';
}

