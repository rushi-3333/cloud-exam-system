import http from "node:http";
import handler from "../api/data.mjs";
http.createServer(async(req,res)=>{
  res.status=n=>{res.statusCode=n;return res};
  res.json=obj=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(obj))};
  try {
    let body="";
    for await(const chunk of req){body+=chunk;if(body.length>100000)throw Error()}
    req.body=JSON.parse(body);await handler(req,res);
  }catch{res.status(400).json({error:{message:"Bad request"}})}
}).listen(Number(process.env.PORT||3105),"127.0.0.1");
