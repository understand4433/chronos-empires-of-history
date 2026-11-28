import {z} from 'zod';
import {catalog,restriction} from '../src/game/catalog.ts';
const answer=z.object({ids:z.array(z.enum(catalog.map(d=>d.id))).min(1).max(4)}).strict();
export function parseAdvice(content,allowed){let data;try{data=answer.parse(JSON.parse(content))}catch{throw Error('Советник вернул ответ неправильного формата');}
 if(new Set(data.ids).size!==data.ids.length||data.ids.some(id=>!allowed.includes(id)))throw Error('Советник предложил недоступный указ');return data.ids;}
const dictionary={school:/школ|грамот|училищ/i,academy:/академ|университет/i,clinic:/лечеб|медиц|больниц/i,road:/дорог|тракт/i,granary:/зерн|житниц/i,port:/порт|подворье/i,watch:/стен|оборон/i,survey:/кадастр|землемер/i,press:/книгопечат/i,mechanics:/механик/i,taxdown:/снизить налог|снижение налог/i,taxup:/повысить налог|увеличить налог/i,repay:/долг/i,reserve:/пополнить резерв/i,release:/открыть резерв/i};
export function localAdvice(text,allowed){const ids=Object.entries(dictionary).filter(([id,re])=>allowed.includes(id)&&re.test(text)).map(([id])=>id).slice(0,4);if(!ids.length)throw Error('Не найден доступный указ. Уточните распоряжение или выберите его в каталоге.');return ids}
export async function advise(store,w,req,request=fetch){
 const c=w.countries[w.opts.player],place=req.place||c.capital,allowed=catalog.filter(d=>!restriction(w,c,d.id,place)).map(d=>d.id);
 const text=z.string().trim().min(2).max(800).parse(req.text);
 if(req.mode==='offline')return {ids:localAdvice(text,allowed)};
 if(!['local','cloud'].includes(req.mode)||req.consent!==true)throw Error('Требуется разрешение на этот запрос');
 const endpoint=new URL(req.endpoint);
 if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash)throw Error('Проверьте адрес API');
 if(req.mode==='local'&&!(['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname)&&['http:','https:'].includes(endpoint.protocol))||req.mode==='cloud'&&endpoint.protocol!=='https:')throw Error('Для локальной модели нужен loopback, для облачной — HTTPS');
 const model=z.string().trim().min(1).max(150).parse(req.model);
 const usage=store.pref('usage',{calls:0,cloud:0,tokens:0,reservedUSD:0});
 const cloud=req.mode==='cloud';
 if(cloud){
 const cap=z.number().positive().max(1000).parse(req.cap),maxRate=z.number().positive().max(10000).parse(req.rate);
 // Reserve against a conservative upper bound in UTF-8 bytes plus output allowance.
 const ceiling=(Buffer.byteLength(text)+6000)*maxRate/1000000;
 if(usage.reservedUSD+ceiling>cap)throw Error('Достигнут заданный лимит расходов');
 usage.reservedUSD+=ceiling;usage.cloud++;
 }
 usage.calls++;store.setPref('usage',usage);
 let response;try{response=await request(endpoint.href.replace(/\/$/,'')+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json',...(req.key?{Authorization:'Bearer '+req.key}:{})},body:JSON.stringify({model,max_tokens:160,temperature:0,messages:[{role:'system',content:'Верни только JSON {"ids":["id"]}. Выбери до четырёх доступных указов по тексту. Каталог: '+JSON.stringify(catalog.filter(d=>allowed.includes(d.id)).map(d=>[d.id,d.name]))},{role:'user',content:text}]})})}catch{throw Error('Советник недоступен. Локальная кампания сохранена.');}
 if(!response.ok)throw Error('Советник вернул HTTP '+response.status);
 const payload=await response.json();const ids=parseAdvice(payload.choices?.[0]?.message?.content,allowed);
 const latest=store.pref('usage',usage);latest.tokens+=Math.max(0,Math.min(100000,Number(payload.usage?.total_tokens)||0));store.setPref('usage',latest);return {ids};
}

