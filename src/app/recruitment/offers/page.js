"use client";
import {useEffect,useState} from "react";
import {createClient} from "@supabase/supabase-js";
import "./offers.css";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,db=url&&key?createClient(url,key):null;
const ref=(p)=>p+"-"+new Date().getFullYear()+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
export default function RecruitmentOffersPage(){
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[rows,setRows]=useState([]),[offers,setOffers]=useState([]),[deliveries,setDeliveries]=useState([]),[selected,setSelected]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const hr=["admin","hr"].includes(profile?.role)&&profile?.is_active;
 async function load(){if(!db)return;setBusy(true);setError("");try{
  const [a,o,n]=await Promise.all([
   db.from("recruitment_applications").select("id,application_number,stage,candidate:recruitment_candidates(id,full_name,mobile_number,whatsapp_number,email),opening:recruitment_openings(title,department,project_name)").eq("stage","selected").order("applied_at",{ascending:false}),
   db.from("offer_letters").select("*,application:recruitment_applications(application_number,candidate:recruitment_candidates(full_name,mobile_number,whatsapp_number),opening:recruitment_openings(title))").order("created_at",{ascending:false}),
   db.from("recruitment_notifications").select("id,event_type,status,idempotency_key,error_message,attempt_count,sent_at,delivered_at,payload").eq("event_type","offer_issued").order("created_at",{ascending:false})
  ]);if(a.error)throw a.error;if(o.error)throw o.error;if(n.error)throw n.error;setRows(a.data||[]);setOffers(o.data||[]);setDeliveries(n.data||[]);
 }catch(e){setError(e.message)}finally{setBusy(false)}}
 useEffect(()=>{if(!db)return;db.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=db.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe()},[]);
 useEffect(()=>{if(!session?.user)return;db.from("user_profiles").select("role,is_active").eq("user_id",session.user.id).maybeSingle().then(({data})=>setProfile(data||null))},[session?.user?.id]);
 useEffect(()=>{if(profile?.is_active)load()},[profile?.role,profile?.is_active]);
 async function createOffer(){
  if(!hr||!selected)return;setBusy(true);setError("");setNotice("");
  try{
   const app=rows.find(x=>x.id===selected);if(!app)throw new Error("Selected application was not found.");
   const {data:approval,error:ae}=await db.from("recruitment_management_approvals").select("*").eq("application_id",app.id).eq("decision","selected").order("decided_at",{ascending:false}).limit(1).maybeSingle();
   if(ae)throw ae;if(!approval)throw new Error("A management selection approval is required before an offer can be created.");
   const {data:existing,error:ee}=await db.from("offer_letters").select("id").eq("application_id",app.id).not("status","in","(withdrawn,superseded)").maybeSingle();
   if(ee)throw ee;if(existing)throw new Error("An active offer already exists for this application.");
   const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
   const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)).then(x=>Array.from(new Uint8Array(x),b=>b.toString(16).padStart(2,"0")).join(""));
   const offerNumber=ref("CC-OFR");
   const {data:offer,error:oe}=await db.from("offer_letters").insert({offer_number:offerNumber,application_id:app.id,approval_id:approval.id,status:"draft",signing_token_hash:hash,expires_at:new Date(Date.now()+7*86400000).toISOString(),issued_by:session.user.id}).select("*").single();
   if(oe)throw oe;
   const snapshot={offer_number:offerNumber,candidate_name:app.candidate?.full_name,designation:approval.approved_designation,salary:approval.approved_salary,department:approval.department||app.opening?.department,project_name:approval.project_name||app.opening?.project_name,reporting_authority:approval.reporting_authority,joining_date:approval.joining_date,probation_required:approval.probation_required,probation_months:approval.probation_months,conditions:approval.conditions,opening_title:app.opening?.title};
   const {error:ve}=await db.from("offer_letter_versions").insert({offer_id:offer.id,version_number:1,approved_terms_snapshot:snapshot,created_by:session.user.id});if(ve)throw ve;
   setNotice("Draft offer created from the latest management-approved terms. Review it before issuing.");setSelected("");await load();
  }catch(e){setError(e.message||"Offer could not be created.")}finally{setBusy(false)}
 }
 async function retryDelivery(offer){
  const delivery=deliveries.find(x=>x.payload?.offer_id===offer.id);if(!delivery)return;setBusy(true);setError("");setNotice("");
  try{const {data,error:e}=await db.functions.invoke("send-recruitment-offer",{body:{idempotencyKey:delivery.idempotency_key}});if(e)throw e;if(data?.error)throw new Error(data.error);setNotice("Offer WhatsApp message accepted by OpenWA.");await load();}catch(e){setError("Offer remains issued, but WhatsApp delivery failed: "+(e.message||"Unknown error"));await load();}finally{setBusy(false);}
 }
 async function issue(offer){
  if(!hr||offer.status!=="draft")return;setBusy(true);setError("");try{
   const {data:v,error:ve}=await db.from("offer_letter_versions").select("id").eq("offer_id",offer.id).eq("version_number",offer.current_version).single();if(ve)throw ve;
   const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
   const tokenHash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)).then(x=>Array.from(new Uint8Array(x),b=>b.toString(16).padStart(2,"0")).join(""));
   const issuedAt=new Date().toISOString(),expiresAt=new Date(Date.now()+7*86400000).toISOString();
   const {error:ue}=await db.from("offer_letters").update({status:"pending_acceptance",signing_token_hash:tokenHash,expires_at:expiresAt,issued_at:issuedAt,issued_by:session.user.id}).eq("id",offer.id).eq("status","draft");if(ue)throw ue;
   const app=rows.find(x=>x.id===offer.application_id),phone=app?.candidate?.whatsapp_number||app?.candidate?.mobile_number;
   if(phone){const offerUrl=window.location.origin+"/recruitment/offer?token="+token;const {error:ne}=await db.from("recruitment_notifications").insert({event_type:"offer_issued",recipient_type:"candidate",recipient_reference:app.candidate.id,recipient_phone:phone,idempotency_key:"offer-issued:"+offer.id,payload:{offer_number:offer.offer_number,offer_id:offer.id,offer_version_id:v.id,offer_url:offerUrl}});if(ne)throw ne;const {data:sendResult,error:sendError}=await db.functions.invoke("send-recruitment-offer",{body:{idempotencyKey:"offer-issued:"+offer.id}});if(sendError)throw new Error("Offer issued, but WhatsApp delivery failed: "+sendError.message);if(sendResult?.error)throw new Error("Offer issued, but WhatsApp delivery failed: "+sendResult.error);setNotice("Offer issued and WhatsApp message accepted by OpenWA.");}else{setNotice("Offer issued, but candidate contact number is missing.");}await load();
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 if(!session)return <main className="of-shell"><section className="of-card">Sign in to continue. <a href="/login">Portal login</a></section></main>;
 if(!hr)return <main className="of-shell"><section className="of-card">Offer issuance is restricted to HR and administrators.</section></main>;
 return <main className="of-shell"><header><div><small>CRESCENT CONTRACTORS · RECRUITMENT</small><h1>Offer letters</h1><p>Create offers only from management-approved selections.</p></div><a className="of-nav-button" href="/recruitment/interviews">← Interview workspace</a></header>
 {error&&<p className="of-alert error" role="alert">{error}</p>}{notice&&<div className="recruitment-toast" role="status" aria-live="polite"><span className="recruitment-toast-check">✓</span><span>{notice}</span></div>}
 <section className="of-card"><h2>Create offer draft</h2><div className="of-create"><select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose management-selected candidate</option>{rows.map(a=><option key={a.id} value={a.id}>{a.application_number} · {a.candidate?.full_name} · {a.opening?.title}</option>)}</select><button disabled={busy||!selected} onClick={createOffer}>Create draft</button></div></section>
 <section className="of-card"><div className="of-head"><h2>Offer register</h2><button onClick={load} disabled={busy}>Refresh</button></div><div className="of-table"><table><thead><tr><th>Offer</th><th>Candidate</th><th>Position</th><th>Offer status</th><th>WhatsApp delivery</th><th>Expiry</th><th>Action</th></tr></thead><tbody>{offers.map(o=><tr key={o.id}><td>{o.offer_number}</td><td>{o.application?.candidate?.full_name}</td><td>{o.application?.opening?.title}</td><td>{o.status}</td><td>{(()=>{const d=deliveries.find(x=>x.payload?.offer_id===o.id);return d?`${d.status}${d.error_message?" · "+d.error_message:""}`:"Not sent";})()}</td><td>{o.expires_at?new Date(o.expires_at).toLocaleDateString("en-IN"):"—"}</td><td>{o.status==="draft"&&<button onClick={()=>issue(o)} disabled={busy}>Issue offer</button>}{(()=>{const d=deliveries.find(x=>x.payload?.offer_id===o.id);return o.status==="pending_acceptance"&&d&&["queued","failed"].includes(d.status)?<button onClick={()=>retryDelivery(o)} disabled={busy}>Retry WhatsApp</button>:null;})()}</td></tr>)}</tbody></table></div></section>
 <section className="of-card"><h2>Offer process</h2><p>Management approval → HR draft → HR issue → candidate review → WhatsApp OTP verification → explicit acceptance → appointment letter.</p><p className="of-muted">This milestone creates the offer draft and records issuance. Candidate-facing offer display, WhatsApp OTP delivery/verification, acceptance evidence and appointment letter generation remain pending.</p></section></main>;
}
