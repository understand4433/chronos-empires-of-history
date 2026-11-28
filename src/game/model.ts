import {z} from 'zod';
export const difficultyNames=['Песочница','Лёгкая','Нормальная','Сложная','Исторический хардкор'] as const;
export const modes=['Исторический реализм','Альтернативная история','Режим режиссёра'] as const;
const n=z.number().finite(), pos=n.nonnegative(), score=n.min(0).max(100), word=z.string().min(1).max(220), id=z.string().regex(/^[a-z0-9_-]{1,80}$/);
export const options=z.object({player:id,seed:z.number().int().min(0).max(4294967295),difficulty:z.enum(difficultyNames),mode:z.enum(modes),events:z.enum(['Редкие','Обычные','Частые','Отключены']),endYear:z.number().int().min(1401).max(3000),name:z.string().trim().max(55),house:z.string().trim().max(55)});
const person=z.object({name:word,house:word,born:n.int(),died:n.int().nullable(),parent:n.int().nullable(),skill:score,diplomacy:score,health:score});
const project=z.object({kind:id,name:word,place:id,start:n.int(),months:pos.int().min(1),done:pos.int(),cost:pos.int(),paid:pos.int(),paused:z.boolean()});
const province=z.object({id,owner:id,name:word,city:word,pop:pos.int(),area:pos,infra:score,school:score,health:score,urban:score,grain:pos,culture:word,faith:word,buildings:z.array(id)});
const nation=z.object({id,name:word,form:word,capital:id,basePop:pos.positive(),baseRevenue:pos,baseCost:pos,cash:pos.int(),debt:pos.int(),reserve:pos.int(),tax:n.min(.5).max(1.6),economy:pos,power:pos,stability:score,trade:score,defence:score,authority:score,prices:pos,tech:z.array(id),knowledge:pos,ruler:pos.int(),people:z.array(person).min(1),heir:pos.int().nullable(),projects:z.array(project),defaultAt:n.int(),production:pos,demand:pos,migration:n.int()});
export const ledger=z.object({open:n,income:pos,expense:pos,loans:pos,repaid:pos,other:n,close:n,tax:pos,customs:pos,assets:pos,admin:pos,social:pos,education:pos,works:pos,interest:pos,investment:pos});
const metric=z.object({at:n.int(),pop:pos,area:pos,cash:pos,debt:pos,economy:pos,perCapita:pos,literacy:score,life:pos,stability:score,power:pos,science:pos});
const report=z.object({from:n.int(),to:n.int(),actor:id,lines:z.array(z.tuple([word,z.string().max(3200)])),balance:ledger});
export const schema=z.object({version:z.literal(1),id,rev:pos.int(),opts:options,at:pos.int(),rng:n.int(),countries:z.record(id,nation),provinces:z.record(id,province),journal:z.array(z.object({at:n.int(),actor:id,text:z.string().max(700)})),reports:z.array(report),history:z.record(id,z.array(metric)),annual:z.record(id,z.record(z.string().regex(/^\d{4}$/),ledger)),treaties:z.array(z.object({a:id,b:id,kind:z.enum(['Торговля','Союз','Ненападение']),at:n.int()})),relations:z.record(z.string().regex(/^[a-z]+:[a-z]+$/),n.min(-100).max(100)),wars:z.array(z.object({a:id,b:id,start:n.int(),claim:id,score:n})),pending:z.object({kind:z.enum(['harvest','succession','default','peace','discovery','petition']),title:word,body:word,target:id.optional()}).nullable(),remaining:pos.int(),lastSigned:z.record(id,n.int())});
export type World=z.infer<typeof schema>;
export type Country=World['countries'][string];
export type Province=World['provinces'][string];
export type Ledger=z.infer<typeof ledger>;
export type Metric=z.infer<typeof metric>;
export type Options=z.infer<typeof options>;
export const command=z.discriminatedUnion('type',[
 z.object({type:z.literal('turn'),months:n.int().min(1).max(1200)}),
 z.object({type:z.literal('decrees'),ids:z.array(id).min(1).max(12),place:id.optional()}),
 z.object({type:z.literal('diplomacy'),target:id,action:z.enum(['Посольство','Торговля','Союз','Ненападение','Спор о границе','Мир'])}),
 z.object({type:z.literal('event'),choice:z.union([z.literal(0),z.literal(1)])}),
 z.object({type:z.literal('project'),index:pos.int(),action:z.enum(['pause','cancel','expand'])}),
 z.object({type:z.literal('custom'),name:word,kind:id,place:id}),
 z.object({type:z.literal('city'),place:id,name:word,action:z.enum(['rename','capital','found'])}),
 z.object({type:z.literal('government'),form:z.enum(['Республика','Торговая республика','Сословная монархия','Империя','Федерация']),name:word}),
 z.object({type:z.literal('director'),event:z.enum(['Расцвет','Неурожай','Кризис власти','Независимость провинции'])}),
 z.object({type:z.literal('switch'),target:id}),z.object({type:z.literal('extend'),year:n.int().max(3000)}),
 z.object({type:z.literal('heir'),action:z.enum(['Учить наследника','Отречение'])})
]);
export type Command=z.infer<typeof command>;

