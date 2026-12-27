import {check,now,uid} from "./mongo.mjs";
export async function domain(ctx){
  const {db,t,u,admin,where,write,op,rows,q}=ctx;
  const col=k=>db.collection(k);
  const one=(k,id)=>{check(typeof id==="string");return col(k).findOne({id},{projection:{_id:0}})};
  const attempt=async id=>{
    const a=await one("exam_attempts",id);
    check(a&&(admin||a.student_id===u.id),403);return a;
  };
  const active=async exam_id=>{
    check(typeof exam_id==="string");
    const a=await col("exam_attempts").findOne({exam_id,student_id:u.id,status:"in_progress"});
    check(a&&a.server_deadline_at>now(),403,"Start an active attempt first.");
  };
  if(q.action==="rpc"){
    const args=q.args||{};
    if(q.name==="get_options_for_student"){
      const question=await one("questions",args.p_question_id);check(question);
      await active(question.exam_id);
      return col("question_options").find({question_id:question.id},{projection:{_id:0,is_correct:0}}).sort({order_index:1}).toArray();
    }
    check(["submit-exam","get_result_breakdown"].includes(q.name));
    const a=await attempt(args.attempt_id??args.p_attempt_id);
    const exam=await one("exams",a.exam_id);
    const previous=await col("results").findOne({attempt_id:a.id},{projection:{_id:0}});
    if(q.name==="get_result_breakdown")check(previous,403);
    if(q.name==="submit-exam"&&previous)return previous;
    const questions=await col("questions").find({exam_id:a.exam_id}).sort({order_index:1}).toArray();
    const breakdown=[];
    for(const x of questions){
      const answer=await col("answers").findOne({attempt_id:a.id,question_id:x.id});
      const choices=await col("question_options").find({question_id:x.id}).toArray();
      const right=choices.find(c=>c.is_correct), selected=choices.find(c=>c.id===answer?.selected_option_id);
      check(right&&Number(x.marks)>0,409,"Question configuration is incomplete.");
      breakdown.push({question_id:x.id,question_text:x.question_text,order_index:x.order_index,marks:Number(x.marks),
        selected_option_id:selected?.id??null,selected_option_text:selected?.option_text??null,
        correct_option_id:right.id,correct_option_text:right.option_text,is_correct:right.id===selected?.id});
    }
    if(q.name==="get_result_breakdown")return breakdown;
    const sum=xs=>xs.reduce((n,x)=>n+x.marks,0);
    const total_marks=sum(breakdown),correct=breakdown.filter(x=>x.is_correct);
    check(total_marks>0);
    const marks_obtained=sum(correct),percentage=Number((100*marks_obtained/total_marks).toFixed(2));
    const unanswered_count=breakdown.filter(x=>!x.selected_option_id).length;
    const result={id:uid(),attempt_id:a.id,student_id:a.student_id,total_marks,marks_obtained,percentage,
      correct_count:correct.length,unanswered_count,wrong_count:questions.length-correct.length-unanswered_count,
      pass_status:percentage>=exam.passing_percentage?"pass":"fail",created_at:now()};
    const change=await col("exam_attempts").updateOne({id:a.id,status:"in_progress"},{$set:{status:now()>=a.server_deadline_at?"auto_submitted":"submitted",submitted_at:now()}});
    check(change.modifiedCount,409);
    try{await col("results").insertOne(result)}catch(e){
      await col("exam_attempts").updateOne({id:a.id},{$set:{status:"in_progress",submitted_at:null}});throw e;
    }
    return result;
  }
  if(["exams","questions","question_options"].includes(t)){
    if(!admin){
      check(!write&&t!=="question_options",403);
      if(t==="exams")where.status="published";else await active(where.exam_id);
    }
    if(write){
      for(const r of rows){
        if(t==="exams"){
          r.created_by=u.id;
          if(op==="insert"){r.status="draft";r.max_attempts??=1;r.passing_percentage??=50}
          if("duration_minutes" in r)check(Number(r.duration_minutes)>0);
          if(r.status)check(["draft","published","closed"].includes(r.status));
        }
        if(t==="questions"&&op==="insert"){check(await one("exams",r.exam_id));r.question_type="mcq";check(Number(r.marks)>0)}
        if(t==="question_options"&&op==="insert")check(await one("questions",r.question_id));
      }
    }
    if(t==="questions"&&admin)ctx.enrich=async x=>({...x,question_options:await col("question_options").find({question_id:x.id},{projection:{_id:0}}).sort({order_index:1}).toArray()});
    return;
  }
  if(t==="notifications"){where.user_id=u.id;if(write){check(op==="update",403);rows[0]={read_at:now()}}return}
  if(t==="profiles"){check(!write,403);if(!admin)where.id=u.id;return}
  if(t==="audit_logs"){check(admin&&!write,403);ctx.enrich=async r=>({...r,profiles:await one("profiles",r.user_id)});return}
  if(t==="exam_attempts"){
    if(!admin)where.student_id=u.id;
    if(write){
      check(op==="insert"&&rows.length===1&&!admin,403);
      const e=await one("exams",rows[0].exam_id);
      check(e?.status==="published"&&e.start_at<=now()&&now()<e.end_at,403,"Exam is outside its scheduled window.");
      const base={student_id:u.id,exam_id:e.id};
      const number=1+await col(t).countDocuments(base);
      check(number<=e.max_attempts&&!await col(t).findOne({...base,status:"in_progress"}),409,"Attempt limit reached.");
      rows[0]={...base,number,started_at:now(),status:"in_progress",submitted_at:null,
        server_deadline_at:new Date(Math.min(Date.now()+60000*e.duration_minutes,Date.parse(e.end_at))).toISOString()};
    }else if(admin)ctx.enrich=async a=>({...a,profiles:await one("profiles",a.student_id),exams:await one("exams",a.exam_id),proctoring_events:[{count:await col("proctoring_events").countDocuments({attempt_id:a.id})}]});
    return;
  }
  if(t==="results"){
    check(!write,403);if(!admin)where.student_id=u.id;
    ctx.enrich=async r=>{
      const a=await attempt(r.attempt_id);
      return {...r,exam_attempts:{...a,profiles:await one("profiles",a.student_id),exams:await one("exams",a.exam_id)}};
    };return;
  }
  if(t==="answers"||t==="proctoring_events"){
    const row=rows[0],a=await attempt(write?row?.attempt_id:where.attempt_id);
    if(!write)return;
    check(rows.length===1&&a.student_id===u.id&&a.status==="in_progress"&&a.server_deadline_at>now(),403);
    if(t==="proctoring_events"){check(op==="insert");return}
    check(op==="upsert");
    const x=await one("questions",row.question_id);
    check(x&&x.exam_id===a.exam_id);
    if(row.selected_option_id!==null)check((await one("question_options",row.selected_option_id))?.question_id===x.id);
    await col(t).updateOne({attempt_id:a.id,question_id:x.id},{$set:{selected_option_id:row.selected_option_id,marked_for_review:!!row.marked_for_review},$setOnInsert:{id:uid()}},{upsert:true});
    return [];
  }
  check(false,403);
}
