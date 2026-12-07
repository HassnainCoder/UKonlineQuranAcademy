// 8x8 JaaS (production Jitsi) ke liye signed token. Env set na ho to app free meet.jit.si par chalti rahegi.
const crypto=require("crypto");
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
module.exports=async(req,res)=>{
 const {JAAS_APP_ID:app,JAAS_KEY_ID:kid,JAAS_PRIVATE_KEY:pk,SUPABASE_URL:U,SUPABASE_ANON_KEY:A}=process.env;
 if(!app||!kid||!pk)return res.status(501).json({error:"JaaS not configured"});
 const room=String(req.query.room||"");
 if(!/^[a-f0-9]{32}$/.test(room))return res.status(400).json({error:"bad room"});
 const h={apikey:A,Authorization:req.headers.authorization||""};
 const ur=await fetch(`${U}/auth/v1/user`,{headers:h});if(!ur.ok)return res.status(401).json({error:"login required"});
 const user=await ur.json();
 // RLS: user ko sirf apni class milti hai (admin ko sab)
 const cr=await (await fetch(`${U}/rest/v1/classes?select=id&room=eq.${room}`,{headers:h})).json();
 if(!cr.length)return res.status(403).json({error:"not your class"});
 const pr=await (await fetch(`${U}/rest/v1/profiles?select=name,role&id=eq.${user.id}`,{headers:h})).json();
 const p=pr[0]||{name:"Guest",role:"student"},now=Math.floor(Date.now()/1000);
 const head=b64({alg:"RS256",kid,typ:"JWT"}),body=b64({aud:"jitsi",iss:"chat",sub:app,room:"*",nbf:now-10,exp:now+7200,
  context:{user:{id:user.id,name:p.name,moderator:String(p.role==="teacher"||p.role==="admin")},features:{recording:"false",livestreaming:"false"}}});
 const sig=crypto.createSign("RSA-SHA256").update(`${head}.${body}`).sign(pk.replace(/\\n/g,"\n"),"base64url");
 res.json({url:`https://8x8.vc/${app}/NoorQuran-${room}?jwt=${head}.${body}.${sig}`});};
