"use client";
import {useEffect,useState} from "react";
import "./offer.css";
export default function CandidateOfferPage(){
 const [token,setToken]=useState(""),[offer,setOffer]=useState(null),[otp,setOtp]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[accepted,setAccepted]=useState(false);
 useEffect(()=>{const t=new URLSearchParams(window.location.search).get("token")||"";setToken(t);if(t)fetchOffer(t);},[]);
 async function fetchOffer(t){setBusy(true);try{const r=await fetch("/api/recruitment/offer?token="+encodeURIComponent(t));const j=await r.json();if(!r.ok)throw new Error(j.error);setOffer(j.offer)}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function act(action){setBusy(true);setError("");setNotice("");try{const r=await fetch("/api/recruitment/offer",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,action,otp,consent:accepted})});const j=await r.json();if(!r.ok)throw new Error(j.error);setNotice(j.message+(j.acceptance_reference?" Reference: "+j.acceptance_reference:""));if(action==="accept")setOffer(null)}catch(e){setError(e.message)}finally{setBusy(false)}}
 const terms=offer?.terms||{};
 return <main className="candidate-offer"><section className="candidate-offer-card"><p className="candidate-eyebrow">CRESCENT CONTRACTORS · CAREERS</p><h1>Employment offer</h1>
 {busy&&!offer&&!error&&<p>Loading your offer…</p>}{error&&<p className="candidate-error">{error}</p>}{notice&&<p className="candidate-notice">{notice}</p>}
 {offer&&<><p>Hello {offer.candidate_name},</p><p>Please review the approved employment terms below.</p><div className="candidate-terms">
 <div><small>Offer number</small><strong>{offer.offer_number}</strong></div><div><small>Position</small><strong>{terms.designation||offer.opening_title||"—"}</strong></div><div><small>Department</small><strong>{terms.department||"—"}</strong></div><div><small>Salary</small><strong>{terms.salary==null?"To be confirmed":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(terms.salary)}</strong></div><div><small>Project / Site</small><strong>{terms.project_name||"—"}</strong></div><div><small>Joining date</small><strong>{terms.joining_date?new Date(terms.joining_date+"T00:00:00").toLocaleDateString("en-IN"):"—"}</strong></div><div><small>Reporting authority</small><strong>{terms.reporting_authority||"—"}</strong></div><div><small>Probation</small><strong>{terms.probation_required?((terms.probation_months||"") +" months"):"Not required"}</strong></div></div>
 {terms.conditions&&<div className="candidate-conditions"><strong>Additional conditions</strong><p>{terms.conditions}</p></div>}
 <div className="candidate-otp"><button disabled={busy} onClick={()=>act("request_otp")}>Send OTP to my WhatsApp</button><label>6-digit OTP<input inputMode="numeric" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="Enter OTP"/></label><label className="candidate-consent"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> I have read and agree to the employment terms stated in this offer.</label><button disabled={busy||otp.length!==6||!accepted} onClick={()=>act("accept")}>Verify OTP & accept offer</button></div>
 <p className="candidate-expiry">Offer link expires: {new Date(offer.expires_at).toLocaleString("en-IN")}. OTP expires five minutes after issue.</p></>}
 </section></main>;
}
