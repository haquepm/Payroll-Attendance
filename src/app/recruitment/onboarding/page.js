"use client";
import {useEffect,useState} from "react";
import {createClient} from "@supabase/supabase-js";
import "../offers/offers.css";
const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,db=u&&k?createClient(u,k):null;
const makeRef=p=>p+"-"+new Date().getFullYear()+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
export default function OnboardingPage(){
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[offers,setOffers]=useState([]),[appointments,setAppointments]=useState([]),[joining,setJoining]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const allowed=profile?.is_active&&["admin","hr"].includes(profile.role);
 async function load(){if(!db||!allowed)return;setBusy(true);setError("");try{
  const [a,j,q]=await Promise.all([
   db.from("offer_letters").select("id,offer_number,application_id,application:recruitment_applications(id,application_number,candidate:recruitment_candidates(id,full_name,mobile_number,whatsapp_number,email),opening:recruitment_openings(title,department,project_name))").eq("status","accepted").order("updated_at",{ascending:false}),
   db.from("appointment_letters").select("*,offer:offer_letters(offer_number,application:recruitment_applications(application_number,candidate:recruitment_candidates(full_name,mobile_number,whatsapp_number),opening:recruitment_openings(title)))").order("created_at",{ascending:false}),\n   db.from("employee_joining_forms").select("id,application_id,status,prefilled_snapshot,submitted_data,submitted_at,verified_at,employee_id,application:recruitment_applications(application_number,candidate:recruitment_candidates(full_name,mobile_number,whatsapp_number),opening:recruitment_openings(title))").in("status",["submitted","correction_requested","verified","employee_created"]).order("submitted_at",{ascending:false})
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
   const {data:existing,error:ex}=await db.from("appointment_letters").select("id,status").eq("offer_id",offer.id).maybeSingle();if(ex)throw ex;if(existing)throw new Error("An appointment letter already exists for this accepted offer.");
   const candidate=offer.application?.candidate,termsRes=await db.from("offer_letter_versions").select("approved_terms_snapshot").eq("offer_id",offer.id).order("version_number",{ascending:false}).limit(1).single();if(termsRes.error)throw termsRes.error;
   const appointmentNo=makeRef("CC-APT"),{data:apt,error:ae}=await db.from("appointment_letters").insert({appointment_number:appointmentNo,offer_id:offer.id,status:"issued",issued_by:session.user.id,issued_at:new Date().toISOString()}).select("*").single();if(ae)throw ae;
   const raw=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
   const {error:je}=await db.from("employee_joining_forms").insert({application_id:offer.application_id,offer_id:offer.id,appointment_id:apt.id,access_token_hash:await hash(raw),access_token_expires_at:new Date(Date.now()+14*86400000).toISOString(),prefilled_snapshot:{candidate_name:candidate?.full_name,mobile_number:candidate?.mobile_number,whatsapp_number:candidate?.whatsapp_number,email:candidate?.email,designation:termsRes.data.approved_terms_snapshot?.designation,department:termsRes.data.approved_terms_snapshot?.department,project_name:termsRes.data.approved_terms_snapshot?.project_name,joining_date:termsRes.data.approved_terms_snapshot?.joining_date},status:"sent",sent_at:new Date().toISOString()});if(je)throw je;
   const {error:stageError}=await db.from("recruitment_applications").update({stage:"appointment_issued",updated_at:new Date().toISOString()}).eq("id",offer.application_id);if(stageError)throw stageError;
   const phone=candidate?.whatsapp_number||candidate?.mobile_number;if(phone){const url=window.location.origin+"/recruitment/joining?token="+raw;const {error:ne}=await db.from("recruitment_notifications").insert({event_type:"joining_form_invitation",recipient_type:"candidate",recipient_reference:offer.application_id,recipient_phone:phone,idempotency_key:"joining-form:"+offer.id,payload:{appointment_number:appointmentNo,joining_url:url,expires_in_days:14}});if(ne)throw ne}
   setNotice("Appointment letter issued. Joining form link queued for WhatsApp delivery; actual sending depends on notification-worker integration.");await load();
  }catch(e){setError(e.message||"Could not issue appointment letter.")}finally{setBusy(false)}
 }
 if(!session)return <main className="of-shell"><section className="of-card">Sign in to continue.</section></main>;
 if(!allowed)return <main className="of-shell"><section className="of-card">Appointment issuance is restricted to HR and administrators.</section></main>;
 return <main className="of-shell"><header><div><small>CRESCENT CONTRACTORS · RECRUITMENT</small><h1>Appointment & onboarding</h1><p>Issue appointment letters only after candidate offer acceptance.</p></div><a href="/recruitment/offers">Offer register</a></header>
 {error&&<p className="of-alert error">{error}</p>}{notice&&<p className="of-alert">{notice}</p>}
 <section className="of-card"><div className="of-head"><h2>Accepted offers · ready for appointment</h2><button onClick={load} disabled={busy}>Refresh</button></div><div className="of-table"><table><thead><tr><th>Offer</th><th>Candidate</th><th>Position</th><th>Contact</th><th>Action</th></tr></thead><tbody>{offers.map(o=><tr key={o.id}><td>{o.offer_number}</td><td>{o.application?.candidate?.full_name}</td><td>{o.application?.opening?.title}</td><td>{o.application?.candidate?.whatsapp_number||o.application?.candidate?.mobile_number||"Missing"}</td><td><button disabled={busy} onClick={()=>issueAppointment(o)}>Issue appointment</button></td></tr>)}{!offers.length&&<tr><td colSpan="5">No accepted offers awaiting appointment.</td></tr>}</tbody></table></div></section>
 <section className="of-card"><h2>Appointment register</h2><div className="of-table"><table><thead><tr><th>Appointment</th><th>Candidate</th><th>Position</th><th>Status</th><th>Issued</th></tr></thead><tbody>{appointments.map(a=><tr key={a.id}><td>{a.appointment_number}</td><td>{a.offer?.application?.candidate?.full_name}</td><td>{a.offer?.application?.opening?.title}</td><td>{a.status}</td><td>{a.issued_at?new Date(a.issued_at).toLocaleDateString("en-IN"):"—"}</td></tr>)}</tbody></table></div></section>
 <section className="of-card"><div className="of-head"><h2>Joining form review</h2><span>HR verification required</span></div><div className="of-table"><table><thead><tr><th>Candidate</th><th>Position</th><th>Submitted details</th><th>Status</th><th>Review actions</th></tr></thead><tbody>{joining.map(r=><tr key={r.id}><td>{r.application?.candidate?.full_name||r.prefilled_snapshot?.candidate_name}<small>{r.application?.application_number}</small></td><td>{r.application?.opening?.title||r.prefilled_snapshot?.designation}</td><td>{r.submitted_data?<details><summary>View details</summary><pre style={{whiteSpace:"pre-wrap",maxWidth:320}}>{JSON.stringify(r.submitted_data,null,2)}</pre></details>:"Not submitted"}</td><td>{r.status}</td><td>{r.status==="submitted"&&<><button disabled={busy} onClick={()=>reviewJoining(r,"correction_requested")}>Request correction</button> <button disabled={busy} onClick={()=>reviewJoining(r,"verified")}>Verify details</button></>}{r.status==="verified"&&"Verified · employee record not yet created"}</td></tr>)}{!joining.length&&<tr><td colSpan="5">No joining forms awaiting review.</td></tr>}</tbody></table></div><p className="of-muted">Verification records the HR approval and audit event. Employee master creation is deliberately disabled until the staff ID generation convention and remaining payroll onboarding fields are confirmed.</p></section>
 <section className="of-card"><h2>Next step</h2><p>Candidate completes the prefilled joining form → HR reviews and verifies details/documents → employee master record is created only after HR verification.</p><p className="of-muted">The joining link is currently queued, not sent. Employee-master creation is intentionally not enabled until the joining verification and payroll-field mapping are completed.</p></section></main>;
}
