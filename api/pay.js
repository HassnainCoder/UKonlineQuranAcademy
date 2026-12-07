// Optional Stripe Checkout (fetch se, koi npm package nahi). POST: session banata hai. GET ?session_id=: verify karke invoice paid karta hai.
module.exports=async(req,res)=>{
 const {STRIPE_SECRET_KEY:SK,SUPABASE_URL:U,SUPABASE_ANON_KEY:A,SUPABASE_SERVICE_KEY:K}=process.env;
 if(!SK)return res.status(501).json({error:"Online payment configure nahi hai"});
 const uh={apikey:A,Authorization:req.headers.authorization||""},sh={apikey:K,Authorization:"Bearer "+K,"Content-Type":"application/json"};
 const stripe=(p,o={})=>fetch("https://api.stripe.com/v1/"+p,{...o,headers:{Authorization:"Bearer "+SK,"Content-Type":"application/x-www-form-urlencoded"}}).then(r=>r.json());
 if(req.method==="GET"){
  const s=await stripe("checkout/sessions/"+encodeURIComponent(req.query.session_id||""));
  if(s.payment_status==="paid"&&s.client_reference_id)
   await fetch(`${U}/rest/v1/invoices?id=eq.${encodeURIComponent(s.client_reference_id)}&status=neq.paid`,{method:"PATCH",headers:sh,body:JSON.stringify({status:"paid",method:"stripe",reference:s.id,paid_at:new Date().toISOString()})});
  return res.json({paid:s.payment_status==="paid"})}
 const id=String(req.body?.invoice_id||"");
 if(!/^[0-9a-f-]{36}$/.test(id))return res.status(400).json({error:"bad invoice"});
 const inv=(await (await fetch(`${U}/rest/v1/invoices?select=*&id=eq.${id}`,{headers:uh})).json())[0];
 if(!inv||inv.status==="paid")return res.status(404).json({error:"Invoice nahi mila"});
 const origin=req.headers.origin||`https://${req.headers.host}`;
 const body=new URLSearchParams({mode:"payment",client_reference_id:inv.id,"line_items[0][quantity]":"1","line_items[0][price_data][currency]":inv.currency.toLowerCase(),"line_items[0][price_data][unit_amount]":String(Math.round(inv.amount*100)),"line_items[0][price_data][product_data][name]":`Quran Academy fee ${inv.period}`,success_url:`${origin}/?paid={CHECKOUT_SESSION_ID}`,cancel_url:origin});
 const s=await stripe("checkout/sessions",{method:"POST",body});
 res.json(s.url?{url:s.url}:{error:s.error?.message||"Stripe error"})};
