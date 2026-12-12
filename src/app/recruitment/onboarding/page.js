"use client";
import {useEffect,useState} from "react";
import {createClient} from "@supabase/supabase-js";
import "../offers/offers.css";
const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,db=u&&k?createClient(u,k):null;
const escPrint=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function printRecruitmentDocument(title,subtitle,content){
 const w=window.open("","_blank","width=900,height=700");
 if(!w){alert("Please allow pop-ups to print this document.");return;}
 w.document.write(`<!doctype html><html><head><title>${escPrint(title)}</title><meta charset="utf-8"><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#172b4d;margin:34px;line-height:1.55}header{border-bottom:3px solid #c8962e;padding-bottom:16px;margin-bottom:24px}.brand{font-size:13px;letter-spacing:2px;color:#b1842c;font-weight:700}h1{font-size:25px;margin:8px 0 2px}h2{font-size:16px;margin:24px 0 8px;color:#12304e}.sub{color:#667085;font-size:13px}.row{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px}.field{border-bottom:1px solid #e5e7eb;padding:8px 0;break-inside:avoid}.label{font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#667085}.value{font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere}.muted{color:#667085;font-size:11px;margin-top:32px}@media print{body{margin:18mm}}</style></head><body><header><div class="brand">CRESCENT CONTRACTORS</div><h1>${escPrint(title)}</h1><div class="sub">${escPrint(subtitle)}</div></header>${content}<div class="muted">Confidential HR record · Printed on ${new Date().toLocaleString("en-IN")}</div><script>window.onload=()=>{window.print()};</script></body></html>`);
 w.document.close();
}
\nconst makeRef=p=>p+"-"+new Date().getFullYear()+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
export default function OnboardingPage(){
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[offers,setOffers]=useState([]),[appointments,setAppointments]=useState([]),[joining,setJoining]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const allowed=profile?.is_active&&["admin","hr"].includes(profile.role);
 async function load(){if(!db||!allowed)return;setBusy(true);setError("");try{
  const [a,j,q]=await Promise.all([
   db.from("offer_letters").select("id,offer_number,application_id,application:recruitment_applications(id,application_number,candidate:recruitment_candidates(id,full_name,mobile_number,whatsapp_number,email),opening:recruitment_openings(title,department,project_name))").eq("status","accepted").order("updated_at",{ascending:false}),
   db.from("appointment_letters").select("*,offer:offer_letters(offer_number,application:recruitment_applications(application_number,candidate:recruitment_candidates(full_name,mobile_number,whatsapp_number),opening:recruitment_openings(title)))").order("created_at",{ascending:false}),
   db.from("employee_joining_forms").select("id,application_id,status,prefilled_snapshot,submitted_data,submitted_at,verified_at,employee_id,application:recruitment_applications(application_number,candidate:recruitment_candidates(full_name,mobile_number,whatsapp_number),opening:recruitment_openings(title))").in("status",["submitted","correction_requested","verified","employee_created"]).order("submitted_at",{ascending:false})
  ]);if(a.error)throw a.error;if(j.error)throw j.error;if(q.error)throw q.error;setOffers(a.data||[]);setAppointments(j.data||[]);setJoining(q.data||[]);
 }catch(e){setError(e.message)}finally{setBusy(false)}}
 useEffect(()=>{if(!db)return;db.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=db.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe()},[]);
 useEffect(()=>{if(!session?.user)return;db.from("user_profiles").select("role,is_active").eq("user_id",session.user.id).maybeSingle().then(({data})=>setProfile(data||null))},[session?.user?.id]);
 useEffect(()=>{if(allowed)load()},[allowed]);
 async function reviewJoining(row,nextStatus){
  if(!allowed||!["correction_requested","verified"].includes(nextStatus))return;
  if(nextStatus==="verified"&&!row.submitted_data) {setError("Candidate has not submitted joining details.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const patch={status:nextStatus,updated_at:new Date().toISOString()};
   if(nextStatus==="verified"){patch.verified_by=session.user.id;patch.verified_at=new Date().toISOString();}
   const {error:e}=await db.from("employee_joining_forms").update(patch).eq("id",row.id).eq("status","submitted");
   if(e)throw e;
   const {error:le}=await db.from("recruitment_audit_logs").insert({actor_user_id:session.user.id,entity_type:"employee_joining_form",entity_id:row.id,action:nextStatus==="verified"?"hr_verified":"correction_requested",after_data:{status:nextStatus}});
   if(le)throw le;
   setNotice(nextStatus==="verified"?"Joining details verified. Employee master creation remains a separate controlled step.":"Correction requested; candidate can use the same joining link to resubmit.");
   await load();
  }catch(e){setError(e.message||"Could not update joining review.");}finally{setBusy(false);}
 }
 async function issueAppointment(offer){
  if(!allowed||!offer)return;setBusy(true);setError("");setNotice("");
  try{
   const response=await fetch("/api/recruitment/appointment",{
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
    body:JSON.stringify({offer_id:offer.id})
   });
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Could not issue appointment.");
   setNotice(result.message||"Appointment issued.");
   await load();
  }catch(e){setError(e.message||"Could not issue appointment.");}finally{setBusy(false);}
 }
 if(!session)return <main className="of-shell"><section className="of-card">Sign in to continue.</section></main>;
 if(!allowed)return <main className="of-shell"><section className="of-card">Appointment issuance is restricted to HR and administrators.</section></main>;
 return <main className="of-shell"><header><div><small>CRESCENT CONTRACTORS · RECRUITMENT</small><h1>Appointment & onboarding</h1><p>Issue appointment letters only after candidate offer acceptance.</p></div><a className="of-nav-button" href="/recruitment/offers">← Offer register</a></header>
 {error&&<p className="of-alert error" role="alert">{error}</p>}{notice&&<div className="recruitment-toast" role="status" aria-live="polite"><span className="recruitment-toast-check">✓</span><span>{notice}</span></div>}
 <section className="of-card"><div className="of-head"><h2>Accepted offers · ready for appointment</h2><button onClick={load} disabled={busy}>Refresh</button></div><div className="of-table"><table><thead><tr><th>Offer</th><th>Candidate</th><th>Position</th><th>Contact</th><th>Action</th></tr></thead><tbody>{offers.map(o=><tr key={o.id}><td>{o.offer_number}</td><td>{o.application?.candidate?.full_name}</td><td>{o.application?.opening?.title}</td><td>{o.application?.candidate?.whatsapp_number||o.application?.candidate?.mobile_number||"Missing"}</td><td><button disabled={busy} onClick={()=>issueAppointment(o)}>Issue appointment</button></td></tr>)}{!offers.length&&<tr><td colSpan="5">No accepted offers awaiting appointment.</td></tr>}</tbody></table></div></section>
 <section className="of-card"><h2>Appointment register</h2><div className="of-table"><table><thead><tr><th>Appointment</th><th>Candidate</th><th>Position</th><th>Status</th><th>Issued</th></tr></thead><tbody>{appointments.map(a=><tr key={a.id}><td>{a.appointment_number}</td><td>{a.offer?.application?.candidate?.full_name}</td><td>{a.offer?.application?.opening?.title}</td><td>{a.status}</td><td>{a.issued_at?new Date(a.issued_at).toLocaleDateString("en-IN"):"—"}</td></tr>)}</tbody></table></div></section>
 <section className="of-card"><div className="of-head"><h2>Joining form review</h2><span>HR verification required</span></div><div className="of-table"><table><thead><tr><th>Candidate</th><th>Position</th><th>Submitted details</th><th>Status</th><th>Review actions</th></tr></thead><tbody>{joining.map(r=><tr key={r.id}><td>{r.application?.candidate?.full_name||r.prefilled_snapshot?.candidate_name}<small>{r.application?.application_number}</small></td><td>{r.application?.opening?.title||r.prefilled_snapshot?.designation}</td><td>{r.submitted_data?<details><summary>View details</summary><pre style={{whiteSpace:"pre-wrap",maxWidth:320}}>{JSON.stringify(r.submitted_data,null,2)}</pre></details>:"Not submitted"}</td><td>{r.status}</td><td>{r.submitted_data&&<button type="button" onClick={()=>{const data=r.submitted_data||{};const entries=Object.entries(data).map(([key,value])=>[key.replaceAll("_"," "),typeof value==="object"&&value!==null?JSON.stringify(value,null,2):String(value??"—")]);printRecruitmentDocument("Submitted joining form",r.application?.candidate?.full_name||r.prefilled_snapshot?.candidate_name,`<h2>Submission details</h2><div class="row">${[["Candidate",r.application?.candidate?.full_name||r.prefilled_snapshot?.candidate_name],["Application",r.application?.application_number],["Position",r.application?.opening?.title||r.prefilled_snapshot?.designation],["Submitted on",r.submitted_at?new Date(r.submitted_at).toLocaleString("en-IN"):"—"],["Form status",r.status],["HR verified on",r.verified_at?new Date(r.verified_at).toLocaleString("en-IN"):"Not verified"]].map(([l,x])=>`<div class="field"><div class="label">${escPrint(l)}</div><div class="value">${escPrint(x)}</div></div>`).join("")}</div><h2>Candidate-provided information</h2><div class="row">${entries.map(([l,x])=>`<div class="field"><div class="label">${escPrint(l)}</div><div class="value">${escPrint(x)}</div></div>`).join("")}</div><h2>Original prefilled details</h2><div class="row">${Object.entries(r.prefilled_snapshot||{}).map(([l,x])=>`<div class="field"><div class="label">${escPrint(l.replaceAll("_"," "))}</div><div class="value">${escPrint(typeof x==="object"&&x!==null?JSON.stringify(x):x)}</div>`).join("")}</div>`);}}>Print joining form</button>} {r.status==="submitted"&&<><button disabled={busy} onClick={()=>reviewJoining(r,"correction_requested")}>Request correction</button> <button disabled={busy} onClick={()=>reviewJoining(r,"verified")}>Verify details</button></>}{r.status==="verified"&&"Verified · employee record not yet created"}</td></tr>)}{!joining.length&&<tr><td colSpan="5">No joining forms awaiting review.</td></tr>}</tbody></table></div><p className="of-muted">Verification records the HR approval and audit event. Employee master creation is deliberately disabled until the staff ID generation convention and remaining payroll onboarding fields are confirmed.</p></section>
 <section className="of-card"><h2>Next step</h2><p>Candidate completes the prefilled joining form → HR reviews and verifies details/documents → employee master record is created only after HR verification.</p><p className="of-muted">The joining link is currently queued, not sent. Employee-master creation is intentionally not enabled until the joining verification and payroll-field mapping are completed.</p></section></main>;
}
