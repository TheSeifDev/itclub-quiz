// Run once with: bun scripts/seed.ts questions.json
import { neonExecute } from "../src/lib/neon.server";
import { z } from 'zod';
const schema=z.array(z.object({name:z.string().min(1).max(80),questions:z.array(z.object({text:z.string().min(1).max(1000),options:z.array(z.string().min(1).max(300)).length(4),correct_index:z.number().int().min(0).max(3)})).length(10)})).length(6);
const file=process.argv[2]??'questions.json';
const companies=schema.parse(await Bun.file(file).json());
const connection=process.env['DATABASE_URL'];
if(!connection) throw new Error('Set DATABASE_URL');
const queries=companies.flatMap(c=>[{query:'insert into companies(name) values($1) on conflict(name) do nothing',params:[c.name]},...c.questions.map((q,i)=>({query:'insert into questions(company_id,text,options,correct_index,position) select id,$2,$3::jsonb,$4,$5 from companies where name=$1 on conflict(company_id,position) do nothing',params:[c.name,q.text,JSON.stringify(q.options),q.correct_index,i+1]}))]);
await neonExecute(queries);
console.log('Seed completed. Existing questions are preserved.');
