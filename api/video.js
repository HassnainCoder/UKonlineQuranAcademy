// LiveKit Cloud access-token endpoint. API secrets stay on the server.
const crypto = require("crypto");

const b64url = value => Buffer.from(
  typeof value === "string" ? value : JSON.stringify(value)
).toString("base64url");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "method not allowed" });
  }

  const {
    LIVEKIT_URL,
    LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET
  } = process.env;
  // These are public Supabase project settings already used by the browser client.
  const SUPABASE_URL = process.env.SUPABASE_URL || "https://dxpryoqmzzezxfosasqx.supabase.co";
  const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    "sb_publishable_IFpvWwrotIBNJt_ZLupZ1g_DDiqsKPD";

  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return res.status(503).json({
      error: "LiveKit is not configured. Add LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET in Vercel."
    });
  }
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return res.status(503).json({ error: "Supabase server configuration missing" });
  }

  const room = String(req.query.room || "");
  if (!/^[a-f0-9]{32}$/.test(room)) {
    return res.status(400).json({ error: "bad room" });
  }

  const authorization = req.headers.authorization || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) {
    return res.status(401).json({ error: "login required" });
  }

  const headers = { apikey: SUPABASE_ANON_KEY, Authorization: authorization };

  try {
    const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
    if (!userResponse.ok) return res.status(401).json({ error: "login required" });
    const user = await userResponse.json();

    const classUrl = new URL(`${SUPABASE_URL}/rest/v1/classes`);
    classUrl.searchParams.set("select", "id,status,teacher_id,student_id");
    classUrl.searchParams.set("room", `eq.${room}`);
    const classResponse = await fetch(classUrl, { headers });
    if (!classResponse.ok) {
      return res.status(502).json({ error: "Could not verify class access" });
    }
    const classes = await classResponse.json();
    if (!Array.isArray(classes) || classes.length !== 1 || classes[0].status !== "scheduled") {
      return res.status(403).json({ error: "This class is not available" });
    }

    const profileUrl = new URL(`${SUPABASE_URL}/rest/v1/profiles`);
    profileUrl.searchParams.set("select", "name,role");
    profileUrl.searchParams.set("id", `eq.${user.id}`);
    const profileResponse = await fetch(profileUrl, { headers });
    if (!profileResponse.ok) {
      return res.status(502).json({ error: "Could not verify profile" });
    }
    const profiles = await profileResponse.json();
    const profile = Array.isArray(profiles) ? profiles[0] : null;
    if (!profile) return res.status(403).json({ error: "Academy profile not found" });

    const cls = classes[0];
    const isAdmin = profile.role === "admin";
    const isAssignedTeacher = cls.teacher_id === user.id;
    const isAssignedStudent = cls.student_id === user.id;
    if (!isAdmin && !isAssignedTeacher && !isAssignedStudent) {
      return res.status(403).json({ error: "You are not assigned to this class" });
    }

    const now = Math.floor(Date.now() / 1000);
    const header = b64url({ alg: "HS256", typ: "JWT" });
    const payload = b64url({
      iss: LIVEKIT_API_KEY,
      sub: user.id,
      name: profile.name || "Academy User",
      nbf: now - 10,
      exp: now + 2 * 60 * 60,
      video: {
        roomJoin: true,
        room: "NoorQuran-" + room,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true
      }
    });
    const unsigned = header + "." + payload;
    const signature = crypto
      .createHmac("sha256", LIVEKIT_API_SECRET)
      .update(unsigned)
      .digest("base64url");
    const token = unsigned + "." + signature;

    return res.status(200).json({
      serverUrl: LIVEKIT_URL,
      token,
      participantName: profile.name || "Academy User"
    });
  } catch (error) {
    console.error("LiveKit token error:", error && error.message);
    return res.status(500).json({ error: "Unable to create secure meeting token" });
  }
};
