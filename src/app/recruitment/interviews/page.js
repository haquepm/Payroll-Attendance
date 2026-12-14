"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import "./interviews.css";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const db = url && key ? createClient(url, key) : null;
const blank = { scheduled_at: "", interview_mode: "physical", venue: "", meeting_url: "", round_number: 1 };

export default function RecruitmentInterviewsPage() {
  const [session,setSession] = useState(null), [profile,setProfile] = useState(null);
  const [apps,setApps] = useState([]), [interviews,setInterviews] = useState([]), [people,setPeople] = useState([]);
  const [assignments,setAssignments] = useState([]), [evaluations,setEvaluations] = useState([]), [externalInterviewers,setExternalInterviewers] = useState([]), [externalEvaluations,setExternalEvaluations] = useState([]);
  const [selectedApp,setSelectedApp] = useState(""), [selectedInterview,setSelectedInterview] = useState("");
  const [form,setForm] = useState(blank), [assignedExternalIdsByInterview,setAssignedExternalIdsByInterview] = useState({}), [newInterviewer,setNewInterviewer] = useState({full_name:"",whatsapp_number:""});
  const [evaluation,setEvaluation] = useState({technical_rating:3,experience_rating:3,communication_rating:3,problem_solving_rating:3,suitability_rating:3,strengths:"",concerns:"",remarks:"",recommendation:"hold",proposed_designation:"",proposed_salary:"",probation_required:false,probation_months:"",proposed_department:"",proposed_project_name:"",proposed_joining_date:"",reporting_authority:"",proposed_conditions:""});
  const [decision,setDecision] = useState({decision:"hold",approved_designation:"",approved_salary:"",probation_required:false,probation_months:"",department:"",project_name:"",reporting_authority:"",joining_date:"",conditions:"",decision_notes:""});
  const [busy,setBusy] = useState(false), [error,setError] = useState(""), [notice,setNotice] = useState("");

  const isHR = ["admin","hr"].includes(profile?.role) && profile?.is_active;
  const isManagement = ["admin","management"].includes(profile?.role) && profile?.is_active;
  const isInterviewer = profile?.role === "interviewer" && profile?.is_active;

  async function load() {
    if (!db || !session?.user) return;
    setBusy(true); setError("");
    try {
      const [a,v,p] = await Promise.all([
        db.from("recruitment_applications").select("id,application_number,stage,candidate:recruitment_candidates(id,full_name,candidate_number,mobile_number,whatsapp_number),opening:recruitment_openings(title,department,project_name)").order("applied_at",{ascending:false}),
        db.from("recruitment_interviews").select("*,application:recruitment_applications(application_number,candidate:recruitment_candidates(full_name,candidate_number),opening:recruitment_openings(title))").order("scheduled_at",{ascending:false}),
        db.from("user_profiles").select("user_id,full_name,role").eq("is_active",true)
      ]);
      if(a.error) throw a.error; if(v.error) throw v.error;
      setApps(a.data||[]); setInterviews(v.data||[]); setPeople(p.data||[]);
      const [i,e] = await Promise.all([
        db.from("recruitment_interviewers").select("*"),
        db.from("recruitment_evaluations").select("*").order("submitted_at",{ascending:false})
      ]);
      if(i.error) throw i.error; if(e.error) throw e.error;
      setAssignments(i.data||[]); setEvaluations(e.data||[]);
      const [ei,ee] = await Promise.all([
        db.from("recruitment_external_interviewers").select("*").eq("is_active",true).order("full_name"),
        db.from("recruitment_interviewer_evaluation_links").select("id,interview_id,interviewer_id,status,submitted_at,evaluation,interviewer:recruitment_external_interviewers(full_name,whatsapp_number)").order("created_at",{ascending:false})
      ]);
      if(ei.error) throw ei.error; if(ee.error) throw ee.error;
      setExternalInterviewers(ei.data||[]); setExternalEvaluations(ee.data||[]);
    } catch(ex) { setError(ex.message||"Unable to load interview workspace."); }
    finally { setBusy(false); }
  }

  useEffect(()=> {
    if(!db) return;
    db.auth.getSession().then(({data})=>setSession(data.session));
    const {data:{subscription}}=db.auth.onAuthStateChange((_e,s)=>setSession(s));
    return ()=>subscription.unsubscribe();
  },[]);
  useEffect(()=> {
    if(!session?.user) return;
    db.from("user_profiles").select("role,is_active,full_name").eq("user_id",session.user.id).maybeSingle()
      .then(({data,error:e})=>{if(e)setError(e.message);setProfile(data||null);});
  },[session?.user?.id]);
  useEffect(()=>{if(profile?.is_active)load();},[profile?.user_id,profile?.role]);
  const visibleInterviews = useMemo(()=> isInterviewer ? interviews.filter(v=>assignments.some(a=>a.interview_id===v.id&&a.interviewer_user_id===session?.user?.id)) : interviews,[interviews,assignments,isInterviewer,session?.user?.id]);
  const current = interviews.find(v=>v.id===selectedInterview);
  const selectedExternalIds = interviewId => assignedExternalIdsByInterview[interviewId] || [];
  function toggleExternalInterviewer(interviewId, interviewerId, checked) {
    setAssignedExternalIdsByInterview(prev => {
      const next = new Set(prev[interviewId] || []);
      if (checked) next.add(interviewerId); else next.delete(interviewerId);
      return { ...prev, [interviewId]: Array.from(next) };
    });
  }
  const myEvaluation = evaluations.find(e=>e.interview_id===selectedInterview&&e.interviewer_user_id===session?.user?.id);
  useEffect(()=>{
    if(!isManagement||!selectedInterview)return;
    const internal=evaluations.filter(x=>x.interview_id===selectedInterview).sort((a,b)=>new Date(b.submitted_at||0)-new Date(a.submitted_at||0));
    const external=externalEvaluations.filter(x=>x.interview_id===selectedInterview&&x.status==="submitted").sort((a,b)=>new Date(b.submitted_at||0)-new Date(a.submitted_at||0));
    const iv=internal[0]||null, ev=external[0]?.evaluation||null;
    if(!iv&&!ev)return;
    const proposed={
      approved_designation:ev?.approved_post||iv?.proposed_designation||"",
      approved_salary:ev?.monthly_gross_salary!=null?String(ev.monthly_gross_salary):iv?.proposed_salary!=null?String(iv.proposed_salary):"",
      probation_required:iv?.probation_required??false,
      probation_months:iv?.probation_months!=null?String(iv.probation_months):"",
      department:iv?.proposed_department||"",
      project_name:ev?.site_project||iv?.proposed_project_name||"",
      reporting_authority:iv?.reporting_authority||"",
      joining_date:ev?.date_of_joining||iv?.proposed_joining_date||"",
      conditions:[ev?.special_conditions,ev?.pf_applicability?("PF: "+ev.pf_applicability):"",ev?.esi_applicability?("ESI: "+ev.esi_applicability):"",iv?.proposed_conditions].filter(Boolean).join("\\n"),
    };
    setDecision(prev=>({...prev,...Object.fromEntries(Object.entries(proposed).map(([k,val])=>[k,val||prev[k]]))}));
  },[isManagement,selectedInterview,evaluations,externalEvaluations]);


  async function addExternalInterviewer(e) {
    e.preventDefault(); if(!isHR)return;
    setBusy(true);setError("");setNotice("");
    try {
      const phone=newInterviewer.whatsapp_number.replace(/\\D/g,"");
      if(phone.length<10||phone.length>15)throw new Error("Enter a valid WhatsApp number.");
      const {error:e}=await db.from("recruitment_external_interviewers").insert({full_name:newInterviewer.full_name.trim(),whatsapp_number:newInterviewer.whatsapp_number.trim(),normalized_phone:phone,created_by:session.user.id});
      if(e)throw e;
      setNewInterviewer({full_name:"",whatsapp_number:""});setNotice("Interviewer added.");await load();
    } catch(ex) {setError(ex.message||"Could not add interviewer.");}
    finally {setBusy(false);}
  }
  async function schedule(e) {
    e.preventDefault(); if(!isHR||!selectedApp)return;
    setBusy(true);setError("");setNotice("");
    try {
      const invitationToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,"0")).join("");
      const tokenHash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(invitationToken)).then(buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,"0")).join(""));
      const expiresAt = new Date(Date.now()+48*60*60*1000).toISOString();
      const app=apps.find(x=>x.id===selectedApp);
      const candidatePhone=String(app?.candidate?.whatsapp_number||"").trim();
      if(!candidatePhone)throw new Error("Candidate WhatsApp number is missing. Update the WhatsApp number in Candidate Register before scheduling the invitation.");
      const {data:v,error:ve}=await db.from("recruitment_interviews").insert({...form,application_id:selectedApp,scheduled_at:new Date(form.scheduled_at).toISOString(),invitation_token_hash:tokenHash,invitation_expires_at:expiresAt,created_by:session.user.id}).select("id").single();
      if(ve)throw ve;
      const publicBaseUrl=(process.env.NEXT_PUBLIC_APP_URL||"https://payroll.crescentcontractors.com").replace(/\/+$/,"");
      const responseUrl=publicBaseUrl+"/recruitment/interview-response?token="+encodeURIComponent(invitationToken);
      if(candidatePhone){
        const idempotencyKey="interview-invite:"+v.id;
        const {error:ne}=await db.from("recruitment_notifications").insert({event_type:"interview_invitation",recipient_type:"candidate",recipient_reference:app.candidate.candidate_number,recipient_phone:candidatePhone,idempotency_key:idempotencyKey,payload:{candidate_name:app.candidate.full_name,opening_title:app.opening?.title,scheduled_at:new Date(form.scheduled_at).toISOString(),mode:form.interview_mode,venue:form.venue,meeting_url:form.meeting_url,response_url:responseUrl}});
        if(ne)throw ne;
        const {data:sendResult,error:sendError}=await db.functions.invoke("send-recruitment-invitation",{body:{idempotencyKey}});
        if(sendError)throw new Error("Interview scheduled, but WhatsApp sending failed: "+sendError.message);
        if(sendResult?.error)throw new Error("Interview scheduled, but WhatsApp sending failed: "+sendResult.error);
        setNotice("Interview scheduled and WhatsApp invitation accepted by OpenWA.");
      }
      setForm(blank);await load();
    } catch(ex){setError(ex.message||"Could not schedule interview.");}
    finally{setBusy(false);}
  }
  async function attendance(id,status) {
    setBusy(true);setError("");try{const {error:e}=await db.from("recruitment_interviews").update({attendance_status:status}).eq("id",id);if(e)throw e;setNotice("Attendance updated.");await load();}catch(ex){setError(ex.message);}finally{setBusy(false);}
  }
  async function resendInvitation(interviewId) {
    setBusy(true);setError("");setNotice("");
    try {
      const {data,error:invokeError}=await db.functions.invoke("send-recruitment-invitation",{body:{idempotencyKey:"interview-invite:"+interviewId,forceResend:true}});
      if(invokeError)throw new Error(invokeError.message||"WhatsApp sender request failed.");
      if(data?.error)throw new Error(data.error);
      setNotice(data?.alreadySent?"WhatsApp invitation was already accepted by OpenWA.":"A fresh WhatsApp invitation was submitted to OpenWA.");
      await load();
    } catch(ex) { setError(ex.message||"Could not send WhatsApp invitation."); }
    finally { setBusy(false); }
  }
  async function sendExternalEvaluationForms(interviewId) {
    if (!isHR) return;
    const selectedIds = selectedExternalIds(interviewId);
    if (!selectedIds.length) {
      setError("Select at least one interviewer after marking the candidate as reported.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const existing = externalEvaluations.filter(x => x.interview_id === interviewId);
      const invitations = [];
      for (const interviewer_id of selectedIds) {
        const interviewer = externalInterviewers.find(x => x.id === interviewer_id);
        if (!interviewer) continue;
        const prior = existing.find(x => x.interviewer_id === interviewer_id);
        if (prior?.status === "submitted") continue;
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
        const token_hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
        let row;
        if (prior) {
          const { data, error: updateError } = await db.from("recruitment_interviewer_evaluation_links")
            .update({ token_hash, expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), status: "sent", sent_at: new Date().toISOString(), submitted_at: null, evaluation: null })
            .eq("id", prior.id).select("id").single();
          if (updateError) throw updateError;
          row = data;
        } else {
          const { data, error: insertError } = await db.from("recruitment_interviewer_evaluation_links")
            .insert({ interview_id: interviewId, interviewer_id, token_hash, expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), status: "sent", created_by: session.user.id })
            .select("id").single();
          if (insertError) throw insertError;
          row = data;
        }
        invitations.push({ id: row.id, token });
      }
      if (!invitations.length) {
        setNotice("All selected interviewers have already submitted their evaluations.");
        return;
      }
      const { data: result, error: invokeError } = await db.functions.invoke("send-interviewer-evaluation", {
        body: { interviewId, invitations }
      });
      if (invokeError) throw new Error(invokeError.message || "WhatsApp evaluation sender failed.");
      if (result?.failed?.length) {
        const details = result.failed.map(x => x.error).filter(Boolean).join("; ");
        throw new Error((result.message || "Some evaluation forms could not be sent.") + (details ? " " + details : ""));
      }
      setNotice(result?.message || "Evaluation forms sent to selected interviewers through WhatsApp.");
      setAssignedExternalIds([]);
      await load();
    } catch (ex) {
      setError(ex.message || "Could not send interviewer evaluation forms.");
    } finally {
      setBusy(false);
    }
  }
  async function submitEvaluation(e) {
    e.preventDefault();if(!isInterviewer||!current||current.attendance_status!=="reported"||myEvaluation)return;
    setBusy(true);setError("");
    try{const {error:e}=await db.from("recruitment_evaluations").insert({...evaluation,proposed_salary:evaluation.proposed_salary===""?null:Number(evaluation.proposed_salary),probation_months:evaluation.probation_required?Number(evaluation.probation_months):null,proposed_joining_date:evaluation.proposed_joining_date||null,interview_id:current.id,interviewer_user_id:session.user.id});if(e)throw e;setNotice("Evaluation submitted.");await load();}
    catch(ex){setError(ex.message||"Evaluation could not be submitted.");}finally{setBusy(false);}
  }
  async function approve(e) {
    e.preventDefault();if(!isManagement||!current)return;
    const app=apps.find(a=>a.id===current.application_id);if(!app)return;
    setBusy(true);setError("");
    try{
      const payload={application_id:app.id,...decision,approved_salary:decision.approved_salary===""?null:Number(decision.approved_salary),probation_months:decision.probation_required?Number(decision.probation_months):null,joining_date:decision.joining_date||null,decided_by:session.user.id};
      const {error:e}=await db.from("recruitment_management_approvals").insert(payload);if(e)throw e;
      const stage=decision.decision==="selected"?"selected":decision.decision==="rejected"?"rejected":decision.decision==="hold"?"on_hold":"interview_scheduled";
      const {error:se}=await db.from("recruitment_applications").update({stage}).eq("id",app.id);if(se)throw se;
      setNotice("Management decision recorded.");await load();
    }catch(ex){setError(ex.message||"Decision could not be saved.");}finally{setBusy(false);}
  }

  if(!session)return <main className="ri-shell"><section className="ri-card"><h1>Interview workspace</h1><p>Sign in to your Crescent HR account to continue.</p><a href="/login">Go to portal login</a></section></main>;
  if(!profile?.is_active||!["admin","hr","management","interviewer"].includes(profile?.role))return <main className="ri-shell"><section className="ri-card"><h1>Access restricted</h1><p>Your account is not authorised for recruitment interviews.</p></section></main>;

  return <main className="ri-shell">
    <header className="ri-head"><div><small>CRESCENT CONTRACTORS · RECRUITMENT</small><h1>Interview &amp; Selection</h1><p>Schedule interviews, collect independent evaluations and record management decisions.</p></div><a className="ri-nav-button" href="/recruitment">← Candidate register</a></header>
    {(error||notice)&&<div className="ri-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget){setError("");setNotice("");}}}><section className={`ri-feedback-modal ${error?"is-error":"is-success"}`} role="alertdialog" aria-modal="true" aria-live="assertive" aria-labelledby="ri-feedback-title"><button className="ri-modal-close" type="button" aria-label="Close" onClick={()=>{setError("");setNotice("");}}>×</button><div className="ri-modal-symbol">{error?"!":"✓"}</div><h2 id="ri-feedback-title">{error?"Something needs attention":"Successfully completed"}</h2><p>{error||notice}</p><button className="ri-modal-ok" type="button" onClick={()=>{setError("");setNotice("");}}>Close</button></section></div>}
    {isHR&&<section className="ri-card"><h2>Interviewer directory</h2><form className="ri-form ri-grid" onSubmit={addExternalInterviewer}><label>Interviewer name<input required value={newInterviewer.full_name} onChange={e=>setNewInterviewer({...newInterviewer,full_name:e.target.value})} placeholder="Full name"/></label><label>WhatsApp number<input required type="tel" value={newInterviewer.whatsapp_number} onChange={e=>setNewInterviewer({...newInterviewer,whatsapp_number:e.target.value})} placeholder="919876543210"/></label><button disabled={busy}>Add interviewer</button></form><div className="ri-table-wrap"><table><thead><tr><th>Name</th><th>WhatsApp</th></tr></thead><tbody>{externalInterviewers.map(p=><tr key={p.id}><td>{p.full_name}</td><td>{p.whatsapp_number}</td></tr>)}</tbody></table></div></section>}{isHR&&<section className="ri-card"><h2>Schedule interview</h2><form className="ri-form" onSubmit={schedule}>
      <label>Candidate application<select required value={selectedApp} onChange={e=>setSelectedApp(e.target.value)}><option value="">Choose candidate</option>{apps.map(a=><option key={a.id} value={a.id}>{a.application_number} · {a.candidate?.full_name} · {a.opening?.title}</option>)}</select></label>
      <div className="ri-grid"><label>Date & time<input type="datetime-local" required value={form.scheduled_at} onChange={e=>setForm({...form,scheduled_at:e.target.value})}/></label><label>Round<input type="number" min="1" value={form.round_number} onChange={e=>setForm({...form,round_number:Number(e.target.value)})}/></label><label>Mode<select value={form.interview_mode} onChange={e=>setForm({...form,interview_mode:e.target.value})}><option value="physical">In person</option><option value="online">Online</option></select></label><label>Venue<input value={form.venue} onChange={e=>setForm({...form,venue:e.target.value})} placeholder="Office / project site"/></label></div>
      {form.interview_mode==="online"&&<label>Meeting URL<input type="url" value={form.meeting_url} onChange={e=>setForm({...form,meeting_url:e.target.value})}/></label>}
      
      <button disabled={busy||!selectedApp}>Schedule interview</button>
    </form></section>}
    <section className="ri-card"><div className="ri-section-head"><h2>{isInterviewer?"My assigned interviews":"Interview register"}</h2><button className="ri-light" onClick={load} disabled={busy}>Refresh</button></div>
      <div className="ri-table-wrap"><table><thead><tr><th>Candidate</th><th>Opening</th><th>Schedule</th><th>Response</th><th>Attendance</th><th>Action</th></tr></thead><tbody>{visibleInterviews.map(v=><tr key={v.id}><td>{v.application?.candidate?.full_name}<small>{v.application?.application_number}</small></td><td>{v.application?.opening?.title}</td><td>{new Date(v.scheduled_at).toLocaleString("en-IN")}</td><td>{v.candidate_response}</td><td>{v.attendance_status}</td><td><button className="ri-light" onClick={()=>setSelectedInterview(v.id)}>Open</button>{isHR&&<><button className="ri-light" onClick={()=>resendInvitation(v.id)} disabled={busy}>Send WhatsApp</button><button className="ri-light" onClick={()=>attendance(v.id,"reported")} disabled={busy}>Reported</button><button className="ri-light" onClick={()=>attendance(v.id,"not_reported")} disabled={busy}>Absent</button>{v.attendance_status==="reported"&&<><details className="ri-multi-select"><summary>{selectedExternalIds(v.id).length ? `${selectedExternalIds(v.id).length} interviewer(s) selected` : "Select interviewers"}</summary><div className="ri-multi-select-menu">{externalInterviewers.map(p=><label key={p.id}><input type="checkbox" checked={selectedExternalIds(v.id).includes(p.id)} onChange={e=>toggleExternalInterviewer(v.id,p.id,e.target.checked)}/><span>{p.full_name}</span></label>)}</div></details><button className="ri-light" onClick={()=>sendExternalEvaluationForms(v.id)} disabled={busy||!selectedExternalIds(v.id).length}>Assign &amp; Send Evaluation Form</button></>}</>}</td></tr>)}</tbody></table></div>
    </section>
    {current&&<section className="ri-card"><h2>Interview: {current.application?.candidate?.full_name}</h2><p>Round {current.round_number} · {current.attendance_status}</p>
      {isInterviewer&&<form className="ri-form" onSubmit={submitEvaluation}><h3>Independent evaluation</h3>{["technical_rating","experience_rating","communication_rating","problem_solving_rating","suitability_rating"].map(k=><label key={k}>{k.replaceAll("_"," ")} (1–5)<input type="number" min="1" max="5" required value={evaluation[k]} onChange={e=>setEvaluation({...evaluation,[k]:Number(e.target.value)})}/></label>)}<label>Strengths<textarea value={evaluation.strengths} onChange={e=>setEvaluation({...evaluation,strengths:e.target.value})}/></label><label>Concerns<textarea value={evaluation.concerns} onChange={e=>setEvaluation({...evaluation,concerns:e.target.value})}/></label><label>Remarks<textarea value={evaluation.remarks} onChange={e=>setEvaluation({...evaluation,remarks:e.target.value})}/></label><div className="ri-grid"><label>Proposed designation<input value={evaluation.proposed_designation} onChange={e=>setEvaluation({...evaluation,proposed_designation:e.target.value})}/></label><label>Proposed salary (₹)<input type="number" min="0" value={evaluation.proposed_salary} onChange={e=>setEvaluation({...evaluation,proposed_salary:e.target.value})}/></label><label>Department<input value={evaluation.proposed_department} onChange={e=>setEvaluation({...evaluation,proposed_department:e.target.value})}/></label><label>Project / site<input value={evaluation.proposed_project_name} onChange={e=>setEvaluation({...evaluation,proposed_project_name:e.target.value})}/></label><label>Reporting authority<input value={evaluation.reporting_authority} onChange={e=>setEvaluation({...evaluation,reporting_authority:e.target.value})}/></label><label>Proposed joining date<input type="date" value={evaluation.proposed_joining_date} onChange={e=>setEvaluation({...evaluation,proposed_joining_date:e.target.value})}/></label></div><label><input type="checkbox" checked={evaluation.probation_required} onChange={e=>setEvaluation({...evaluation,probation_required:e.target.checked})}/> Probation required</label>{evaluation.probation_required&&<label>Probation months<input type="number" min="1" value={evaluation.probation_months} onChange={e=>setEvaluation({...evaluation,probation_months:e.target.value})}/></label>}<label>Proposed employment conditions<textarea value={evaluation.proposed_conditions} onChange={e=>setEvaluation({...evaluation,proposed_conditions:e.target.value})}/></label><label>Recommendation<select value={evaluation.recommendation} onChange={e=>setEvaluation({...evaluation,recommendation:e.target.value})}><option value="recommended">Recommended</option><option value="hold">Hold</option><option value="not_recommended">Not recommended</option></select></label><button disabled={busy||current.attendance_status!=="reported"||!!myEvaluation}>Submit evaluation</button>{current.attendance_status!=="reported"&&<small>Evaluation opens after HR marks the candidate as reported.</small>}{myEvaluation&&<small>Your evaluation has already been submitted.</small>}</form>}
      {isHR&&<>{current.attendance_status==="reported"&&<div className="ri-form"><h3>Assign interviewers and request evaluation</h3><div className="ri-form"><label>Select external interviewers</label><details className="ri-multi-select"><summary>{selectedExternalIds(current.id).length ? `${selectedExternalIds(current.id).length} interviewer(s) selected` : "Choose one or more interviewers"}</summary><div className="ri-multi-select-menu">{externalInterviewers.map(p=><label key={p.id}><input type="checkbox" checked={selectedExternalIds(current.id).includes(p.id)} onChange={e=>toggleExternalInterviewer(current.id,p.id,e.target.checked)}/><span>{p.full_name} · {p.whatsapp_number}</span></label>)}</div></details><small>Choose interviewers only after the candidate has been marked as reported. The evaluation request will be sent by WhatsApp.</small><button type="button" disabled={busy||!selectedExternalIds(current.id).length} onClick={()=>sendExternalEvaluationForms(current.id)}>Assign &amp; Send Evaluation Form</button></div></div>}<div className="ri-evals"><h3>External interviewer evaluation status</h3>{externalEvaluations.filter(x=>x.interview_id===current.id).map(x=><article key={x.id}><strong>{x.interviewer?.full_name||"External interviewer"}</strong><span>{x.status==="submitted"?"Submitted":x.status==="sent"?"Awaiting response":x.status}</span>{x.submitted_at&&<small>Received {new Date(x.submitted_at).toLocaleString("en-IN")}</small>}</article>)}{!externalEvaluations.some(x=>x.interview_id===current.id)&&<p>No external interviewers are assigned to this interview.</p>}</div></>}
      <div className="ri-evals"><h3>Submitted evaluations</h3>{evaluations.filter(e=>e.interview_id===current.id).map(e=><article key={e.id}><strong>{people.find(p=>p.user_id===e.interviewer_user_id)?.full_name||"Interviewer"}</strong><span>{e.recommendation.replaceAll("_"," ")} · Suitability {e.suitability_rating}/5</span><p>{e.remarks||"No remarks"}</p></article>)}</div>
      {isManagement&&<form className="ri-form ri-decision" onSubmit={approve}><h3>Management final decision</h3><p>Candidate details below are pre-filled from the latest submitted interviewer evaluation. Management can review and edit every field before recording the final decision.</p><label>Decision<select value={decision.decision} onChange={e=>setDecision({...decision,decision:e.target.value})}><option value="selected">Select candidate</option><option value="rejected">Reject</option><option value="hold">Hold</option><option value="further_interview">Further interview</option></select></label><div className="ri-grid"><label>Approved designation<input value={decision.approved_designation} onChange={e=>setDecision({...decision,approved_designation:e.target.value})}/></label><label>Approved salary (₹)<input type="number" min="0" value={decision.approved_salary} onChange={e=>setDecision({...decision,approved_salary:e.target.value})}/></label><label>Department<input value={decision.department} onChange={e=>setDecision({...decision,department:e.target.value})}/></label><label>Project / site<input value={decision.project_name} onChange={e=>setDecision({...decision,project_name:e.target.value})}/></label><label>Reporting authority<input value={decision.reporting_authority} onChange={e=>setDecision({...decision,reporting_authority:e.target.value})}/></label><label>Joining date<input type="date" value={decision.joining_date} onChange={e=>setDecision({...decision,joining_date:e.target.value})}/></label></div><label><input type="checkbox" checked={decision.probation_required} onChange={e=>setDecision({...decision,probation_required:e.target.checked})}/> Probation required</label>{decision.probation_required&&<label>Probation months<input type="number" min="1" value={decision.probation_months} onChange={e=>setDecision({...decision,probation_months:e.target.value})}/></label>}<label>Conditions<textarea value={decision.conditions} onChange={e=>setDecision({...decision,conditions:e.target.value})}/></label><label>Decision notes<textarea value={decision.decision_notes} onChange={e=>setDecision({...decision,decision_notes:e.target.value})}/></label><button disabled={busy}>Record management decision</button></form>}
    </section>}
    <footer>All evaluations remain individually attributed. Final selection is reserved for management.</footer>
  </main>;
}
