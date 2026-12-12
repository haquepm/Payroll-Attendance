"use client";
import {useEffect,useState} from "react";
import {createClient} from "@supabase/supabase-js";
import "./review.css";
const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,db=u&&k?createClient(u,k):null;
const fields=[["technical_rating","Technical knowledge"],["experience_rating","Relevant experience"],["communication_rating","Communication"],["problem_solving_rating","Planning & problem solving"],["leadership_teamwork_rating","Leadership & teamwork"],["attitude_suitability_rating","Attitude & role suitability"]];
const escPrint=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function printRecruitmentDocument(title,subtitle,content){
 const w=window.open("","_blank","width=900,height=700");
 if(!w){alert("Please allow pop-ups to print this document.");return;}
 w.document.write(`<!doctype html><html><head><title>${escPrint(title)}</title><meta charset="utf-8"><style>
 *{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#172b4d;margin:34px;line-height:1.55}
 header{border-bottom:3px solid #c8962e;padding-bottom:16px;margin-bottom:24px}
 .brand{font-size:13px;letter-spacing:2px;color:#b1842c;font-weight:700}
 h1{font-size:25px;margin:8px 0 2px}h2{font-size:16px;margin:24px 0 8px;color:#12304e}
 .sub{color:#667085;font-size:13px}.row{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px}
 .field{border-bottom:1px solid #e5e7eb;padding:8px 0;break-inside:avoid}
 .label{font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#667085}
 .value{font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere}
 p{white-space:pre-wrap}.score{display:flex;justify-content:space-between;border-bottom:1px solid #e5e7eb;padding:7px 0}
 .signature{margin-top:55px;display:flex;justify-content:space-between}.muted{color:#667085;font-size:11px;margin-top:32px}
 @media print{body{margin:18mm}button{display:none}}
 </style></head><body><header><div class="brand">CRESCENT CONTRACTORS</div><h1>${escPrint(title)}</h1><div class="sub">${escPrint(subtitle)}</div></header>${content}<div class="muted">Confidential HR record · Printed on ${new Date().toLocaleString("en-IN")}</div><script>window.onload=()=>{window.print()};</script></body></html>`);
 w.document.close();
}
\nconst cash=v=>v==null||v===""?"Not provided":"₹ "+Number(v).toLocaleString("en-IN");
const blankDecision={decision:"hold",approved_designation:"",approved_salary:"",probation_required:false,probation_months:"",department:"",project_name:"",reporting_authority:"",joining_date:"",conditions:"",decision_notes:""};
export default function EvaluationReview(){
 const [session,S]=useState(null),[profile,P]=useState(null),[rows,R]=useState([]),[chosen,C]=useState(null),[approvals,A]=useState([]),[decision,D]=useState(blankDecision),[busy,B]=useState(false),[err,E]=useState(""),[notice,N]=useState("");
 const allowed=profile?.is_active&&["admin","hr","management"].includes(profile.role),isManagement=profile?.is_active&&["admin","management"].includes(profile.role);
 async function load(){
  if(!allowed)return;B(true);E("");
  try{
   const [{data,error},{data:approvalData,error:approvalError}]=await Promise.all([
    db.from("recruitment_interviewer_evaluation_links").select("id,interview_id,status,submitted_at,evaluation,interviewer:recruitment_external_interviewers(full_name),interview:recruitment_interviews(id,round_number,application:recruitment_applications(id,application_number,stage,candidate:recruitment_candidates(full_name,candidate_number),opening:recruitment_openings(title)))").eq("status","submitted").order("submitted_at",{ascending:false}),
    db.from("recruitment_management_approvals").select("*").order("decided_at",{ascending:false})
   ]);
   if(error)throw error;if(approvalError)throw approvalError;
   R(data||[]);A(approvalData||[]);C(old=>old?(data||[]).find(x=>x.id===old.id)||null:null);
  }catch(ex){E(ex.message||"Unable to load evaluations.");}finally{B(false);}
 }
 useEffect(()=>{if(!db)return;db.auth.getSession().then(({data})=>S(data.session));const {data:{subscription}}=db.auth.onAuthStateChange((_,s)=>S(s));return()=>subscription.unsubscribe()},[]);
 useEffect(()=>{if(!session?.user)return;db.from("user_profiles").select("role,is_active").eq("user_id",session.user.id).maybeSingle().then(({data})=>P(data||null))},[session?.user?.id]);
 useEffect(()=>{if(allowed)load()},[allowed]);
 const v=chosen?.evaluation||{},app=chosen?.interview?.application,existingApproval=approvals.find(x=>x.application_id===app?.id);
 useEffect(()=>{
  if(!chosen||!isManagement)return;
  const a=chosen.evaluation||{};
  if(existingApproval){D({...blankDecision,decision:existingApproval.decision||"hold",approved_designation:existingApproval.approved_designation||"",approved_salary:existingApproval.approved_salary==null?"":String(existingApproval.approved_salary),probation_required:!!existingApproval.probation_required,probation_months:existingApproval.probation_months==null?"":String(existingApproval.probation_months),department:existingApproval.department||"",project_name:existingApproval.project_name||"",reporting_authority:existingApproval.reporting_authority||"",joining_date:existingApproval.joining_date||"",conditions:existingApproval.conditions||"",decision_notes:existingApproval.decision_notes||""});return;}
  D({...blankDecision,approved_designation:a.approved_post||"",approved_salary:a.monthly_gross_salary==null?"":String(a.monthly_gross_salary),project_name:a.site_project||"",joining_date:a.date_of_joining||"",conditions:[a.special_conditions,a.pf_applicability?"PF: "+a.pf_applicability:"",a.esi_applicability?"ESI: "+a.esi_applicability:""].filter(Boolean).join("\n")});
 },[chosen?.id,isManagement,existingApproval?.id]);
 async function recordDecision(e){
  e.preventDefault();if(!isManagement||!app?.id||!chosen?.interview?.id)return;
  B(true);E("");N("");
  try{
   const payload={application_id:app.id,...decision,approved_salary:decision.approved_salary===""?null:Number(decision.approved_salary),probation_months:decision.probation_required?Number(decision.probation_months):null,joining_date:decision.joining_date||null,decided_by:session.user.id};
   let result;
   if(existingApproval){result=await db.from("recruitment_management_approvals").update(payload).eq("id",existingApproval.id);}
   else{result=await db.from("recruitment_management_approvals").insert(payload);}
   if(result.error)throw result.error;
   const stage=decision.decision==="selected"?"selected":decision.decision==="rejected"?"rejected":decision.decision==="hold"?"on_hold":"interview_scheduled";
   const {error:stageError}=await db.from("recruitment_applications").update({stage}).eq("id",app.id);if(stageError)throw stageError;
   N("Management decision recorded successfully.");await load();
  }catch(ex){E(ex.message||"Could not record management decision.");}finally{B(false);}
 }
 if(!session)return <main className="erv"><section>Sign in to continue. <a href="/login">Portal login</a></section></main>;
 if(!allowed)return <main className="erv"><section><h1>Access restricted</h1><p>Only HR, management and administrators can view evaluations.</p></section></main>;
 return <main className="erv">
  <header><div><small>CRESCENT CONTRACTORS · RECRUITMENT</small><h1>Interview evaluations</h1><p>Review submitted assessments and record management’s final decision from this page.</p></div><nav><a href="/recruitment/interviews">Interview workspace</a><a href="/recruitment/offers">Offer letters →</a></nav></header>
  {err&&<p className="erv-error">{err}</p>}{notice&&<p className="erv-success">{notice}</p>}
  <div className="erv-count"><b>{rows.length}</b><span>Submitted evaluations</span><button onClick={load} disabled={busy}>Refresh</button></div>
  <section className="erv-next-step"><div><small>RECRUITMENT WORKFLOW</small><h2>Review and decide</h2><p>Select an evaluation, review the interviewer’s assessment and proposed offer, then record the management decision below. Selected candidates can proceed to offer preparation.</p></div><nav><a href="/recruitment/offers">Open Offer Letters →</a></nav></section>
  <div className="erv-grid">
   <section className="erv-list"><h2>Submitted forms</h2>{rows.map(x=><button className={chosen?.id===x.id?"active":""} key={x.id} onClick={()=>C(x)}><b>{x.interview?.application?.candidate?.full_name||"Candidate"}</b><small>{x.interview?.application?.application_number} · {x.interview?.application?.opening?.title}</small><small>{x.interviewer?.full_name} · {x.submitted_at?new Date(x.submitted_at).toLocaleString("en-IN"):""}</small><em>{(x.evaluation?.recommendation||"").replaceAll("_"," ")}</em><small>Management: {approvals.find(a=>a.application_id===x.interview?.application?.id)?.decision||"Pending"}</small></button>)}{!rows.length&&<p>{busy?"Loading…":"No submitted evaluations yet."}</p>}</section>
<section className="erv-detail">{chosen?<><div style={{display:"flex",justifyContent:"flex-end"}}><button type="button" onClick={()=>printRecruitmentDocument("Interview evaluation",app?.candidate?.full_name||"Candidate",`<h2>Candidate & interview</h2><div class="row">${[["Candidate",app?.candidate?.full_name],["Application",app?.application_number],["Position",app?.opening?.title],["Round",chosen.interview?.round_number],["Interviewer",chosen.interviewer?.full_name],["Submitted",chosen.submitted_at?new Date(chosen.submitted_at).toLocaleString("en-IN"):"—"]].map(([l,x])=>`<div class="field"><div class="label">${escPrint(l)}</div><div class="value">${escPrint(x)}</div></div>`).join("")}</div><h2>Assessment scores</h2>${fields.map(([key,label])=>`<div class="score"><span>${escPrint(label)}</span><b>${escPrint(v[key]??"—")} / 5</b></div>`).join("")}<p><b>Total score: ${escPrint(v.total_score??fields.reduce((s,[key])=>s+Number(v[key]||0),0))} / 30</b></p><h2>Recommendation</h2><p>${escPrint((v.recommendation||"").replaceAll("_"," "))}</p><p><b>Technical interview:</b> ${v.technical_interview_required?"Required":"Not requested"}</p><h2>Observations</h2>${[["Overall comments",v.remarks],["Strengths",v.strengths],["Concerns",v.concerns]].map(([l,x])=>`<p><b>${escPrint(l)}</b><br>${escPrint(x||"Not provided")}</p>`).join("")}<h2>Proposed offer & joining details</h2><div class="row">${[["Proposed post",v.approved_post],["Site / Project",v.site_project],["Monthly gross salary",cash(v.monthly_gross_salary)],["PF",v.pf_applicability],["ESI",v.esi_applicability],["Joining date",v.date_of_joining],["Special conditions",v.special_conditions]].map(([l,x])=>`<div class="field"><div class="label">${escPrint(l)}</div><div class="value">${escPrint(x)}</div></div>`).join("")}</div><h2>Management decision</h2><div class="row">${[["Decision",existingApproval?.decision],["Approved designation",existingApproval?.approved_designation],["Approved salary",existingApproval?.approved_salary==null?"—":cash(existingApproval.approved_salary)],["Department",existingApproval?.department],["Project / site",existingApproval?.project_name],["Reporting authority",existingApproval?.reporting_authority],["Joining date",existingApproval?.joining_date],["Decision notes",existingApproval?.decision_notes]].map(([l,x])=>`<div class="field"><div class="label">${escPrint(l)}</div><div class="value">${escPrint(x)}</div></div>`).join("")}</div>`)}>Print evaluation</button></div><small>CONFIDENTIAL ASSESSMENT</small><h2>{app?.candidate?.full_name}</h2><p>{app?.opening?.title} · Application {app?.application_number} · Round {chosen.interview?.round_number}</p><p><b>Interviewer:</b> {chosen.interviewer?.full_name} · <b>Submitted:</b> {chosen.submitted_at?new Date(chosen.submitted_at).toLocaleString("en-IN"):"—"}</p>
    <h3>Assessment scores</h3>{fields.map(([key,label])=><div className="erv-score" key={key}><span>{label}</span><b>{v[key]??"—"} / 5</b></div>)}<div className="erv-total">Total score <b>{v.total_score??fields.reduce((s,[key])=>s+Number(v[key]||0),0)} / 30</b></div>
    <h3>Recommendation</h3><b>{(v.recommendation||"").replaceAll("_"," ")}</b><p><b>Separate technical interview:</b> {v.technical_interview_required?"Required":"Not requested"}</p>
    <h3>Observations</h3><p><b>Overall comments</b><br/>{v.remarks||"Not provided"}</p><p><b>Strengths</b><br/>{v.strengths||"Not provided"}</p><p><b>Concerns</b><br/>{v.concerns||"Not provided"}</p>
    <h3>Proposed offer & joining details</h3><div className="erv-offer">{[["Proposed post",v.approved_post],["Site / Project",v.site_project],["Monthly gross salary",cash(v.monthly_gross_salary)],["PF",v.pf_applicability],["ESI",v.esi_applicability],["Joining date",v.date_of_joining],["Special conditions",v.special_conditions]].map(([label,value])=><div key={label}><small>{label}</small><b>{value||"Not provided"}</b></div>)}</div>
    {isManagement&&<form className="erv-decision" onSubmit={recordDecision}><div className="erv-decision-head"><small>MANAGEMENT ONLY</small><h3>Record management decision</h3><p>Fields are pre-filled from this interviewer’s evaluation. Management may revise them before saving.</p></div><label>Final decision<select required value={decision.decision} onChange={e=>D({...decision,decision:e.target.value})}><option value="selected">Select candidate</option><option value="rejected">Reject</option><option value="hold">Hold</option><option value="further_interview">Further interview</option></select></label><div className="erv-form-grid"><label>Approved designation<input value={decision.approved_designation} onChange={e=>D({...decision,approved_designation:e.target.value})}/></label><label>Approved monthly salary (₹)<input type="number" min="0" value={decision.approved_salary} onChange={e=>D({...decision,approved_salary:e.target.value})}/></label><label>Department<input value={decision.department} onChange={e=>D({...decision,department:e.target.value})}/></label><label>Project / site<input value={decision.project_name} onChange={e=>D({...decision,project_name:e.target.value})}/></label><label>Reporting authority<input value={decision.reporting_authority} onChange={e=>D({...decision,reporting_authority:e.target.value})}/></label><label>Joining date<input type="date" value={decision.joining_date} onChange={e=>D({...decision,joining_date:e.target.value})}/></label></div><label className="erv-check"><input type="checkbox" checked={!!decision.probation_required} onChange={e=>D({...decision,probation_required:e.target.checked})}/> Probation required</label>{decision.probation_required&&<label>Probation period (months)<input type="number" min="1" value={decision.probation_months} onChange={e=>D({...decision,probation_months:e.target.value})}/></label>}<label>Approved conditions<textarea rows="3" value={decision.conditions} onChange={e=>D({...decision,conditions:e.target.value})}/></label><label>Management decision notes<textarea rows="3" value={decision.decision_notes} onChange={e=>D({...decision,decision_notes:e.target.value})}/></label><button disabled={busy}>{existingApproval?"Update management decision":"Record management decision"}</button></form>}
   </>:<p>Select a submitted evaluation to review it and record management’s decision.</p>}</section>
  </div><footer>Crescent Contractors · Confidential HR records</footer>
 </main>;
}
