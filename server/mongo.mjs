import {ensurePracticeExam} from "./practice.mjs";
import {MongoClient} from "mongodb";
import {randomBytes, randomUUID, scrypt, timingSafeEqual, createHash} from "node:crypto";
import {promisify} from "node:util";
export const name = "rushi_cloud_exam";
export const campus = name === "rushi_alunite";
const hash = promisify(scrypt);
export const uid = () => randomUUID();
export const now = () => new Date().toISOString();
export const key = () => randomBytes(24).toString('hex');
export const digest = v => createHash("sha256").update(v).digest("hex");
export function check(ok, status=400, message="Invalid request"){
  if(!ok) throw Object.assign(new Error(message),{status});
}
export async function passwordHash(value,salt=key()){
  check(typeof value==="string" && value.length>=10 && value.length<=128,400,"Use 10–128 characters for your password.");
  return {salt, passwordHash:(await hash(value,salt,64,{N:32768,maxmem:67108864})).toString("hex")};
}
// In a seeded installation the original collections remain private to fixture
// accounts. Public accounts, sessions and application data use a separate set.
const separate = process.env.SAMPLE_ONLY === "1";
function publicStore(db) {
  if (!separate) return db;
  return {collection: name => db.collection("members_" + name)};
}
export async function storeForRequest(db, req, q) {
  if (!separate) return db;
  if (q.action === "register" || q.action === "login") {
    const email = String(q.email || "").trim().toLowerCase();
    const sample = await db.collection("accounts").findOne({email}, {projection:{_id:1}});
    if (q.action === "register") check(!sample,409,"Email already registered. Please sign in.");
    if (sample) return db;
  } else if (await identify(db,req)) {
    return db;
  }
  return publicStore(db);
}
let connection;
export async function connect(){
  const uri=process.env.MONGO_URI;
  if(!uri || new URL(uri).pathname!=="/"+name) throw Error("Choose the dedicated database");
  connection ??= open(uri).catch(err=>{connection=null;throw err});
  return connection;
}
async function open(uri){
  const client=await new MongoClient(uri,{maxPoolSize:8,serverSelectionTimeoutMS:6000}).connect();
  const db=client.db(name);
  try {
    const indexes=[
      ["accounts",{email:1}], ["sessions",{expires:1},{expireAfterSeconds:0}],
      ["sessions",{token:1}],["profiles",{id:1}],["throttle",{expires:1},{expireAfterSeconds:0}],
      ...(campus?[["events",{event_date:1},{unique:false}],["jobs",{posted_by:1},{unique:false}]]:
      [["answers",{attempt_id:1,question_id:1}],["results",{attempt_id:1}],
      ["exam_attempts",{student_id:1,exam_id:1,number:1}],["questions",{exam_id:1},{unique:false}]])
    ];
    for(const store of (separate ? [db,publicStore(db)] : [db])){
      await Promise.all(indexes.map(([table,fields,opts])=>store.collection(table).createIndex(fields,opts??{unique:true})));
    }
    return db;
  } catch(e){await client.close();throw e}
}
export async function createAccount(db,email,password,role,details){
  const id=uid(), created_at=now();
  const profile={id,role,created_at,updated_at:created_at,...(campus?{email,first_name:String(details.first_name||"").slice(0,60),last_name:String(details.last_name||"").slice(0,60)}:{full_name:String(details.full_name||"").slice(0,100)})};
  check(campus?profile.first_name.trim():profile.full_name.trim());
  await db.collection("accounts").insertOne({id,email,...await passwordHash(password)});
  try{await db.collection("profiles").insertOne(profile)}
  catch(e){await db.collection("accounts").deleteOne({id});throw e}
  return id;
}
export async function identify(db,req){
  const raw=req.headers.cookie?.match(/(?:^|; *)sid=([a-f0-9]{48})(?:;|$)/)?.[1];
  if(!raw)return;
  const session=await db.collection("sessions").findOne({token:digest(raw),expires:{$gt:new Date()}});
  if(!session)return;
  const profile=await db.collection("profiles").findOne({id:session.id});
  if(profile)return {...profile,token:session.token};
}
export async function auth(db,q,u,res){
  const cookie=raw=>res.setHeader("Set-Cookie","sid="+raw+"; HttpOnly; Path=/; SameSite=Lax; Max-Age="+(raw?28800:0)+(process.env.VERCEL||process.env.NODE_ENV==="production"?"; Secure":""));
  if(q.action==="logout"){
    if(u) await db.collection("sessions").deleteOne({token:u.token});
    cookie("");return {session:null};
  }
  if(q.action==="login"||q.action==="register"){
    const email=String(q.email||"").trim().toLowerCase();
    check(email.length<255 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
    const bucket=digest(email+Math.floor(Date.now()/600000));
    const n=await db.collection("throttle").findOneAndUpdate({_id:bucket},{$inc:{n:1},$setOnInsert:{expires:new Date(Date.now()+600000)}},{upsert:true,returnDocument:"after"});
    check(n.n<=20,429,"Please wait before trying again.");
    if(q.action==="register"){
      check(process.env.REGISTRATION_CLOSED!=="1",403,"Registration is temporarily unavailable.");
      check(typeof q.email==="string" && email.length<=254,400,"Enter a valid email address.");
      check(typeof q.password==="string" && q.password.trim().length>=10 && q.password.length<=128,400,"Use a password with 10 to 128 characters.");
      const data=q.options?.data||{};
      const role=campus?data.role:"student";
      const names = campus ? [data.first_name,data.last_name] : [data.full_name];
      check(names.every(v=>typeof v==="string" && v.trim()),400,"Please enter your full name.");
      check(!data.role || data.role===role,403,"This role cannot be registered.");
      check(!await db.collection("accounts").findOne({email},{projection:{_id:1}}),409,"Email already registered. Please sign in.");
      check(["student","alumni"].includes(role),403,"Choose a student or alumni account.");
      if (separate) await ensurePracticeExam(db);
      await createAccount(db,email,q.password,role,data);
      return {session:null};
    }
    const a=await db.collection("accounts").findOne({email});
    const computed=await passwordHash(q.password,a?.salt);
    check(a&&timingSafeEqual(Buffer.from(computed.passwordHash),Buffer.from(a.passwordHash)),401,"Invalid email or password.");
    const raw=key();
    await db.collection("sessions").insertOne({token:digest(raw),id:a.id,expires:new Date(Date.now()+28800000)});
    cookie(raw);u={id:a.id};
  }
  if(!u)return {session:null};
  const a=await db.collection("accounts").findOne({id:u.id});
  return {session:{user:{id:u.id,email:a.email}}};
}
