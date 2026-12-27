import {writeFileSync} from "node:fs";
import {connect,createAccount,campus,uid,key,now,check} from "./mongo.mjs";
async function seed(){
  check(process.env.SAMPLE_ONLY==="1"&&process.argv[2]);
  const db=await connect();
  check(!await db.collection("accounts").findOne({}));
  const roles=campus?["student","alumni","faculty","admin"]:["student","admin"];
  const users=roles.map(role=>({role,login:key().slice(0,12)+"@example.invalid",password:key().slice(0,20)}));
  writeFileSync(process.argv[2],JSON.stringify(users),{flag:"wx",mode:0o600});
  const ids={};
  for(const a of users)ids[a.role]=await createAccount(db,a.login,a.password,a.role,{first_name:"Campus",last_name:a.role,full_name:"Exam "+a.role});
  const insert=async(t,row)=>{const id=uid();await db.collection(t).insertOne({id,created_at:now(),updated_at:now(),...row});return id};
  const next=new Date(Date.now()+86400000*25).toISOString();
  if(campus){
    await db.collection("profiles").updateOne({id:ids.alumni},{$set:{current_company:"Cedar Labs",job_role:"Software Engineer",graduation_year:2023,department:"Computer Science",skills:["Java","React"]}});
    await insert("events",{title:"Engineering career roundtable",description:"Bring a project for peer review.",event_date:next,created_by:ids.faculty,location:"Seminar hall",is_active:true});
    await insert("jobs",{title:"Graduate developer",company:"Cedar Labs",description:"Build web applications.",application_deadline:next,location:"Hyderabad",posted_by:ids.alumni,is_active:true});
  }else{
    const exam_id=await insert("exams",{created_by:ids.admin,title:"Data structures",subject:"Computer Science",status:"published",max_attempts:3,duration_minutes:20,passing_percentage:50,total_marks:5,start_at:now(),end_at:next});
    const question_id=await insert("questions",{exam_id,question_text:"Which structure uses FIFO?",question_type:"mcq",order_index:1,marks:5});
    for(const [order_index,option_text] of ["Stack","Queue","Tree","Heap"].entries())await insert("question_options",{question_id,option_text,order_index,is_correct:option_text==="Queue"});
  }
  await db.client.close();
}
seed().catch(()=>{console.error("Use an empty QA installation and new private output path.");process.exit(1)});
