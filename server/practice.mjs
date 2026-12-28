// Publish the public practice paper only after all questions and choices exist.
// Deterministic IDs make concurrent first registrations safe.
export async function ensurePracticeExam(db) {
  const exam_id="cs-foundations-v1";
  if (await db.collection("exams").findOne({_id:exam_id})) return;
  const timestamp = new Date().toISOString();
  const add=(table,id,row)=>db.collection(table).updateOne({_id:id},{$setOnInsert:{
    id,created_at:timestamp,updated_at:timestamp,...row
  }},{upsert:true});
  const questions=[
    ["Which data structure removes the most recently added item first?",["Queue","Stack","Graph","Set"],1],
    ["Which SQL clause filters rows before grouping?",["WHERE","ORDER BY","HAVING","LIMIT"],0],
    ["What is the worst-case time complexity of binary search on a sorted array?",["O(n)","O(1)","O(log n)","O(n²)"],2]
  ];
  await Promise.all(questions.map(async ([question_text,choices,correct],index)=>{
    const question_id=exam_id+"-q"+index;
    await add("questions",question_id,{exam_id,question_text,question_type:"mcq",order_index:index,marks:1});
    await Promise.all(choices.map((option_text,order_index)=>add("question_options",question_id+"-"+order_index,{
      question_id,option_text,order_index,is_correct:order_index===correct
    })));
  }));
  await add("exams",exam_id,{title:"Computer science foundations",subject:"Computer Science",
    description:"Three practice questions on data structures, SQL and algorithms.",
    created_by:"system",status:"published",max_attempts:5,duration_minutes:10,passing_percentage:60,
    total_marks:questions.length,start_at:timestamp,end_at:"2099-12-31T23:59:59.000Z"});
}
