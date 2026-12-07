// Vercel cron: har roz agle 24 ghante ki classes ka email reminder
module.exports=async(req,res)=>{
 if(!process.env.CRON_SECRET||req.headers.authorization!==`Bearer ${process.env.CRON_SECRET}`)return res.status(401).end();
 const U=process.env.SUPABASE_URL,K=process.env.SUPABASE_SERVICE_KEY,h={apikey:K,Authorization:`Bearer ${K}`,"Content-Type":"application/json"};
 const now=new Date(),end=new Date(now.getTime()+864e5);
 const sel="id,title,starts_at,student:profiles!classes_student_id_fkey(name,email,timezone),teacher:profiles!classes_teacher_id_fkey(name,email,timezone)";
 const r=await fetch(`${U}/rest/v1/classes?select=${sel}&status=eq.scheduled&reminded=eq.false&starts_at=gte.${now.toISOString()}&starts_at=lt.${end.toISOString()}`,{headers:h});
 const list=await r.json();let sent=0;
 for(const c of list){
  for(const p of [c.student,c.teacher]){
   if(!p?.email)continue;
   const tz=p.timezone||"Asia/Karachi",when=new Date(c.starts_at).toLocaleString("en-GB",{timeZone:tz,dateStyle:"medium",timeStyle:"short"});
   await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,"Content-Type":"application/json"},
    body:JSON.stringify({from:process.env.FROM_EMAIL,to:p.email,subject:`Class reminder: ${c.title}`,html:`<p>Assalamu alaikum ${p.name},</p><p>Aap ki class <b>${c.title}</b> ${when} (${tz}) par hai.</p>`})});
   sent++}
  await fetch(`${U}/rest/v1/classes?id=eq.${c.id}`,{method:"PATCH",headers:h,body:JSON.stringify({reminded:true})})}
 res.json({classes:list.length,sent})};
