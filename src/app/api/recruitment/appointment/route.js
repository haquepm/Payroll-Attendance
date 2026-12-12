import { NextResponse } from "next/server";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
const admin = () => {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey=process.env.SUPABASE_SECRET_KEY;
  const legacyKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||(!secretKey&&!legacyKey)) throw new Error("Appointment service is not configured.");

  // Modern sb_secret_ keys are API keys, not JWTs. Send them as apikey only.
  if(secretKey){
    const secureFetch = (input, init = {}) => {
      const headers = new Headers(input instanceof Request ? input.headers : undefined);
      new Headers(init.headers).forEach((value,name)=>headers.set(name,value));
      headers.delete("Authorization");
      headers.set("apikey",secretKey);
      return fetch(input,{...init,headers});
    };
    return createClient(url,secretKey,{
      auth:{persistSession:false,autoRefreshToken:false},
      global:{fetch:secureFetch}
    });
  }

  // Backward compatibility for projects still using the legacy service-role JWT.
  return createClient(url,legacyKey,{auth:{persistSession:false,autoRefreshToken:false}});
};
const userAuth = () => {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key) throw new Error("Appointment authentication is not configured.");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
};
const sha=value=>createHash("sha256").update(value).digest("hex");

export async function POST(request) {
  try {
    const authorization=request.headers.get("authorization")||"";
    const token=authorization.startsWith("Bearer ")?authorization.slice(7):"";
    if(!token) return NextResponse.json({error:"Sign in is required."},{status:401});
    const db=admin();
    const authDb=userAuth();
    const {data:{user},error:authError}=await authDb.auth.getUser(token);
    if(authError||!user) return NextResponse.json({error:"Your session is invalid. Sign in again."},{status:401});
    const {data:profile,error:profileError}=await db.from("user_profiles").select("role,is_active").eq("user_id",user.id).maybeSingle();
    if(profileError) throw profileError;
    if(!profile?.is_active||!["admin","hr"].includes(profile.role)) return NextResponse.json({error:"Only HR and administrators can issue appointments."},{status:403});

    const body=await request.json();
    if(typeof body.offer_id!=="string") return NextResponse.json({error:"A valid accepted offer is required."},{status:400});
    const {data:offer,error:offerError}=await db.from("offer_letters").select("id,application_id,status,offer_number,application:recruitment_applications(candidate:recruitment_candidates(full_name,mobile_number,whatsapp_number,email))").eq("id",body.offer_id).maybeSingle();
    if(offerError) throw offerError;
    if(!offer||offer.status!=="accepted") return NextResponse.json({error:"Only an accepted offer can receive an appointment."},{status:409});
    const {data:version,error:versionError}=await db.from("offer_letter_versions").select("approved_terms_snapshot").eq("offer_id",offer.id).order("version_number",{ascending:false}).limit(1).single();
    if(versionError) throw versionError;

    const raw=randomBytes(32).toString("hex");
    const appointmentNumber="CC-APT-"+new Date().getFullYear()+"-"+randomUUID().slice(0,8).toUpperCase();
    const candidate=offer.application?.candidate;
    const phone=candidate?.whatsapp_number||candidate?.mobile_number||null;
    const origin=new URL(request.url).origin;
    const joiningUrl=origin+"/recruitment/joining?token="+raw;
    const terms=version.approved_terms_snapshot||{};
    const snapshot={candidate_name:candidate?.full_name,mobile_number:candidate?.mobile_number,whatsapp_number:candidate?.whatsapp_number,email:candidate?.email,designation:terms.designation,department:terms.department,project_name:terms.project_name,joining_date:terms.joining_date};
    const {data:issued,error:rpcError}=await db.rpc("issue_recruitment_appointment",{
      p_application_id:offer.application_id,p_offer_id:offer.id,p_appointment_number:appointmentNumber,
      p_issued_by:user.id,p_access_token_hash:sha(raw),
      p_access_token_expires_at:new Date(Date.now()+14*86400000).toISOString(),
      p_prefilled_snapshot:snapshot,p_recipient_phone:phone,p_joining_url:joiningUrl
    });
    if(rpcError) throw rpcError;
    if(!Array.isArray(issued)||!issued[0]?.appointment_id) throw new Error("Appointment issuance did not return a confirmation.");
    return NextResponse.json({ok:true,appointment_number:appointmentNumber,message:"Appointment and joining form were created atomically. WhatsApp delivery is queued, not yet sent."});
  } catch(error) {
    return NextResponse.json({error:error.message||"Could not issue appointment."},{status:500});
  }
}
