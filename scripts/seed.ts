// Run once with: bun scripts/seed.ts questions.json
import { z } from 'zod';
const schema=z.array(z.object({name:z.string().min(1).max(80),questions:z.array(z.object({text:z.string().min(1).max(1000),options:z.array(z.string().min(1).max(300)).length(4),correct_index:z.number().int().min(0).max(3)})).length(10)})).length(6);
const file=process.argv[2]??'questions.json';
const companies=schema.parse(await Bun.file(file).json());
const key=process.env['LOVABLE_API_KEY']; const connection=process.env['NEON_API_KEY'];
if(!key||!connection) throw new Error('Set LOVABLE_API_KEY and NEON_API_KEY');
const queries=companies.flatMap(c=>[{query:'insert into companies(name) values($1) on conflict(name) do nothing',params:[c.name]},...c.questions.map((q,i)=>({query:'insert into questions(company_id,text,options,correct_index,position) select id,$2,$3::jsonb,$4,$5 from companies where name=$1 on conflict(company_id,position) do nothing',params:[c.name,q.text,JSON.stringify(q.options),q.correct_index,i+1]}))]);
const response=await fetch('https://connector-gateway.lovable.dev/neon/sql',{method:'POST',headers:{Authorization:`Bearer ${key}`,'X-Connection-Api-Key':connection,'Content-Type':'application/json'},body:JSON.stringify({queries})});
if(!response.ok) throw new Error(`Seed failed (${response.status})`);
console.log('Seed completed. Existing questions are preserved.');
