"use client";
import {useEffect,useState,Suspense} from "react";
import {useSearchParams} from "next/navigation";
import "./response.css";
function InterviewResponseContent(){
 const params=useSearchParams(),token=params.get("token");
 const [invitation,setInvitation]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState("");
 useEffect(()=>{if(!token)return;fetch("/api/recruitment/interview-response?token="+encodeURIComponent(token)).then(r=>r.json().then(d=>({ok:r.ok,d}))).then(({ok,d})=>{if(!ok)throw new Error(d.error);setInvitation(d.invitation)}).catch(e=>setError(e.message));},[token]);
 async function respond(response){setBusy(true);setError("");try{const r=await fetch("/api/recruitment/interview-response",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,response})});const d=await r.json();if(!r.ok)throw new Error(d.error);setDone(d.message);setInvitation({...invitation,response});}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <main className="ir-shell"><section className="ir-card"><small>CRESCENT CONTRACTORS</small><h1>Interview invitation</h1>{error&&<p className="ir-error">{error}</p>}{!invitation&&!error&&<p>Loading invitation…</p>}{invitation&&<><p>Hello {invitation.candidate_name},</p><h2>{invitation.opening_title}</h2><p><b>Date & time:</b> {new Date(invitation.scheduled_at).toLocaleString("en-IN")}</p><p><b>Mode:</b> {invitation.interview_mode==="online"?"Online":"In person"}</p>{invitation.venue&&<p><b>Venue:</b> {invitation.venue}</p>}{invitation.meeting_url&&<p><b>Meeting link:</b> <a href={invitation.meeting_url}>{invitation.meeting_url}</a></p>}<p><b>Current response:</b> {invitation.response}</p>{done&&<p className="ir-success">{done}</p>}{invitation.response==="pending"&&!done&&<div className="ir-actions"><button disabled={busy} onClick={()=>respond("accepted")}>Accept interview</button><button disabled={busy} onClick={()=>respond("declined")}>Decline</button><button disabled={busy} onClick={()=>respond("reschedule_requested")}>Request reschedule</button></div>}</>}</section></main>;
}

export default function InterviewResponsePage(){return <Suspense fallback={<main className="ir-shell"><section className="ir-card">Loading invitation…</section></main>}><InterviewResponseContent /></Suspense>;}
