"use client";
import {useEffect,useMemo,useState} from "react";
import "./evaluation.css";

const ratingFields=[
 ["technical_rating","Technical knowledge"],
 ["experience_rating","Relevant experience"],
 ["communication_rating","Communication"],
 ["problem_solving_rating","Planning / Problem solving"],
 ["leadership_teamwork_rating","Leadership / Teamwork"],
 ["attitude_suitability_rating","Attitude / Suitability"],
];
const initial={
 technical_test_required:"not_required",technical_test_score:"",technical_test_total:"",technical_test_remarks:"",
 technical_rating:3,experience_rating:3,communication_rating:3,problem_solving_rating:3,
 leadership_teamwork_rating:3,attitude_suitability_rating:3,strengths:"",concerns:"",remarks:"",recommendation:"hold"
};
export default function InterviewerEvaluationPage(){
 const [token,setToken]=useState(""),[info,setInfo]=useState(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[form,setForm]=useState(initial);
 const total=useMemo(()=>ratingFields.reduce((sum,[key])=>sum+Number(form[key]||0),0),[form]);
 useEffect(()=>{const t=new URLSearchParams(window.location.search).get("token")||"";setToken(t);if(!t)return;fetch("/api/recruitment/interviewer-evaluation?token="+encodeURIComponent(t),{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error);setInfo(d);}).catch(e=>setError(e.message));},[]);
 function change(key,value){setForm(prev=>({...prev,[key]:value}));}
 async function submit(e){e.preventDefault();setBusy(true);setError("");setNotice("");try{const r=await fetch("/api/recruitment/interviewer-evaluation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...form,...Object.fromEntries(ratingFields.map(([k])=>[[k],Number(form[k])])),token,total_score:total})});const d=await r.json();if(!r.ok)throw new Error(d.error);setNotice(d.message);setInfo(null);}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <main className="ie-shell"><section className="ie-card"><header className="ie-header"><div className="ie-brand">CRESCENT CONTRACTORS PVT. LTD.</div><div className="ie-kicker">CONFIDENTIAL · INTERNAL HR DOCUMENT</div><h1>Interview Evaluation</h1><p>Independent assessment of the candidate</p></header>
 {error&&<div className="ie-alert ie-error">{error}</div>}{notice&&<div className="ie-success"><span>✓</span><h2>Evaluation submitted</h2><p>{notice}</p></div>}
 {info&&<><div className="ie-meta"><div><span>Candidate</span><strong>{info.candidate||"—"}</strong></div><div><span>Post applied for</span><strong>{info.position||"—"}</strong></div><div><span>Interview round</span><strong>{info.round||"—"}</strong></div><div><span>Interviewer</span><strong>{info.interviewer||"—"}</strong></div><div><span>Interview date / time</span><strong>{info.scheduled_at?new Date(info.scheduled_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"—"}</strong></div><div><span>Mode / venue</span><strong>{info.mode==="online"?(info.meeting_url?"Online interview":"Online"):info.venue||"In person"}</strong></div></div>
 <form onSubmit={submit}>
 <section className="ie-section"><div className="ie-section-title"><b>02</b><div><h2>Technical test</h2><p>Complete this section where applicable.</p></div></div><div className="ie-grid two"><label>Test requirement<select value={form.technical_test_required} onChange={e=>change("technical_test_required",e.target.value)}><option value="required">Required</option><option value="not_required">Not required</option></select></label>{form.technical_test_required==="required"&&<><label>Score obtained<input type="number" min="0" step="any" value={form.technical_test_score} onChange={e=>change("technical_test_score",e.target.value)} placeholder="Score"/></label><label>Total marks<input type="number" min="1" step="any" value={form.technical_test_total} onChange={e=>change("technical_test_total",e.target.value)} placeholder="Maximum marks"/></label><label className="ie-span">Test remarks<textarea value={form.technical_test_remarks} onChange={e=>change("technical_test_remarks",e.target.value)}/></label></>}</div></section>
 <section className="ie-section"><div className="ie-section-title"><b>03</b><div><h2>Personal interview & evaluation</h2><p>Rate each criterion from 1 (poor) to 5 (excellent).</p></div></div><div className="ie-ratings">{ratingFields.map(([key,label],i)=><div className="ie-rating" key={key}><div><small>{String(i+1).padStart(2,"0")}</small><strong>{label}</strong></div><select aria-label={label} value={form[key]} onChange={e=>change(key,Number(e.target.value))}>{[1,2,3,4,5].map(n=><option value={n} key={n}>{n} / 5</option>)}</select></div>)}</div><div className="ie-score"><div><span>Total score</span><strong>{total} <small>/ 30</small></strong></div><div className="ie-score-track"><i style={{width:(total/30*100)+"%"}}/></div></div>
 <div className="ie-grid two ie-comments"><label>Interview comments<textarea value={form.remarks} onChange={e=>change("remarks",e.target.value)} required placeholder="Record your interview observations…"/></label><div className="ie-comment-stack"><label>Key strengths<textarea value={form.strengths} onChange={e=>change("strengths",e.target.value)} placeholder="Candidate's strengths…"/></label><label>Concerns / development areas<textarea value={form.concerns} onChange={e=>change("concerns",e.target.value)} placeholder="Areas requiring attention…"/></label></div></div>
 <label className="ie-recommend-label">Interviewer recommendation</label><div className="ie-recommend">{[["recommended","Select"],["hold","Hold"],["not_recommended","Reject"],["re_interview","Re-interview"]].map(([v,l])=><label className={form.recommendation===v?"active":""} key={v}><input type="radio" name="recommendation" value={v} checked={form.recommendation===v} onChange={()=>change("recommendation",v)}/><span>{l}</span></label>)}</div></section>
 <div className="ie-submit"><p>Your evaluation will be submitted confidentially to HR. Final selection and appointment approval remain with management.</p><button disabled={busy}>{busy?"Submitting evaluation…":"Submit evaluation to HR"} <span>→</span></button></div>
 </form><footer>CONFIDENTIAL • FOR INTERNAL HR USE ONLY</footer></>}
 </section></main>;
}
