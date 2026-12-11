import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
const admin = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Recruitment response service is not configured.");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
};
const digest = token => createHash("sha256").update(token).digest("hex");
const validToken = token => typeof token==="string" && /^[a-f0-9]{64}$/i.test(token);

export async function GET(request) {
  try {
    const token=new URL(request.url).searchParams.get("token");
    if(!validToken(token)) return NextResponse.json({error:"This invitation link is invalid."},{status:400});
    const db=admin();
    const {data,error}=await db.from("recruitment_interviews")
      .select("id,scheduled_at,interview_mode,venue,meeting_url,candidate_response,attendance_status,application:recruitment_applications(application_number,candidate:recruitment_candidates(full_name),opening:recruitment_openings(title))")
      .eq("invitation_token_hash",digest(token)).gt("invitation_expires_at",new Date().toISOString()).maybeSingle();
    if(error) throw error;
    if(!data) return NextResponse.json({error:"This invitation has expired or is no longer valid."},{status:404});
    return NextResponse.json({invitation:{candidate_name:data.application?.candidate?.full_name,opening_title:data.application?.opening?.title,scheduled_at:data.scheduled_at,interview_mode:data.interview_mode,venue:data.venue,meeting_url:data.meeting_url,response:data.candidate_response}});
  } catch(e) { return NextResponse.json({error:e.message||"Unable to load invitation."},{status:500}); }
}

export async function POST(request) {
  try {
    const body=await request.json();
    if(!validToken(body.token)||!["accepted","declined","reschedule_requested"].includes(body.response))
      return NextResponse.json({error:"Invalid invitation response."},{status:400});
    const db=admin(), now=new Date().toISOString();
    const {data,error}=await db.from("recruitment_interviews").update({candidate_response:body.response,updated_at:now})
      .eq("invitation_token_hash",digest(body.token)).gt("invitation_expires_at",now).eq("candidate_response","pending")
      .select("id").maybeSingle();
    if(error) throw error;
    if(!data) return NextResponse.json({error:"This invitation has expired or a response has already been recorded."},{status:409});
    return NextResponse.json({ok:true,message:"Your response has been recorded."});
  } catch(e) { return NextResponse.json({error:e.message||"Unable to save response."},{status:500}); }
}
