// Vercel cron: send reminders for scheduled classes in the next 24 hours.
module.exports = async (req, res) => {
  const {
    CRON_SECRET: cronSecret,
    SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_KEY: serviceKey,
    RESEND_API_KEY: resendKey,
    FROM_EMAIL: fromEmail
  } = process.env;

  if (!cronSecret || req.headers.authorization !== `Bearer ${cronSecret}`) {
    return res.status(401).end();
  }
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!supabaseUrl || !serviceKey || !resendKey || !fromEmail) {
    return res.status(503).json({ error: "Reminder service is not configured" });
  }

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  const supabaseHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json"
  };

  try {
    const now = new Date();
    const end = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const select = "id,title,starts_at,student:profiles!classes_student_id_fkey(name,email,timezone),teacher:profiles!classes_teacher_id_fkey(name,email,timezone)";
    const query = new URLSearchParams({
      select,
      status: "eq.scheduled",
      reminded: "eq.false",
      and: `(starts_at.gte.${now.toISOString()},starts_at.lt.${end.toISOString()})`
    });

    const classesResponse = await fetch(`${supabaseUrl}/rest/v1/classes?${query}`, {
      headers: supabaseHeaders
    });
    if (!classesResponse.ok) {
      return res.status(502).json({ error: "Could not load scheduled classes" });
    }

    const classes = await classesResponse.json();
    let sent = 0;
    let failed = 0;
    let marked = 0;

    for (const lesson of classes) {
      const recipients = [lesson.student, lesson.teacher].filter(person => person?.email);
      let classFailed = false;

      for (const person of recipients) {
        const timezone = person.timezone || "Asia/Karachi";
        const when = new Date(lesson.starts_at).toLocaleString("en-GB", {
          timeZone: timezone,
          dateStyle: "medium",
          timeStyle: "short"
        });

        const emailResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            from: fromEmail,
            to: person.email,
            subject: `Class reminder: ${String(lesson.title || "Quran class")}`,
            html: `<p>Assalamu alaikum ${escapeHtml(person.name || "there")},</p><p>Your class <b>${escapeHtml(lesson.title || "Quran class")}</b> is scheduled for ${escapeHtml(when)} (${escapeHtml(timezone)}).</p>`
          })
        });

        if (!emailResponse.ok) {
          classFailed = true;
          failed++;
        } else {
          sent++;
        }
      }

      // Keep the class eligible for retry if any email failed. A partial failure
      // can duplicate a message already delivered to the other recipient.
      if (!classFailed) {
        const updateResponse = await fetch(
          `${supabaseUrl}/rest/v1/classes?id=eq.${encodeURIComponent(lesson.id)}&reminded=eq.false`,
          {
            method: "PATCH",
            headers: { ...supabaseHeaders, Prefer: "return=minimal" },
            body: JSON.stringify({ reminded: true })
          }
        );
        if (!updateResponse.ok) {
          failed++;
        } else {
          marked++;
        }
      }
    }

    return res.status(failed ? 502 : 200).json({
      classes: classes.length,
      sent,
      failed,
      marked
    });
  } catch (error) {
    return res.status(502).json({ error: "Reminder processing failed" });
  }
};
