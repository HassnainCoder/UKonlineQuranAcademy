# Noor Quran Academy (Phase 1-6)
1. Supabase SQL Editor: schema.sql, phase2.sql, phase3.sql, phase4.sql, phase6.sql (isi tarteeb se).
2. index.html ke top par SUPABASE_URL aur anon key paste karein.
3. Signup karein, phir: update profiles set role='admin' where email='your@email.com';
4. GitHub par push karke Vercel mein import karein.
5. Vercel Environment Variables:
   Reminders: SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY, FROM_EMAIL, CRON_SECRET
   Production video (8x8 JaaS, free tier): JAAS_APP_ID, JAAS_KEY_ID, JAAS_PRIVATE_KEY
   (private key PEM, newlines ki jagah \n likhein), SUPABASE_ANON_KEY
   Yeh set na hon to class free meet.jit.si par chalegi.

6. Fees: manual payments (JazzCash/Easypaisa/bank) ke liye index.html mein PAY_INFO likhein.
   Online card payment (optional): Vercel mein STRIPE_SECRET_KEY set karein aur index.html mein ONLINE_PAY=true.
7. Parent: signup karein, admin Users tab mein role "parent" karke bachay se link kare.

8. Landing page: index.html mein WHATSAPP number, PLANS (qeematen), TESTIMONIALS (asli reviews) set karein.
   robots.txt aur sitemap.xml mein YOURDOMAIN.com ko apne asli domain se badlein.
   Landing page English/Urdu mein hai (dashboards abhi English/Roman Urdu mein).

9. Branding: index.html ke settings mein ACADEMY (naam), CONTACT_EMAIL, PRICES (har currency ki qeemat), TEACHERS, TESTIMONIALS set karein. Privacy/Terms template hain, launch se pehle kisi qanooni mahir se check karwayen.

10. Phase 6: phase6.sql chalane se "recitations" naam ka private Storage bucket ban jata hai (audio homework ke liye) aur security triggers lagte hain.
    Student/parent homework submit karte waqt microphone se recitation record kar sakte hain; teacher "Recitation" button se sun sakta hai.
11. Landing page 3 zubanon mein hai: English, Urdu, Arabic. Login page par "Forgot password?" hai
    (Supabase > Authentication > URL Configuration mein apna site URL zaroor daalein).
12. Vercel env mein CRON_SECRET lazmi hai, warna reminders endpoint band rahega (security ke liye).
