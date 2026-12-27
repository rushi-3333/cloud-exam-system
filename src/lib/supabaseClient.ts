// Transitional type compatibility for the existing service layer. No SDK runtime.
import type { SupabaseClient, Session } from '@supabase/supabase-js'
type Input = Record<string, unknown>
type Listener = (event: string, session: Session | null) => void
const listeners = new Set<Listener>()
async function request(payload: Input) {
  try {
    const result = await fetch('/api/data', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)})
    const value = await result.json()
    if (!result.ok) throw new Error(value.error?.message || 'Request failed')
    return {error:null,...value}
  } catch(error) {
    return {error,data:null,count:null}
  }
}
class Query {
  params: Input
  filters: unknown[][]=[]
  constructor(table: string) {this.params={table,op:'select',filters:this.filters}}
  select(fields='*',options:Input={}) {Object.assign(this.params,{fields,head:options.head});return this}
  update(values:unknown){Object.assign(this.params,{op:'update',values});return this}
  insert(values:unknown){Object.assign(this.params,{op:'insert',values});return this}
  upsert(values:unknown){Object.assign(this.params,{op:'upsert',values});return this}
  delete(){this.params.op='delete';return this}
  limit(n:number){this.params.limit=n;return this}
  order(field:string,{ascending=true}={}){this.params.sort=[field,ascending?1:-1];return this}
  eq(k:string,v:unknown){this.filters.push(['eq',k,v]);return this}
  neq(k:string,v:unknown){this.filters.push(['neq',k,v]);return this}
  is(k:string,v:unknown){this.filters.push(['is',k,v]);return this}
  in(k:string,v:unknown){this.filters.push(['in',k,v]);return this}
  gte(k:string,v:unknown){this.filters.push(['gte',k,v]);return this}
  then(resolve:(v:unknown)=>void,reject:(e:unknown)=>void){return request(this.params).then(resolve,reject)}
  async maybeSingle(){const r=await request(this.params);return {...r,data:r.data?.[0]??null}}
  async single(){const r=await this.maybeSingle();return r.data||r.error?r:{...r,error:new Error("Record unavailable")}}
}
async function session(action:string,args:Input={}) {
  const r=await request({...args,action})
  const data=r.data??{session:null}
  if(!r.error && ['login','logout'].includes(action))
    listeners.forEach(fn=>fn(action==='login'?'SIGNED_IN':'SIGNED_OUT',data.session))
  return {...r,data}
}
const rpc=(name:string,args:Input)=>request({action:'rpc',name,args})
export const supabase = {
  from:(table:string)=>new Query(table),rpc,
  functions:{invoke:(name:string,{body}:{body:Input})=>rpc(name,body)},
  auth:{
    getSession:()=>session('session'),
    signInWithPassword:(values:Input)=>session('login',values),
    signUp:(values:Input)=>session('register',values),
    signOut:()=>session('logout'),
    resetPasswordForEmail:async()=>({error:new Error('Email recovery is not enabled on this installation.')}),
    onAuthStateChange:(fn:Listener)=>{listeners.add(fn);return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}}}
  }
} as unknown as SupabaseClient
