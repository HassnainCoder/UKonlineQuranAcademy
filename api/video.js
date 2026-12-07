// Free meet.jit.si is used by the browser when JaaS credentials are not configured.
// This endpoint only issues a signed 8x8 JaaS URL when JaaS is configured.
const crypto=require("crypto");
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
module.exports=async(req,res)=>{
 if(req.method!=="GET")return res.status(405).json({error:"method not allowed"});
 const {JAAS_APP_ID:app,JAAS_KEY_ID:kid,JAAS_PRIVATE_KEY:pk,SUPABASE_URL:U,SUPABASE_ANON_KEY:A}=process.env;
 if(!app||!kid||!pk)return res.status(501).json({error:"JaaS not configured; browser will use free meet.jit.si"});
 if(!U||!A)return res.status(503).json({error:"Supabase server configuration missing"});
 const room=String(req.query.room||"");
 if(!/^[a-f0-9]{32}$/.test(room))return res.status(400).json({error:"bad room"});
 const authorization=req.headers.authorization||"";
 if(!/^Bearer\s+\S+$/i.test(authorization))return res.status(401).json({error:"login required"});
 const headers={apikey:A,Authorization:authorization};
 try{
  const userResponse=await fetch(`${U}/auth/v1/user`,{headers});
  if(!userResponse.ok)return res.status(401).json({error:"login required"});
  const user=await userResponse.json();
  const classResponse=await fetch(`${U}/rest/v1/classes?select=id,status&room=eq.${room}&status=eq.scheduled`,{headers});
  if(!classResponse.ok)return res.status(502).json({error:"Could not verify class access"});
  const classes=await classResponse.json();
  if(!Array.isArray(classes)||classes.length!==1)return res.status(403).json({error:"not allowed to join this class"});
  const profileResponse=await fetch(`${U}/rest/v1/profiles?select=name,role&id=eq.${encodeURIComponent(user.id)}`,{headers});
  if(!profileResponse.ok)return res.status(502).json({error:"Could not verify profile"});
  const profiles=await profileResponse.json();
  const profile=profiles[0]||{name:"Student",role:"student"};
  const now=Math.floor(Date.now()/1000);
  const header=b64({alg:"RS256",kid,typ:"JWT"});
  const payload=b64({aud:"jitsi",iss:"chat",sub:app,room:"NoorQuran-"+room,nbf:now-10,exp:now+7200,
   context:{user:{id:user.id,name:profile.name||"Academy User",moderator:String(profile.role==="teacher"||profile.role==="admin")},features:{recording:"false",livestreaming:"false"}}});
  const privateKey=pk.replace(/\\n/g,"\n");
  const signature=crypto.createSign("RSA-SHA256").update(`${header}.${payload}`).sign(privateKey,"base64url");
  return res.status(200).json({url:`https://8x8.vc/${app}/NoorQuran-${room}?jwt=${header}.${payload}.${signature}`});
 }catch(error){
  return res.status(500).json({error:"Unable to create secure meeting"});
 }
};