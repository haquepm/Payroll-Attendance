"use client";
import "./recruitment.css";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const emptyOpening = {
  title: "", department: "", employment_type: "full_time", vacancies_total: 1,
  qualification: "", specialisation: "", experience_min: 0, experience_max: "",
  salary_min: "", salary_max: "", project_name: "", job_description: "", closing_date: ""
};
const emptyCandidate = {
  full_name: "", mobile_number: "", whatsapp_number: "", email: "", qualification: "",
  specialisation: "", total_experience: "", current_employer: "", current_designation: "",
  current_salary: "", expected_salary: "", notice_period_days: "", source: ""
};
const makeRef = (prefix) => prefix + "-" + new Date().getFullYear() + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();

export default function RecruitmentPage() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [openings, setOpenings] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [applications, setApplications] = useState([]);
  const [openingForm, setOpeningForm] = useState(emptyOpening);
  const [candidateForm, setCandidateForm] = useState(emptyCandidate);
  const [editingCandidate, setEditingCandidate] = useState(null);
  const [contactForm, setContactForm] = useState({ mobile_number: "", whatsapp_number: "" });
  const [selectedOpening, setSelectedOpening] = useState("");
  const [activeTab, setActiveTab] = useState("openings");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!supabase) { setAuthReady(true); setAuthError("Supabase environment variables are not configured."); return; }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) setSession(data.session); })
      .catch((e) => { if (alive) setAuthError(e.message); })
      .finally(() => { if (alive) setAuthReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) setProfile(null);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let alive = true;
    async function loadProfile() {
      if (!session?.user) { setProfile(null); return; }
      const { data, error: profileError } = await supabase.from("user_profiles")
        .select("role,is_active,full_name").eq("user_id", session.user.id).maybeSingle();
      if (!alive) return;
      if (profileError) { setError("Could not verify portal access: " + profileError.message); setProfile(null); return; }
      setProfile(data || null);
    }
    loadProfile();
    return () => { alive = false; };
  }, [session?.user?.id]);

  const canManage = !!(profile?.is_active && ["admin", "hr"].includes(profile.role));
  const canView = !!(profile?.is_active && ["admin", "hr", "management"].includes(profile.role));

  const loadData = useCallback(async () => {
    if (!canView || !supabase) return;
    setBusy(true); setError("");
    try {
      const [o, c, a] = await Promise.all([
        supabase.from("recruitment_openings").select("*").order("created_at", { ascending: false }),
        supabase.from("recruitment_candidates").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("recruitment_applications").select("id,application_number,opening_id,candidate_id,stage,applied_at").order("applied_at", { ascending: false }).limit(1000)
      ]);
      if (o.error) throw o.error;
      if (c.error) throw c.error;
      if (a.error) throw a.error;
      setOpenings(o.data || []); setCandidates(c.data || []); setApplications(a.data || []);
      if (!selectedOpening && o.data?.length) setSelectedOpening(o.data[0].id);
    } catch (e) { setError(e.message || "Could not load recruitment data."); }
    finally { setBusy(false); }
  }, [canView, selectedOpening]);

  useEffect(() => { loadData(); }, [loadData]);

  async function signIn(e) {
    e.preventDefault(); setAuthError("");
    if (!supabase) return setAuthError("Supabase is not configured.");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) setAuthError(signInError.message);
    else setPassword("");
  }

  async function createOpening(e) {
    e.preventDefault();
    if (!canManage || !session?.user?.id) {
      setError("Your account does not have permission to create manpower openings.");
      return;
    }
    if (!openingForm.title.trim() || !openingForm.department.trim() || !openingForm.qualification.trim()) {
      setError("Please enter the job title, department and required qualification.");
      return;
    }
    const vacancies = Number(openingForm.vacancies_total);
    const minExperience = Number(openingForm.experience_min || 0);
    const maxExperience = openingForm.experience_max === "" ? null : Number(openingForm.experience_max);
    const minSalary = openingForm.salary_min === "" ? null : Number(openingForm.salary_min);
    const maxSalary = openingForm.salary_max === "" ? null : Number(openingForm.salary_max);
    if (!Number.isInteger(vacancies) || vacancies < 1) {
      setError("Vacancies must be at least 1.");
      return;
    }
    if (maxExperience !== null && maxExperience < minExperience) {
      setError("Maximum experience cannot be less than minimum experience.");
      return;
    }
    if (minSalary !== null && maxSalary !== null && maxSalary < minSalary) {
      setError("Maximum salary cannot be less than minimum salary.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = {
        ...openingForm,
        title: openingForm.title.trim(),
        department: openingForm.department.trim(),
        qualification: openingForm.qualification.trim(),
        opening_number: makeRef("OPEN"),
        vacancies_total: vacancies,
        experience_min: minExperience,
        experience_max: maxExperience,
        salary_min: minSalary,
        salary_max: maxSalary,
        closing_date: openingForm.closing_date || null,
        status: "open",
        created_by: session.user.id
      };
      const { data, error: insertError } = await supabase
        .from("recruitment_openings").insert(payload).select("id,opening_number").single();
      if (insertError) throw insertError;
      setOpeningForm(emptyOpening);
      setNotice(`Opening ${data.opening_number} created successfully.`);
      await loadData();
    } catch (e) {
      setError(e?.message || "Could not create opening. Please check your access and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function addCandidate(e) {
    e.preventDefault(); if (!canManage || !selectedOpening) return;
    setBusy(true); setError(""); setNotice("");
    let candidateId = null;
    try {
      const payload = {
        ...candidateForm,
        candidate_number: makeRef("CND"),
        total_experience: candidateForm.total_experience === "" ? null : Number(candidateForm.total_experience),
        current_salary: candidateForm.current_salary === "" ? null : Number(candidateForm.current_salary),
        expected_salary: candidateForm.expected_salary === "" ? null : Number(candidateForm.expected_salary),
        notice_period_days: candidateForm.notice_period_days === "" ? null : Number(candidateForm.notice_period_days),
        created_by: session.user.id
      };
      const { data, error: candidateError } = await supabase.from("recruitment_candidates").insert(payload).select("id").single();
      if (candidateError) throw candidateError;
      candidateId = data.id;
      const { error: appError } = await supabase.from("recruitment_applications").insert({
        application_number: makeRef("APP"), opening_id: selectedOpening, candidate_id: candidateId, stage: "registered"
      });
      if (appError) throw appError;
      setCandidateForm(emptyCandidate); setNotice("Candidate profile and application created."); await loadData();
    } catch (e) {
      setError((e.message || "Could not add candidate.") + (candidateId ? " Candidate profile was created; check applications before retrying." : ""));
    } finally { setBusy(false); }
  }

  async function saveCandidateContacts(e) {
    e.preventDefault();
    if (!canManage || !editingCandidate) return;
    const mobile = contactForm.mobile_number.trim();
    const whatsapp = contactForm.whatsapp_number.trim();
    const validPhone = value => !value || (value.replace(/\\D/g, "").length >= 10 && value.replace(/\\D/g, "").length <= 15);
    if (!mobile) { setError("Mobile number is required."); return; }
    if (!validPhone(mobile) || !validPhone(whatsapp)) { setError("Enter valid phone numbers with 10 to 15 digits."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: updateError } = await supabase.from("recruitment_candidates")
        .update({ mobile_number: mobile, whatsapp_number: whatsapp || null })
        .eq("id", editingCandidate.id);
      if (updateError) throw updateError;
      setEditingCandidate(null);
      setNotice(`Contact numbers updated for ${editingCandidate.full_name}.`);
      await loadData();
    } catch (e) { setError(e.message || "Could not update candidate contact numbers."); }
    finally { setBusy(false); }
  }

  const visibleOpenings = useMemo(() => openings.filter(o => !search || [o.opening_number,o.title,o.department,o.project_name].join(" ").toLowerCase().includes(search.toLowerCase())), [openings, search]);
  const appCounts = useMemo(() => applications.reduce((acc, a) => { acc[a.opening_id] = (acc[a.opening_id] || 0) + 1; return acc; }, {}), [applications]);

  if (!authReady) return <main className="recruitment-shell"><p>Loading recruitment portal…</p></main>;
  if (!session) return <main className="recruitment-shell"><section className="recruitment-card recruitment-login"><p className="recruitment-eyebrow">CRESCENT CONTRACTORS</p><h1>Recruitment Portal</h1><p>Sign in with your existing HR portal account.</p><form onSubmit={signIn} className="recruitment-form"><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="recruitment-primary">Sign in</button>{authError&&<p className="recruitment-error">{authError}</p>}</form></section></main>;
  if (!canView && profile) return <main className="recruitment-shell"><section className="recruitment-card"><h1>Recruitment Portal</h1><p>This account does not have recruitment access. Contact HR administrator.</p><button onClick={()=>supabase.auth.signOut()} className="recruitment-secondary">Sign out</button></section></main>;

  return <main className="recruitment-shell">
    <header className="recruitment-header"><div><p className="recruitment-eyebrow">CRESCENT CONTRACTORS · HR MANAGEMENT</p><h1>Recruitment & Hiring</h1><p>Manage manpower openings and candidate applications.</p></div><div className="recruitment-header-actions"><span>{profile?.full_name || session.user.email}</span><button className="recruitment-secondary" onClick={()=>supabase.auth.signOut()}>Sign out</button></div></header>
    {error&&<div className="recruitment-alert recruitment-alert-error" role="alert">{error}</div>}{notice&&<div className="recruitment-toast" role="status" aria-live="polite"><span className="recruitment-toast-check">✓</span><span>{notice}</span></div>}
    <section className="recruitment-metrics">
      <article><span>Active openings</span><strong>{openings.filter(o=>o.status==="open").length}</strong></article>
      <article><span>Total vacancies</span><strong>{openings.filter(o=>o.status==="open").reduce((n,o)=>n+o.vacancies_total,0)}</strong></article>
      <article><span>Candidates</span><strong>{candidates.length}</strong></article>
      <article><span>Applications</span><strong>{applications.length}</strong></article>
    </section>
    <nav className="recruitment-tabs"><button className={activeTab==="openings"?"active":""} onClick={()=>setActiveTab("openings")}>Manpower Openings</button><button className={activeTab==="candidates"?"active":""} onClick={()=>setActiveTab("candidates")}>Candidates</button></nav>
    {activeTab==="openings"&&<section className="recruitment-grid">
      {canManage&&<form className="recruitment-card recruitment-form" onSubmit={createOpening}><div><p className="recruitment-eyebrow">MANPOWER PLANNING</p><h2>Create opening</h2></div>
        <label>Job title<input required value={openingForm.title} onChange={e=>setOpeningForm({...openingForm,title:e.target.value})} placeholder="e.g. Site Engineer"/></label>
        <div className="recruitment-two"><label>Department<input required value={openingForm.department} onChange={e=>setOpeningForm({...openingForm,department:e.target.value})}/></label><label>Vacancies<input type="number" min="1" required value={openingForm.vacancies_total} onChange={e=>setOpeningForm({...openingForm,vacancies_total:e.target.value})}/></label></div>
        <label>Qualification<input required value={openingForm.qualification} onChange={e=>setOpeningForm({...openingForm,qualification:e.target.value})}/></label>
        <label>Specialisation<input value={openingForm.specialisation} onChange={e=>setOpeningForm({...openingForm,specialisation:e.target.value})}/></label>
        <div className="recruitment-two"><label>Min. experience (years)<input type="number" min="0" step="0.5" value={openingForm.experience_min} onChange={e=>setOpeningForm({...openingForm,experience_min:e.target.value})}/></label><label>Max. experience (years)<input type="number" min="0" step="0.5" value={openingForm.experience_max} onChange={e=>setOpeningForm({...openingForm,experience_max:e.target.value})}/></label></div>
        <div className="recruitment-two"><label>Minimum salary (₹)<input type="number" min="0" value={openingForm.salary_min} onChange={e=>setOpeningForm({...openingForm,salary_min:e.target.value})}/></label><label>Maximum salary (₹)<input type="number" min="0" value={openingForm.salary_max} onChange={e=>setOpeningForm({...openingForm,salary_max:e.target.value})}/></label></div>
        <label>Project / site<input value={openingForm.project_name} onChange={e=>setOpeningForm({...openingForm,project_name:e.target.value})}/></label>
        <label>Job description<textarea rows="3" value={openingForm.job_description} onChange={e=>setOpeningForm({...openingForm,job_description:e.target.value})}/></label>
        <label>Closing date<input type="date" value={openingForm.closing_date} onChange={e=>setOpeningForm({...openingForm,closing_date:e.target.value})}/></label>
        <button type="submit" className="recruitment-primary" disabled={busy || !canManage}>{busy ? "Creating opening…" : "Create opening"}</button>
      </form>}
      <section className="recruitment-card"><div className="recruitment-list-head"><div><p className="recruitment-eyebrow">OPENING REGISTER</p><h2>Manpower requirements</h2></div><button className="recruitment-secondary" onClick={loadData} disabled={busy}>Refresh</button></div><input className="recruitment-search" placeholder="Search openings…" value={search} onChange={e=>setSearch(e.target.value)}/>{busy&&<p>Loading…</p>}
        <div className="recruitment-table-wrap"><table className="recruitment-table"><thead><tr><th>Opening</th><th>Department</th><th>Vacancies</th><th>Applications</th><th>Status</th></tr></thead><tbody>{visibleOpenings.map(o=><tr key={o.id}><td><strong>{o.title}</strong><small>{o.opening_number}</small></td><td>{o.department}</td><td>{o.vacancies_total}</td><td>{appCounts[o.id]||0}</td><td><span className={"recruitment-status "+o.status}>{o.status.replace("_"," ")}</span></td></tr>)}{!visibleOpenings.length&&<tr><td colSpan="5">No openings found.</td></tr>}</tbody></table></div>
      </section>
    </section>}
    {activeTab==="candidates"&&<section className="recruitment-grid">
      {canManage&&<form className="recruitment-card recruitment-form" onSubmit={addCandidate}><div><p className="recruitment-eyebrow">CANDIDATE REGISTER</p><h2>Add shortlisted candidate</h2></div>
        <label>Opening<select required value={selectedOpening} onChange={e=>setSelectedOpening(e.target.value)}><option value="">Select opening</option>{openings.filter(o=>o.status==="open").map(o=><option key={o.id} value={o.id}>{o.opening_number} · {o.title}</option>)}</select></label>
        <label>Full name<input required value={candidateForm.full_name} onChange={e=>setCandidateForm({...candidateForm,full_name:e.target.value})}/></label>
        <div className="recruitment-two"><label>Mobile number<input required value={candidateForm.mobile_number} onChange={e=>setCandidateForm({...candidateForm,mobile_number:e.target.value})}/></label><label>WhatsApp number<input value={candidateForm.whatsapp_number} onChange={e=>setCandidateForm({...candidateForm,whatsapp_number:e.target.value})}/></label></div>
        <label>Email<input type="email" value={candidateForm.email} onChange={e=>setCandidateForm({...candidateForm,email:e.target.value})}/></label>
        <label>Qualification<input value={candidateForm.qualification} onChange={e=>setCandidateForm({...candidateForm,qualification:e.target.value})}/></label>
        <div className="recruitment-two"><label>Experience (years)<input type="number" min="0" step="0.5" value={candidateForm.total_experience} onChange={e=>setCandidateForm({...candidateForm,total_experience:e.target.value})}/></label><label>Expected salary (₹)<input type="number" min="0" value={candidateForm.expected_salary} onChange={e=>setCandidateForm({...candidateForm,expected_salary:e.target.value})}/></label></div>
        <label>Current employer<input value={candidateForm.current_employer} onChange={e=>setCandidateForm({...candidateForm,current_employer:e.target.value})}/></label>
        <label>Current designation<input value={candidateForm.current_designation} onChange={e=>setCandidateForm({...candidateForm,current_designation:e.target.value})}/></label>
        <div className="recruitment-two"><label>Current salary (₹)<input type="number" min="0" value={candidateForm.current_salary} onChange={e=>setCandidateForm({...candidateForm,current_salary:e.target.value})}/></label><label>Notice period (days)<input type="number" min="0" value={candidateForm.notice_period_days} onChange={e=>setCandidateForm({...candidateForm,notice_period_days:e.target.value})}/></label></div>
        <label>Source<input value={candidateForm.source} onChange={e=>setCandidateForm({...candidateForm,source:e.target.value})} placeholder="Referral, job portal, etc."/></label>
        <button className="recruitment-primary" disabled={busy||!selectedOpening}>Save candidate</button>
      </form>}
      <section className="recruitment-card"><div className="recruitment-list-head"><div><p className="recruitment-eyebrow">CANDIDATE PIPELINE</p><h2>Recent candidates</h2></div><button className="recruitment-secondary" onClick={loadData} disabled={busy}>Refresh</button></div><div className="recruitment-table-wrap"><table className="recruitment-table"><thead><tr><th>Candidate</th><th>Mobile</th><th>Qualification</th><th>Experience</th><th>Application stage</th>{canManage&&<th>Action</th>}</tr></thead><tbody>{candidates.map(c=>{const app=applications.find(a=>a.candidate_id===c.id);return <tr key={c.id}><td><strong>{c.full_name}</strong><small>{c.candidate_number}</small></td><td>{c.mobile_number}</td><td>{c.qualification||"—"}</td><td>{c.total_experience??"—"}</td><td>{app?.stage||"—"}</td>{canManage&&<td><button type="button" className="recruitment-secondary" onClick={()=>{setEditingCandidate(c);setContactForm({mobile_number:c.mobile_number||"",whatsapp_number:c.whatsapp_number||""});setError("");setNotice("");}}>Edit contacts</button></td>}</tr>;})}{!candidates.length&&<tr><td colSpan={canManage?6:5}>No candidates registered yet.</td></tr>}</tbody></table></div></section>
    </section>}
    {editingCandidate&&<div className="candidate-contact-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setEditingCandidate(null);}}><section className="candidate-contact-modal" role="dialog" aria-modal="true" aria-labelledby="candidate-contact-title"><div className="recruitment-list-head"><div><p className="recruitment-eyebrow">CANDIDATE CONTACT DETAILS</p><h2 id="candidate-contact-title">Edit contact numbers</h2><p>{editingCandidate.full_name} · {editingCandidate.candidate_number}</p></div><button type="button" className="recruitment-secondary" onClick={()=>setEditingCandidate(null)} disabled={busy}>Close</button></div><form className="recruitment-form" onSubmit={saveCandidateContacts}><label>Mobile number<input type="tel" inputMode="tel" autoComplete="tel" required value={contactForm.mobile_number} onChange={e=>setContactForm({...contactForm,mobile_number:e.target.value})} placeholder="Candidate mobile number"/></label><label>WhatsApp number<input type="tel" inputMode="tel" value={contactForm.whatsapp_number} onChange={e=>setContactForm({...contactForm,whatsapp_number:e.target.value})} placeholder="Leave blank if same as mobile / unavailable"/></label><p className="candidate-contact-hint">Use the country code where required. These details will be used for future recruitment communications.</p><div className="candidate-contact-actions"><button type="button" className="recruitment-secondary" onClick={()=>setEditingCandidate(null)} disabled={busy}>Cancel</button><button type="submit" className="recruitment-primary" disabled={busy}>{busy?"Saving…":"Save contact details"}</button></div></form></section></div>}
    <nav className="recruitment-footer recruitment-workflow-nav"><a className="recruitment-nav-button" href="/recruitment/interviews">Interview &amp; selection <span>→</span></a><a className="recruitment-nav-button" href="/recruitment/offers">Offer letters <span>→</span></a><a className="recruitment-nav-button" href="/recruitment/onboarding">Appointment &amp; onboarding <span>→</span></a></nav>
    <footer className="recruitment-footer">Crescent Contractors · Recruitment Management</footer>
  </main>;
}
