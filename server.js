require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

const required = ["ADMIN_USERNAME", "ADMIN_PASSWORD", "JWT_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
for (const key of required) if (!process.env[key]) {
  console.error(`Missing environment variable: ${key}`); process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must contain at least 32 characters."); process.exit(1);
}
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const app = express();
const PORT = Number(process.env.PORT || 3000);
const BUCKET = process.env.SUPABASE_BUCKET || "party-game-images";
const MUSIC_TRACKS = [{"id":"starlight","name":"1 · Starlight – Uplifting EDM Dance","url":"https://iljhrfxugyujkynddqug.supabase.co/storage/v1/object/public/party-game-audio/studiokolomna-starlight-uplifting-edm-dance-273876.mp3"},{"id":"gorilla","name":"2 · Gorilla I EDM","url":"https://iljhrfxugyujkynddqug.supabase.co/storage/v1/object/public/party-game-audio/nest-beatzofficial-gorilla-i-edm-278831.mp3"},{"id":"house-party","name":"3 · EDM House Party Night Club","url":"https://iljhrfxugyujkynddqug.supabase.co/storage/v1/object/public/party-game-audio/plattenberg-peter-bengtsson-edm-house-party-night-club-231595.mp3"},{"id":"night-club","name":"5 · Night Club Party Dance Music","url":"https://iljhrfxugyujkynddqug.supabase.co/storage/v1/object/public/party-game-audio/soulfuljamtracks-night-club-party-dance-music-319041.mp3"},{"id":"dance-party","name":"6 · Dance Party Music","url":"https://iljhrfxugyujkynddqug.supabase.co/storage/v1/object/public/party-game-audio/bfcmusic-dance-party-music-485873.mp3"},{"id":"dropper","name":"7 · Dropper","url":"https://iljhrfxugyujkynddqug.supabase.co/storage/v1/object/public/party-game-audio/origin_music-dropper-476917.mp3"}];
function normalizeMusicControl(value) {
  const track = MUSIC_TRACKS.find(item => item.id === value?.trackId) || MUSIC_TRACKS[0];
  return { trackId: track.id, url: track.url, playing: !!value?.playing,
    revision: Number.isFinite(Number(value?.revision)) ? Number(value.revision) : 0 };
}
const MAX_IMAGE = Number(process.env.MAX_IMAGE_MB || 8) * 1024 * 1024;
const POLL_MS = Math.max(1000, Number(process.env.POLL_INTERVAL_MS || 2500));

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "15mb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/auth/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));

// Diagnostic logging for Game 1 saves. Never log request bodies, cookies, or credentials.
app.use((req, res, next) => {
  if (req.method === "PUT" && /^\/api\/games\/[^/]+$/.test(req.path)) {
    const startedAt = Date.now();
    console.log("[Game1 save] request received", { method: req.method, path: req.path });
    res.on("finish", () => {
      console.log("[Game1 save] response finished", {
        path: req.path, status: res.statusCode, durationMs: Date.now() - startedAt
      });
    });
  }
  next();
});

const fail = (res, status, message) => res.status(status).json({ error: message });
const clean = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const validId = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v));
const cookieOptions = () => ({
  httpOnly: true, secure: process.env.NODE_ENV === "production",
  sameSite: "strict", path: "/", maxAge: 8 * 60 * 60 * 1000
});
function signToken() {
  return jwt.sign({ role: "admin", sub: "single-admin" }, process.env.JWT_SECRET, { expiresIn: "8h" });
}
function adminOnly(req, res, next) {
  const token = req.cookies.pg24_admin;
  if (!token) return fail(res, 401, "Vui lòng đăng nhập quản trị.");
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== "admin" || payload.sub !== "single-admin") throw new Error("bad role");
    req.admin = true; next();
  } catch { return fail(res, 401, "Phiên đăng nhập hết hạn."); }
}
async function getGame(id) {
  if (!validId(id)) return null;
  const { data, error } = await supabase.from("games").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}
function defaultGame(name, mode = "classic") {
  const teams = mode === "picture" ? Array.from({ length: 3 }, (_, i) => ({ name: `Đội ${i + 1}`, score: 0 })) : [{ name: "Đội 1", score: 0 }, { name: "Đội 2", score: 0 }];
  return {
    version: 2, name, gameMode: mode === "picture" ? "picture" : "classic", teams,
    musicControl: normalizeMusicControl({ trackId: "starlight", playing: false, revision: 0 }),
    pictureTileCount: mode === "picture" ? 15 : undefined,
    secretPicturePoints: mode === "picture" ? 50 : undefined,
    pictureTeams: mode === "picture" ? teams.map(() => ({ imageTiles: Array(15).fill(null), durationSeconds: 60, tiles: Array.from({ length: 15 }, () => ({ question: { type: "text", text: "" }, answer: { type: "text", text: "" }, points: 10, answerVisible: false, used: false, revealed: false })) })) : undefined,
    pictureTurn: mode === "picture" ? { nextTeamIndex: 0, activeTurn: null, pendingTile: null, completed: false, scoresRevealed: false, teamFinished: false } : undefined,
    questions: Array.from({ length: 24 }, (_, i) => ({
      number: i + 1, playMode: "score", question: { type: "text", text: "" }, answer: { type: "text", text: "" },
      used: false, questionVisible: false, answerVisible: false, scoreAwarded: false,
      scoreRule: { mode: "add", target: "selected", points: 20 }
    })),
    activeQuestion: null, scoreHistory: [], rounds: []
  };
}
function playModeOf(q) {
  const hasContent = item => item?.type === "image" ? !!item.url : !!String(item?.text || "").trim();
  return ["qa", "score", "missed"].includes(q.playMode) ? q.playMode : (hasContent(q.question) || hasContent(q.answer) ? "qa" : "score");
}
function publicGame(game) {
  const d = structuredClone(game.data);
  d.questions = d.questions.map(q => {
    const playMode = playModeOf(q);
    return {
    number: q.number, playMode,
    question: playMode === "qa" && q.questionVisible ? q.question : null, used: q.used,
    questionVisible: q.questionVisible, answerVisible: q.answerVisible,
    answer: playMode === "qa" && q.answerVisible ? q.answer : null, scoreAwarded: !!q.scoreAwarded,
    scoreRule: q.scoreRule || { mode: "add", target: "selected", points: 20 }
    };
  });
  if (d.gameMode === "picture") {
    d.pictureTeams = (d.pictureTeams || []).map(team => ({
      durationSeconds: team.durationSeconds,
      imageAspectRatio: Number(team.imageAspectRatio) > 0 ? Number(team.imageAspectRatio) : 16 / 9,
      finalImageTiles: (d.pictureTurn?.completed || Number(d.pictureTurn?.nextTeamIndex) >= (d.pictureTeams || []).length) ? team.tiles.map((tile, index) => ({ status: tile.revealed ? "revealed" : tile.used ? "wrong" : "hidden", image: tile.revealed ? (team.imageTiles?.[index] || null) : null })) : null,
      tiles: team.tiles.map((tile, index) => ({
        used: !!tile.used, revealed: !!tile.revealed,
        question: tile.question || { type: "text", text: "" },
        image: tile.revealed ? (team.imageTiles?.[index] || null) : null
      }))
    }));
    const turn = d.pictureTurn;
    if (turn?.activeTurn && Number.isInteger(turn.pendingTile)) {
      const team = game.data.pictureTeams?.[turn.activeTurn.teamIndex];
      const tile = team?.tiles?.[turn.pendingTile];
      if (tile) d.picturePending = { teamIndex: turn.activeTurn.teamIndex, tileIndex: turn.pendingTile,
        question: typeof tile.question === "string" ? { type: "text", text: tile.question } : (tile.question || { type: "text", text: "" }),
        answer: null, answerVisible: false };
    } else d.picturePending = null;
  }
  if (d.gameMode === "picture" && d.pictureTurn?.completed && !d.pictureTurn?.scoresRevealed) {
    d.pictureScoresHidden = true;
    d.teams = d.teams.map(team => ({ ...team, score: null }));
    d.finalRanking = null;
  } else if (d.gameMode === "picture") d.pictureScoresHidden = false;
  d.musicControl = normalizeMusicControl(d.musicControl);
  return { id: game.id, updated_at: game.updated_at, ...d };
}
function completePictureTurnIfTilesDone(data) {
  const turn = data?.pictureTurn, active = turn?.activeTurn;
  if (!active) return false;
  const tiles = data.pictureTeams?.[active.teamIndex]?.tiles || [];
  if (!tiles.length || !tiles.every(tile => tile.used)) return false;
  // The team clock stops, but only the MC may advance to the next team.
  turn.activeTurn = null; turn.pendingTile = null; turn.teamFinished = true;
  return true;
}
function expirePictureTurnIfNeeded(data) {
  const turn = data?.pictureTurn, active = turn?.activeTurn;
  if (data?.gameMode !== "picture" || !active) return false;
  const deadline = new Date(active.startedAt).getTime() + Number(active.durationSeconds) * 1000;
  if (!Number.isFinite(deadline) || Date.now() < deadline) return false;
  if (Number.isInteger(turn.pendingTile)) {
    const tile = data.pictureTeams?.[active.teamIndex]?.tiles?.[turn.pendingTile];
    if (tile && !tile.used) { tile.used = true; tile.revealed = false; tile.answerVisible = false; }
    turn.pendingTile = null;
    completePictureTurnIfTilesDone(data);
    return true;
  }
  return false;
}
async function updateGame(id, data) {
  const { data: updated, error } = await supabase.from("games")
    .update({ name: data.name, data, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
  if (error) throw error;
  return updated;
}
function validateGameData(d) {
  if (!d || typeof d !== "object" || !Array.isArray(d.questions) || d.questions.length !== 24)
    throw new Error("Dữ liệu trò chơi phải có đúng 24 ô.");
  const pictureMode = d.gameMode === "picture";
  if (!Array.isArray(d.teams) || d.teams.length < (pictureMode ? 3 : 2) || d.teams.length > 8) throw new Error(pictureMode ? "Chế độ đoán hình cần từ 3 đến 8 đội." : "Trò chơi phải có từ 2 đến 8 đội.");
  if (pictureMode) {
    const tileCount = Number.isInteger(Number(d.pictureTileCount)) && Number(d.pictureTileCount) >= 1 && Number(d.pictureTileCount) <= 100 ? Number(d.pictureTileCount) : 15;
    d.pictureTileCount = tileCount;
    const existing = Array.isArray(d.pictureTeams) ? d.pictureTeams : [];
    d.secretPicturePoints = Math.max(1, Math.min(10000, Number.isInteger(Number(d.secretPicturePoints)) ? Number(d.secretPicturePoints) : 50));
    d.pictureTeams = d.teams.map((team, i) => {
      const old = existing[i] || {}, tiles = Array.isArray(old.tiles) ? old.tiles : [];
      const imageTiles = Array.isArray(old.imageTiles) ? old.imageTiles : [];
      const normalizeMedia = item => item?.type === "image" && typeof item.url === "string" && item.url.startsWith("http")
        ? { type: "image", url: item.url }
        : { type: "text", text: clean(item?.text ?? (typeof item === "string" ? item : ""), 10000) };
      return { secretBonusAwarded: !!old.secretBonusAwarded, imageTiles: Array.from({ length: tileCount }, (_, n) => imageTiles[n] && typeof imageTiles[n].url === "string" ? imageTiles[n] : null),
        imageAspectRatio: Number.isFinite(Number(old.imageAspectRatio)) && Number(old.imageAspectRatio) > 0 ? Number(old.imageAspectRatio) : 16 / 9,
        durationSeconds: Math.max(15, Math.min(3600, Number(old.durationSeconds) || 60)),
        tiles: Array.from({ length: tileCount }, (_, n) => ({ question: normalizeMedia(tiles[n]?.question), answer: normalizeMedia(tiles[n]?.answer), points: Math.max(1, Math.min(1000, Number.isInteger(Number(tiles[n]?.points)) ? Number(tiles[n].points) : 10)),
          answerVisible: !!tiles[n]?.answerVisible, used: !!tiles[n]?.used, revealed: !!tiles[n]?.revealed })) };
    });
    const turn = d.pictureTurn || {};
    d.pictureTurn = { nextTeamIndex: Math.max(0, Math.min(d.teams.length, Number(turn.nextTeamIndex) || 0)),
      activeTurn: turn.activeTurn && Number.isInteger(Number(turn.activeTurn.teamIndex)) ? turn.activeTurn : null,
      pendingTile: turn.pendingTile !== null && turn.pendingTile !== undefined && Number.isInteger(Number(turn.pendingTile)) ? Number(turn.pendingTile) : null, completed: !!turn.completed, scoresRevealed: !!turn.scoresRevealed, teamFinished: !!turn.teamFinished };
  }
  d.teams.forEach(t => {
    if (!t || !clean(t.name, 40) || !Number.isFinite(Number(t.score))) throw new Error("Tên đội hoặc điểm không hợp lệ.");
    t.name = clean(t.name, 40); t.score = Number(t.score); t.hopeStarUsed = !!t.hopeStarUsed;
  });
  d.questions.forEach((q, i) => {
    q.number = i + 1;
    for (const key of ["question", "answer"]) {
      if (!q[key] || !["text", "image"].includes(q[key].type)) throw new Error(`Định dạng ${key} ở ô ${i+1} không hợp lệ.`);
      if (q[key].type === "text") q[key].text = clean(q[key].text, 10000);
      if (q[key].type === "image" && (!q[key].url || typeof q[key].url !== "string")) throw new Error(`Ảnh ở ô ${i+1} không hợp lệ.`);
    }
    const hasContent = item => item?.type === "image" ? !!item.url : !!String(item?.text || "").trim();
    const inferredMode = hasContent(q.question) || hasContent(q.answer) ? "qa" : "score";
    q.playMode = ["qa", "score", "missed"].includes(q.playMode) ? q.playMode : inferredMode;
    q.used = !!q.used; q.questionVisible = !!q.questionVisible; q.answerVisible = !!q.answerVisible; q.scoreAwarded = !!q.scoreAwarded;
    const rule = q.scoreRule || {};
    const mode = ["subtract-highest", "subtract-transfer", "subtract-only"].includes(rule.mode) ? rule.mode : (rule.mode === "subtract" ? "subtract-transfer" : "add");
    const points = Number.isInteger(Number(rule.points)) ? Math.max(1, Math.min(1000, Number(rule.points))) : 20;
    q.scoreRule = { mode, target: "selected", points };
  });
  d.name = clean(d.name, 100) || "Party Game 24";
  d.musicControl = normalizeMusicControl(d.musicControl);
  d.scoreHistory = Array.isArray(d.scoreHistory) ? d.scoreHistory.slice(-500) : [];
  d.rounds = Array.isArray(d.rounds) ? d.rounds.slice(-100) : [];
  return d;
}
async function uploadImage(gameId, dataUrl, label) {
  const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!match) throw new Error("Ảnh phải là PNG, JPG, WEBP hoặc GIF hợp lệ.");
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > MAX_IMAGE) throw new Error(`Ảnh tối đa ${Math.round(MAX_IMAGE/1024/1024)} MB.`);
  const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[match[1]];
  const file = `${gameId}/${crypto.randomUUID()}-${label}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(file, buffer, { contentType: match[1], upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(file);
  return { url: data.publicUrl, path: file };
}
async function deleteStoragePath(url) {
  if (!url || typeof url !== "string") return;
  try {
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const at = url.indexOf(marker);
    if (at >= 0) await supabase.storage.from(BUCKET).remove([decodeURIComponent(url.slice(at + marker.length))]);
  } catch (e) { console.warn("Could not remove image:", e.message); }
}
function collectImageUrls(data) {
  const urls = [];
  for (const q of data.questions || []) for (const k of ["question", "answer"])
    if (q[k]?.type === "image" && q[k].url) urls.push(q[k].url);
  return [...new Set(urls)];
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.post("/api/auth/login", (req, res) => {
  const username = String(req.body?.username || "");
  const password = String(req.body?.password || "");
  const userOk = crypto.timingSafeEqual(Buffer.from(username.padEnd(256).slice(0,256)), Buffer.from(String(process.env.ADMIN_USERNAME).padEnd(256).slice(0,256)));
  const passA = crypto.createHash("sha256").update(password).digest();
  const passB = crypto.createHash("sha256").update(process.env.ADMIN_PASSWORD).digest();
  if (!userOk || !crypto.timingSafeEqual(passA, passB)) return fail(res, 401, "Tên đăng nhập hoặc mật khẩu không đúng.");
  res.cookie("pg24_admin", signToken(), cookieOptions()).json({ ok: true });
});
app.post("/api/auth/logout", (_req, res) => res.clearCookie("pg24_admin", { ...cookieOptions(), maxAge: undefined }).json({ ok: true }));
app.get("/api/auth/me", adminOnly, (_req, res) => res.json({ ok: true }));

app.get("/api/games", adminOnly, async (_req, res) => {
  try {
    const { data, error } = await supabase.from("games").select("id,name,updated_at,created_at").order("updated_at", { ascending: false });
    if (error) throw error; res.json(data);
  } catch (e) { fail(res, 500, e.message); }
});
app.post("/api/games", adminOnly, async (req, res) => {
  try {
    const data = defaultGame(clean(req.body?.name, 100) || "Trò chơi mới", req.body?.mode === "picture" ? "picture" : "classic");
    const { data: row, error } = await supabase.from("games").insert({ name: data.name, data }).select("*").single();
    if (error) throw error; res.status(201).json(row);
  } catch (e) { fail(res, 400, e.message); }
});
app.get("/api/games/:id/admin", adminOnly, async (req, res) => {
  try {
    let g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    if (expirePictureTurnIfNeeded(g.data)) g = await updateGame(g.id, g.data);
    res.json(g);
  } catch (e) { fail(res, 500, e.message); }
});
app.post("/api/games/:id/music-control", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data, control = normalizeMusicControl(d.musicControl), action = clean(req.body?.action, 20);
    if (action === "select") {
      const track = MUSIC_TRACKS.find(item => item.id === clean(req.body?.trackId, 40));
      if (!track) return fail(res, 400, "Bài nhạc không hợp lệ.");
      control.trackId = track.id; control.url = track.url; control.playing = true;
    } else if (action === "play") control.playing = true;
    else if (action === "pause") control.playing = false;
    else if (action === "next") {
      const index = MUSIC_TRACKS.findIndex(item => item.id === control.trackId);
      const track = MUSIC_TRACKS[(index + 1) % MUSIC_TRACKS.length];
      control.trackId = track.id; control.url = track.url; control.playing = true;
    } else return fail(res, 400, "Lệnh điều khiển nhạc không hợp lệ.");
    control.revision += 1; d.musicControl = control;
    await updateGame(g.id, d);
    res.set("Cache-Control", "no-store").json({ ok: true, musicControl: control });
  } catch (e) { fail(res, 400, e.message); }
});

app.get("/api/games/:id/public", async (req, res) => {
  try {
    let g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    if (expirePictureTurnIfNeeded(g.data)) g = await updateGame(g.id, g.data);
    res.set("Cache-Control", "no-store").json(publicGame(g));
  } catch (e) { fail(res, 500, "Không thể tải trò chơi."); }
});
app.put("/api/games/:id", adminOnly, async (req, res) => {
  try {
    const old = await getGame(req.params.id); if (!old) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = validateGameData(req.body?.data);
    const latestMusic = normalizeMusicControl(old.data.musicControl);
    if (d.musicControl.revision < latestMusic.revision) d.musicControl = latestMusic;
    const updated = await updateGame(old.id, d);
    res.json({ ok: true, updated_at: updated.updated_at });
  } catch (e) {
    console.error("[Game1 save] failed", {
      gameId: req.params.id, message: e.message, code: e.code,
      details: e.details, hint: e.hint
    });
    fail(res, 400, e.message);
  }
});
app.post("/api/games/:id/duplicate", adminOnly, async (req, res) => {
  try {
    const source = await getGame(req.params.id); if (!source) return fail(res, 404, "Không tìm thấy trò chơi.");
    const copy = structuredClone(source.data);
    copy.name = clean(req.body?.name, 100) || `${copy.name} - Bản sao`;
    if (copy.gameMode === "picture") {
      copy.pictureTeams.forEach(team => { team.secretBonusAwarded = false; team.tiles.forEach(tile => { tile.used = false; tile.revealed = false; tile.answerVisible = false; }); });
      copy.pictureTurn = { nextTeamIndex: 0, activeTurn: null, pendingTile: null, completed: false, scoresRevealed: false, teamFinished: false };
    }
    copy.teams.forEach((t, i) => { t.score = 0; });
    copy.questions.forEach(q => { q.used = false; q.questionVisible = false; q.answerVisible = false; q.scoreAwarded = false; });
    copy.activeQuestion = null; copy.scoreHistory = []; copy.rounds = [];
    // Reuse image URLs: images remain in the original game's storage folder and are not deleted with this copy.
    const { data, error } = await supabase.from("games").insert({ name: copy.name, data: copy }).select("*").single();
    if (error) throw error; res.status(201).json(data);
  } catch (e) { fail(res, 400, e.message); }
});
app.delete("/api/games/:id", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    // Images can be shared by duplicates; do not delete shared storage objects here.
    const { error } = await supabase.from("games").delete().eq("id", g.id);
    if (error) throw error; res.json({ ok: true });
  } catch (e) { fail(res, 500, e.message); }
});
app.post("/api/games/:id/image", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const image = await uploadImage(g.id, req.body?.dataUrl, clean(req.body?.label, 30) || "image");
    res.status(201).json(image);
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/picture-action", rateLimit({ windowMs: 10000, limit: 30 }), async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data, turn = d.pictureTurn, tileIndex = Number(req.body?.tileIndex), action = clean(req.body?.action, 30);
    if (d.finishedAt) return fail(res, 409, "Trò chơi đã kết thúc.");
    if (d.gameMode !== "picture" || !turn?.activeTurn) return fail(res, 409, "Chưa có đội bắt đầu lượt.");
    const team = d.pictureTeams[turn.activeTurn.teamIndex];
    if (action === "resolve-tile") {
      if (turn.pendingTile === null || turn.pendingTile === undefined) return fail(res, 409, "Ô này đã hết thời gian hoặc đã được xử lý.");
      const deadline = new Date(turn.activeTurn.startedAt).getTime() + Number(turn.activeTurn.durationSeconds) * 1000;
      if (Date.now() >= deadline) {
        expirePictureTurnIfNeeded(d);
        await updateGame(g.id, d);
        return fail(res, 409, "Đã hết thời gian. Ô này tự động tính là SAI và đã bị khóa.");
      }
      if (typeof req.body?.correct !== "boolean") return fail(res, 400, "Vui lòng chọn Đúng hoặc Sai.");
      const resolvedTileIndex = turn.pendingTile;
      const resolvingTeamIndex = turn.activeTurn.teamIndex;
      const tile = team?.tiles?.[resolvedTileIndex];
      if (!tile || tile.used) return fail(res, 409, "Ô này đã được xử lý.");
      tile.used = true; tile.revealed = req.body.correct; tile.answerVisible = false; turn.pendingTile = null;
      let awarded = 0;
      if (req.body.correct) {
        awarded = Math.max(1, Math.min(1000, Number.isInteger(Number(tile.points)) ? Number(tile.points) : 10));
        d.teams[turn.activeTurn.teamIndex].score += awarded;
        d.scoreHistory = [...(d.scoreHistory || []), { id: crypto.randomUUID(), team: turn.activeTurn.teamIndex, teamName: d.teams[turn.activeTurn.teamIndex].name, delta: awarded, pictureTile: true, tileIndex: resolvedTileIndex, reason: `Tự động cộng ${awarded} điểm · ô ${resolvedTileIndex + 1}`, actor: "Tự động", at: new Date().toISOString() }].slice(-500);
      }
      const turnCompleted = completePictureTurnIfTilesDone(d);
      await updateGame(g.id, d);
      return res.json({
        ok: true, correct: req.body.correct, awarded, turnCompleted,
        teamIndex: resolvingTeamIndex, tileIndex: resolvedTileIndex,
        score: d.teams[resolvingTeamIndex].score,
        tileImage: req.body.correct ? (team.imageTiles?.[resolvedTileIndex] || null) : null
      });
    }
    if (Date.now() >= new Date(turn.activeTurn.startedAt).getTime() + turn.activeTurn.durationSeconds * 1000) return fail(res, 409, "Thời gian của đội đã hết.");
    if (action === "skip-tile") {
      if (turn.pendingTile === null || turn.pendingTile === undefined) return fail(res, 409, "Không có ô nào đang chờ để bỏ qua.");
      const skippedTileIndex = turn.pendingTile;
      turn.pendingTile = null;
      await updateGame(g.id, d);
      return res.json({ ok: true, skipped: true, tileIndex: skippedTileIndex, teamIndex: turn.activeTurn.teamIndex });
    }
    if (action !== "select-tile" || !Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= d.pictureTileCount) return fail(res, 400, "Ô ảnh không hợp lệ.");
    if (!team || team.tiles[tileIndex].used) return fail(res, 409, "Ô này đã được sử dụng.");
    if (turn.pendingTile !== null && turn.pendingTile !== undefined) return fail(res, 409, "Hãy trả lời ô hiện tại trước.");
    turn.pendingTile = tileIndex;
    await updateGame(g.id, d); res.json({ ok: true, picturePending: { teamIndex: turn.activeTurn.teamIndex, tileIndex, question: typeof team.tiles[tileIndex].question === "string" ? { type: "text", text: team.tiles[tileIndex].question } : (team.tiles[tileIndex].question || { type: "text", text: "" }) } });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/picture-control", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data, turn = d.pictureTurn, action = clean(req.body?.action, 30);
    if (d.gameMode !== "picture" || d.finishedAt) return fail(res, 409, "Chế độ đoán hình không khả dụng.");
    if (action === "award-secret-bonus") {
      const teamIndex = Number(req.body?.teamIndex), team = d.teams[teamIndex], setup = d.pictureTeams?.[teamIndex];
      if (!Number.isInteger(teamIndex) || !team || !setup) return fail(res, 400, "Đội không hợp lệ.");
      if (setup.secretBonusAwarded) return fail(res, 409, "Đội này đã nhận điểm thưởng ảnh bí mật.");
      const points = Math.max(1, Math.min(10000, Number.isInteger(Number(d.secretPicturePoints)) ? Number(d.secretPicturePoints) : 50));
      setup.secretBonusAwarded = true; team.score += points;
      d.scoreHistory = [...(d.scoreHistory || []), { id: crypto.randomUUID(), team: teamIndex, teamName: team.name, delta: points, pictureSecretBonus: true, reason: `Thưởng đoán đúng ảnh bí mật · ${points} điểm`, actor: "MC", at: new Date().toISOString() }].slice(-500);
    } else if (action === "reveal-scores") {
      if (!turn.completed) return fail(res, 409, "Chỉ có thể công bố điểm sau khi tất cả đội hoàn thành.");
      turn.scoresRevealed = true;
    } else if (action === "next-team") {
      // MC may move on at any time. Stop the current clock and discard any
      // unanswered pending question before advancing to the next team.
      turn.activeTurn = null;
      turn.pendingTile = null;
      turn.teamFinished = false;
      turn.nextTeamIndex = Math.min(d.teams.length, Math.max(0, Number(turn.nextTeamIndex) || 0) + 1);
      if (turn.nextTeamIndex >= d.teams.length) {
        turn.completed = true;
        turn.scoresRevealed = false;
      }
    } else if (action === "start") {
      if (turn.activeTurn) return fail(res, 409, "Hãy kết thúc lượt hiện tại trước.");
      const teamIndex = turn.nextTeamIndex, setup = d.pictureTeams[teamIndex];
      if (teamIndex >= d.teams.length) return fail(res, 409, "Tất cả đội đã hoàn thành lượt.");
      if (!Array.isArray(setup?.imageTiles) || setup.imageTiles.some(tile => !tile?.url)) return fail(res, 400, `Vui lòng tải đủ ${d.pictureTileCount} mảnh ảnh bí mật cho ${d.teams[teamIndex].name}.`);
      if (setup.tiles.every(t => t.used)) return fail(res, 409, `Đội này đã dùng hết ${d.pictureTileCount} ô.`);
      turn.activeTurn = { teamIndex, startedAt: new Date().toISOString(), durationSeconds: setup.durationSeconds };
      turn.pendingTile = null; turn.scoresRevealed = false; turn.teamFinished = false;
    } else if (action === "end") {
      if (!turn.activeTurn) return fail(res, 409, "Không có lượt đang chạy.");
      if (turn.pendingTile !== null) return fail(res, 409, "Đội chơi cần tự chọn ĐÚNG hoặc SAI trên màn hình người chơi trước khi kết thúc lượt.");
      turn.activeTurn = null;
      turn.teamFinished = true;
    } else return fail(res, 400, "Thao tác không hợp lệ.");
    await updateGame(g.id, d); res.json({ ok: true });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/control", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const number = Number(req.body?.number), action = clean(req.body?.action, 30);
    if (!Number.isInteger(number) || number < 1 || number > 24) return fail(res, 400, "Ô không hợp lệ.");
    const d = g.data, q = d.questions[number - 1];
    if (d.finishedAt) return fail(res, 409, "Trò chơi đã kết thúc. Hãy bắt đầu ván mới để tiếp tục.");
    if (action === "show-question") { d.activeQuestion = number; q.questionVisible = true; q.answerVisible = false; }
    else if (action === "show-answer") { d.activeQuestion = number; q.questionVisible = true; q.answerVisible = true; }
    else if (action === "mark-used") { q.used = !q.used; }
    else if (action === "mark-wrong" || action === "mark-missed-turn") {
      if (action === "mark-missed-turn" && playModeOf(q) !== "missed") return fail(res, 409, "Ô này không được cấu hình là Mất lượt.");
      if (d.activeQuestion !== number || !q.questionVisible) return fail(res, 409, "Ô này không còn được chọn.");
      if (q.used || q.scoreAwarded) return fail(res, 409, "Ô này đã được xử lý.");
      q.used = true; q.scoreAwarded = true;
      q.questionVisible = false; q.answerVisible = false; d.activeQuestion = null;
    }
    else if (action === "close") { q.questionVisible = false; q.answerVisible = false; if (d.activeQuestion === number) d.activeQuestion = null; }
    else return fail(res, 400, "Thao tác không hợp lệ.");
    await updateGame(g.id, d); res.json({ ok: true });
  } catch (e) { fail(res, 400, e.message); }
});
// Public player actions: choose a tile, reveal its answer and award one correct-answer bonus.
app.post("/api/games/:id/player-action", rateLimit({ windowMs: 10 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false }), async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data, action = clean(req.body?.action, 30);
    if (d.finishedAt) return fail(res, 409, "Trò chơi đã kết thúc.");
    const number = Number(req.body?.number);
    if (!Number.isInteger(number) || number < 1 || number > 24) return fail(res, 400, "Ô không hợp lệ.");
    const q = d.questions[number - 1];
    if (action === "select-question") {
      if (q.used) return fail(res, 409, "Ô này đã được sử dụng.");
      d.questions.forEach(item => { item.questionVisible = false; item.answerVisible = false; });
      d.activeQuestion = number; q.questionVisible = true; q.answerVisible = false;
    } else if (action === "reveal-answer") {
      if (d.activeQuestion !== number || !q.questionVisible || playModeOf(q) === "score") return fail(res, 409, "Ô này không có bước hiển thị đáp án.");
      if (q.answerVisible) return fail(res, 409, "Đáp án đã được hiển thị.");
      q.answerVisible = true;
    } else if (action === "award-team") {
      return fail(res, 403, "Chỉ MC/Admin mới được xác nhận tính điểm.");
    } else return fail(res, 400, "Thao tác không hợp lệ.");
    await updateGame(g.id, d); res.json({ ok: true, scoreAwarded: !!q.scoreAwarded, teams: d.teams });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/award", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data, number = Number(req.body?.number);
    if (d.finishedAt) return fail(res, 409, "Trò chơi đã kết thúc. Hãy bắt đầu ván mới để tiếp tục.");
    if (!Number.isInteger(number) || number < 1 || number > 24) return fail(res, 400, "Ô không hợp lệ.");
    const q = d.questions[number - 1];
    if (d.activeQuestion !== number || !q.questionVisible) return fail(res, 409, "Ô này không còn được chọn.");
    if (playModeOf(q) === "missed") return fail(res, 409, "Ô này được cấu hình Mất lượt, không thể tính điểm.");
    if (playModeOf(q) === "qa" && !q.answerVisible) return fail(res, 409, "MC cần hiển thị đáp án trước khi chấm điểm.");
    if (q.scoreAwarded || q.used) return fail(res, 409, "Ô này đã được tính điểm hoặc đã sử dụng.");
    const rule = q.scoreRule || { mode: "add", points: 20 };
    const mode = ["subtract-highest", "subtract-transfer", "subtract-only"].includes(rule.mode) ? rule.mode : (rule.mode === "subtract" ? "subtract-transfer" : "add");
    const basePoints = Math.max(1, Math.min(1000, Number(rule.points) || 20));
    const useHopeStar = req.body?.useHopeStar === true;
    let team = Number(req.body?.team), recipientTeam = null, delta = 0, points = basePoints, deductions = [];
    if (mode === "subtract-highest") {
      const highest = Math.max(...d.teams.map(t => Number(t.score) || 0));
      const topTeams = d.teams.map((t, i) => ({ t, i })).filter(x => (Number(x.t.score) || 0) === highest);
      if (!topTeams.length) return fail(res, 409, "Không xác định được đội có điểm cao nhất.");
      if (useHopeStar && Number.isInteger(team) && team >= 0 && team < d.teams.length && d.teams[team].hopeStarUsed)
        return fail(res, 409, "Đội này đã sử dụng Ngôi sao hy vọng trong ván này.");
      deductions = topTeams.map(({ t, i }) => {
        const star = useHopeStar && team === i, amount = Math.min(2000, basePoints * (star ? 2 : 1));
        t.score -= amount; if (star) t.hopeStarUsed = true;
        return { team: i, teamName: t.name, delta: -amount, ...(star ? { usedHopeStar: true } : {}) };
      });
      team = deductions[0].team; delta = deductions[0].delta; points = Math.abs(delta);
    } else {
      if (!Number.isInteger(team) || team < 0 || team >= d.teams.length) return fail(res, 400, "Vui lòng chọn đội chịu tác động điểm.");
      if (useHopeStar && d.teams[team].hopeStarUsed) return fail(res, 409, "Đội này đã sử dụng Ngôi sao hy vọng trong ván này.");
      points = Math.min(2000, basePoints * (useHopeStar ? 2 : 1)); delta = mode === "add" ? points : -points;
      if (mode === "subtract-transfer") {
        recipientTeam = Number(req.body?.recipientTeam);
        if (!Number.isInteger(recipientTeam) || recipientTeam < 0 || recipientTeam >= d.teams.length || recipientTeam === team)
          return fail(res, 400, "Vui lòng chọn một đội khác để nhận số điểm bị trừ.");
        d.teams[team].score -= points; d.teams[recipientTeam].score += points;
      } else d.teams[team].score += delta;
      if (useHopeStar) d.teams[team].hopeStarUsed = true;
    }
    q.scoreAwarded = true; q.used = true;
    const firstTeam = d.teams[team];
    d.scoreHistory = [...(d.scoreHistory || []), {
      id: crypto.randomUUID(), team, teamName: firstTeam.name, delta,
      ...(useHopeStar && mode !== "subtract-highest" ? { usedHopeStar: true } : {}),
      ...(deductions.length ? { deductions } : {}),
      ...(mode === "subtract-transfer" ? { transferTeam: recipientTeam, transferTeamName: d.teams[recipientTeam].name, transferDelta: points } : {}),
      questionNumber: number, questionPlayMode: playModeOf(q),
      reason: mode === "add" ? `${firstTeam.name} được cộng ${points} điểm · ô ${number}` :
        mode === "subtract-transfer" ? `${firstTeam.name} bị trừ ${points} điểm và chuyển cho ${d.teams[recipientTeam].name} · ô ${number}` :
        mode === "subtract-highest" ? `Trừ ${deductions.map(x => `${x.teamName} ${Math.abs(x.delta)} điểm`).join(", ")} vì đang có điểm cao nhất · ô ${number}` :
        `${firstTeam.name} bị trừ ${points} điểm · ô ${number}`,
      actor: "MC/Admin", at: new Date().toISOString()
    }].slice(-500);
    q.questionVisible = false; q.answerVisible = false; d.activeQuestion = null;
    await updateGame(g.id, d);
    res.json({ ok: true, teams: d.teams, history: d.scoreHistory });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/score", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const team = Number(req.body?.team), delta = Number(req.body?.delta);
    if (!Number.isInteger(team) || team < 0 || team >= g.data.teams.length || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000)
      return fail(res, 400, "Đội hoặc số điểm không hợp lệ.");
    const d = g.data;
    if (d.finishedAt) return fail(res, 409, "Trò chơi đã kết thúc. Hãy bắt đầu ván mới để tiếp tục.");
    if (!d.teams[team]) return fail(res, 400, "Đội không tồn tại trong trò chơi.");
    d.teams[team].score += delta;
    d.scoreHistory = [...(d.scoreHistory || []), {
      id: crypto.randomUUID(), team, teamName: d.teams[team].name, delta,
      reason: clean(req.body?.reason, 100) || "Điều chỉnh điểm", at: new Date().toISOString()
    }].slice(-500);
    await updateGame(g.id, d); res.json({ ok: true, score: d.teams[team].score });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/undo-score", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data;
    if (d.finishedAt) return fail(res, 409, "Trò chơi đã chốt kết quả. Hãy bắt đầu ván mới trước khi điều chỉnh điểm.");
    const last = d.scoreHistory?.pop();
    if (!last) return fail(res, 400, "Chưa có thao tác điểm để hoàn tác.");
    if (!d.teams[last.team]) return fail(res, 409, "Không thể hoàn tác vì đội trong lịch sử không còn tồn tại.");
    if (Array.isArray(last.deductions) && last.deductions.length) {
      for (const item of last.deductions) {
        if (!d.teams[item.team]) return fail(res, 409, "Không thể hoàn tác vì đội trong lịch sử không còn tồn tại.");
        d.teams[item.team].score -= Number(item.delta) || 0;
        if (item.usedHopeStar) d.teams[item.team].hopeStarUsed = false;
      }
    } else {
      d.teams[last.team].score -= last.delta;
      if (last.usedHopeStar) d.teams[last.team].hopeStarUsed = false;
    }
    if (Number.isInteger(last.transferTeam) && d.teams[last.transferTeam] && Number.isFinite(Number(last.transferDelta))) {
      d.teams[last.transferTeam].score -= Number(last.transferDelta);
    }
    if (last.pictureSecretBonus === true && d.pictureTeams?.[last.team]) d.pictureTeams[last.team].secretBonusAwarded = false;
    if (last.pictureTile === true && Number.isInteger(last.tileIndex) && d.pictureTeams?.[last.team]?.tiles?.[last.tileIndex]) {
      const tile = d.pictureTeams[last.team].tiles[last.tileIndex];
      tile.used = false; tile.revealed = false; tile.answerVisible = false;
      if (d.pictureTurn) {
        d.pictureTurn.activeTurn = null; d.pictureTurn.pendingTile = null;
        d.pictureTurn.nextTeamIndex = Math.min(d.pictureTurn.nextTeamIndex, last.team);
        d.pictureTurn.completed = false;
      }
    }
    if (Number.isInteger(last.questionNumber) && last.questionNumber >= 1 && last.questionNumber <= 24) {
      const q = d.questions[last.questionNumber - 1];
      q.scoreAwarded = false; q.used = false;
      q.questionVisible = true; q.answerVisible = playModeOf(q) !== "score";
      d.activeQuestion = last.questionNumber;
    }
    await updateGame(g.id, d); res.json({ ok: true, undone: last, teams: d.teams });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/finish", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data;
    if (d.finishedAt) return fail(res, 409, "Trò chơi đã được kết thúc.");
    if (d.gameMode === "picture") {
      d.teams.forEach((team, teamIndex) => {
        const tiles = d.pictureTeams?.[teamIndex]?.tiles || [];
        team.score = tiles.reduce((total, tile) => total + (tile.revealed ? Math.max(1, Math.min(1000, Number.isInteger(Number(tile.points)) ? Number(tile.points) : 10)) : 0), 0) + (d.pictureTeams?.[teamIndex]?.secretBonusAwarded ? Math.max(1, Math.min(10000, Number(d.secretPicturePoints) || 50)) : 0);
      });
    }
    const sorted = d.teams.map(t => ({ name: t.name, score: t.score })).sort((a, b) => b.score - a.score);
    const ranking = sorted.map((team, index, all) => ({
      rank: index > 0 && team.score === all[index - 1].score ? all[index - 1].rank : index + 1,
      name: team.name, score: team.score
    }));
    const endedAt = new Date().toISOString();
    d.finishedAt = endedAt; d.finalRanking = ranking;
    d.rounds = [...(d.rounds || []), { endedAt, scores: d.teams.map(t => ({ name: t.name, score: t.score })), ranking, finished: true }].slice(-100);
    d.activeQuestion = null;
    d.questions.forEach(q => { q.questionVisible = false; q.answerVisible = false; });
    if (d.gameMode === "picture" && d.pictureTurn) {
      d.pictureTurn.activeTurn = null; d.pictureTurn.pendingTile = null; d.pictureTurn.completed = true;
    }
    await updateGame(g.id, d); res.json({ ok: true, ranking, finishedAt: endedAt });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/new-round", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const d = g.data;
    if (!d.finishedAt) d.rounds = [...(d.rounds || []), { endedAt: new Date().toISOString(), scores: d.teams.map(t => ({ name: t.name, score: t.score })) }].slice(-100);
    d.teams.forEach(t => { t.score = 0; t.hopeStarUsed = false; });
    d.questions.forEach(q => { q.used = false; q.questionVisible = false; q.answerVisible = false; q.scoreAwarded = false; });
    if (d.gameMode === "picture") {
      d.pictureTeams.forEach(team => { team.secretBonusAwarded = false; team.tiles.forEach(tile => { tile.used = false; tile.revealed = false; tile.answerVisible = false; }); });
      d.pictureTurn = { nextTeamIndex: 0, activeTurn: null, pendingTile: null, completed: false, scoresRevealed: false, teamFinished: false };
    }
    d.activeQuestion = null; d.scoreHistory = []; d.finishedAt = null; d.finalRanking = null;
    await updateGame(g.id, d); res.json({ ok: true });
  } catch (e) { fail(res, 400, e.message); }
});
app.post("/api/games/:id/import", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const payload = req.body?.backup;
    if (!payload || payload.format !== "party-game-24" || !payload.data) return fail(res, 400, "File sao lưu không đúng định dạng.");
    const d = validateGameData(payload.data);
    // Re-upload embedded image data to this game's own storage folder.
    for (const q of d.questions) for (const key of ["question", "answer"]) {
      const imageData = payload.images?.[q.number]?.[key];
      if (q[key].type === "image" && imageData) {
        const uploaded = await uploadImage(g.id, imageData, `${q.number}-${key}`);
        q[key] = { type: "image", url: uploaded.url, path: uploaded.path };
      }
    }
    await updateGame(g.id, d); res.json({ ok: true });
  } catch (e) { fail(res, 400, e.message); }
});
app.get("/api/games/:id/export", adminOnly, async (req, res) => {
  try {
    const g = await getGame(req.params.id); if (!g) return fail(res, 404, "Không tìm thấy trò chơi.");
    const images = {};
    for (const q of g.data.questions) for (const key of ["question", "answer"]) {
      if (q[key]?.type !== "image" || !q[key].url) continue;
      const response = await fetch(q[key].url);
      if (!response.ok) throw new Error("Không tải được ảnh để sao lưu.");
      const mime = response.headers.get("content-type") || "image/jpeg";
      const b64 = Buffer.from(await response.arrayBuffer()).toString("base64");
      images[q.number] ||= {}; images[q.number][key] = `data:${mime};base64,${b64}`;
    }
    res.setHeader("Content-Disposition", `attachment; filename="party-game-24-${g.id}.json"`);
    res.json({ format: "party-game-24", exportedAt: new Date().toISOString(), data: g.data, images });
  } catch (e) { fail(res, 500, e.message); }
});

app.get("/picture-admin/:id", (_req, res) => res.sendFile(path.join(__dirname, "public", "picture-admin.html")));
app.get("/admin", (_req, res) => res.sendFile(path.join(__dirname, "public", "admin.html")));
app.get("/play/:id", (_req, res) => res.sendFile(path.join(__dirname, "public", "play.html")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.use((err, _req, res, _next) => { console.error(err); fail(res, 500, "Lỗi máy chủ."); });

app.listen(PORT, () => console.log(`Party Game 24 listening on ${PORT}; poll=${POLL_MS}ms`));
