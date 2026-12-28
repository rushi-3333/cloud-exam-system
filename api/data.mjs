import {storeForRequest,auth,identify,connect,check,campus,uid,now} from "../server/mongo.mjs";
import {domain} from "../server/domain.mjs";
const tables="profiles notifications audit_logs exams questions question_options answers exam_attempts results proctoring_events".split(" ");
const scalar=x=>x===null||["boolean","string","number"].includes(typeof x);
function filter(q){
  const where={};
  for(const [op,k,v] of q.filters||[]){
    if(k==='exam_attempts.student_id'||k==='profiles.role')continue;
    check(/^[a-z][a-z_0-9]*$/.test(k)&&!["prototype","constructor"].includes(k));
    if(op==="in"){check(Array.isArray(v)&&v.every(scalar));where[k]={$in:v};}
    else {check(scalar(v)&&["eq","neq","gte","is"].includes(op));where[k]=op==="neq"?{$ne:v}:op==="gte"?{$gte:v}:v;}
  }
  return where;
}
export default async function handler(req,res){
  res.setHeader("Cache-Control","private, no-store");
  try{
    check(req.method==="POST"&&req.headers["content-type"]?.startsWith("application/json"),405);
    check(!req.headers.origin||new URL(req.headers.origin).host===req.headers.host,403);
    const q=req.body;
    check(q&&JSON.stringify(q).length<=96000);
    const db=await storeForRequest(await connect(),req,q), u=await identify(db,req);
    if(["login","logout","register","session"].includes(q.action))
      return res.status(200).json({data:await auth(db,q,u,res)});
    const admin=u?.role==="admin";
    check(u||(campus&&["jobs","events"].includes(q.table)&&q.op==="select"),401,"Please sign in.");
    if(q.action==="rpc")return res.status(200).json({data:await domain({db,q,u,admin})});
    const t=q.table;
    check(tables.includes(t));
    const c=db.collection(t),where=filter(q), op=q.op;
    const write=op!=="select";
    const input=Array.isArray(q.values)?q.values:[q.values];
    check(input.length<=100);
    const rows=write&&op!=="delete"?input.map(row=>{
      check(row&&typeof row==="object"&&!Array.isArray(row));
      return Object.fromEntries(Object.entries(row).filter(([k,v])=>/^[a-z][a-z0-9_]*$/.test(k)&&
        !["id","role","created_at","updated_at","constructor","prototype"].includes(k)&&(scalar(v)||(Array.isArray(v)&&v.every(scalar)))));
    }):[];
    const ctx={db,q,u,admin,where,rows,t,op,write};
    const special=await domain(ctx);
    if(special!==undefined)return res.status(200).json({data:special});
    let result;
    if(op==="select"){
      const sort=q.sort||["created_at",-1];
      check(/^[a-z][a-z_0-9]*$/.test(sort[0])&&[1,-1].includes(sort[1]));
      if(q.head)return res.status(200).json({data:null,count:await c.countDocuments(where)});
      result=await c.find(where,{projection:{_id:0}}).sort({[sort[0]]:sort[1]}).limit(Math.min(500,Math.max(1,Number(q.limit)||500))).toArray();
      if(ctx.enrich)result=await Promise.all(result.map(ctx.enrich));
    }else if(op==="insert"){
      result=rows.map(r=>({...r,id:uid(),created_at:now(),updated_at:now()}));
      await c.insertMany(result);
    }else{
      check(typeof where.id==="string");
      if(op==="update")result=[await c.findOneAndUpdate(where,{$set:{...rows[0],updated_at:now()}},{returnDocument:"after"})];
      else if(op==="delete")result=[await c.findOneAndDelete(where)];
      else check(false);
      check(result[0],404);
    }
    if(admin&&write)await db.collection("audit_logs").insertOne({id:uid(),user_id:u.id,entity:t,entity_id:result[0]?.id,action:op,created_at:now()});
    return res.status(200).json({data:result.map(({_id,...doc})=>doc),count:result.length});
  }catch(e){
    const code=e.status|| (e.code===11000?409:503);
    res.status(code).json({error:{message:e.status?e.message:code===409?"Record already exists":"Service unavailable"}});
  }
}
