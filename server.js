const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const STORAGE_DIR = path.join(ROOT_DIR, 'storage');
const DB_FILE = path.join(DATA_DIR, 'db.json');

for (const dir of [DATA_DIR, STORAGE_DIR, PUBLIC_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Secrets come from env vars, or are generated once and kept in data/ (never guessable defaults)
function loadOrCreateSecret(fileName, bytes) {
  const p = path.join(DATA_DIR, fileName);
  if (fs.existsSync(p)) {
    const saved = fs.readFileSync(p, 'utf8').trim();
    if (saved) return saved;
  }
  const value = crypto.randomBytes(bytes).toString('base64url');
  fs.writeFileSync(p, value, { encoding: 'utf8', mode: 0o600 });
  return value;
}
const envPassword = process.env.ADMIN_PASSWORD;
const usesEnvPassword = Boolean(envPassword && envPassword !== 'admin123');
const ADMIN_PASSWORD = usesEnvPassword ? envPassword : loadOrCreateSecret('admin-password.txt', 12);
const SERVER_SECRET = process.env.SERVER_SECRET || loadOrCreateSecret('server-secret.txt', 32);

// Create a sample protected file if storage is empty
const sampleFilePath = path.join(STORAGE_DIR, 'VaultGate_Client_v1.0.txt');
if (!fs.existsSync(sampleFilePath)) {
  fs.writeFileSync(
    sampleFilePath,
    '=== VaultGate Sample Protected Package ===\n' +
    'This is a demo protected file delivered via a 5-minute signed one-time download URL.\n' +
    'Replace or upload your real .zip / .exe / .apk files from the Admin Panel (/admin).\n',
    'utf8'
  );
}

const DEFAULT_DB = {
  settings: {
    brandName: 'ARENA KEY PORTAL',
    brandTagline: 'Instant Access Keys & Verified Downloads',
    brandLogoUrl: '',
    accentColor: '#38bdf8',
    announcementEnabled: true,
    announcementText: '🔥 Welcome to ARENA KEY PORTAL! Join @aminularena for daily free keys & updates.',
    keyCardTitle: 'Get Free Subscription Key',
    keyCardDesc: 'Complete the quick verification checkpoints below to unlock your free access key.',
    keyButtonText: 'Unlock Free Key →',
    showVipCard: true,
    youtubeUrl: '',
    youtubeLabel: 'YouTube',
    discordUrl: '',
    discordLabel: 'Discord / Support',
    footerText: '© 2026 ARENA KEY PORTAL — All Rights Reserved.',
    rewardButtons: [
      { label: '✈ Join Telegram (@aminularena)', url: 'https://t.me/aminularena', style: 'primary' },
      { label: '⬇ Download Latest Files', url: '/', style: 'outline' },
      { label: '⚡ Get VIP Key (No Ads)', url: 'https://t.me/aminularena', style: 'vip' }
    ],
    gateMode: 'hybrid', // 'hybrid' | 'timer' | 'linklocker'
    timerSeconds: 10,
    timerSteps: 1,
    keyDurationHours: 24,
    fixedKey: 'FGDSFGDFGDFGFDGDSFGFDG', // If set, users receive this exact key after gate; leave blank for auto-generated unique keys
    requireTelegramJoin: true,
    telegramUrl: 'https://t.me/aminularena',
    telegramLabel: 'Join @aminularena on Telegram',
    smartlinkUrl: 'https://asiafilm.org/4/907450c8bf7cbb95be1d0308494a71f9', // Live Adsterra Smartlink (ID: 33004352)
    linkLockerProvider: 'Work.ink / LootLabs',
    linkLockerUrl: '', // Empty = built-in demo simulator; paste real Work.ink / LootLabs URL when ready
    requireAdblockOff: true,
    vipTitle: 'VIP Pass — Skip All Ads',
    vipPrice: '$3 / Month',
    vipBuyUrl: 'https://t.me/aminularena',
    vipFeatures: [
      'Instant Key & File Access (0 Ads)',
      '30-Day or Lifetime HWID-Locked Key',
      'Priority Support & Early Updates'
    ],
    adSlots: {
      topBanner: `<script>atOptions={'key':'2da062ed8ca1d2aadcf87f6256a50531','format':'iframe','height':90,'width':728,'params':{}};</script><script data-cfasync="false" src="https://bauval.org/22/2da062ed8ca1d2aadcf87f6256a50531"></script>`,
      gateSlot: `<script>atOptions={'key':'2da062ed8ca1d2aadcf87f6256a50531','format':'iframe','height':90,'width':728,'params':{}};</script><script data-cfasync="false" src="https://bauval.org/22/2da062ed8ca1d2aadcf87f6256a50531"></script>`,
      rewardBanner: `<script>atOptions={'key':'2da062ed8ca1d2aadcf87f6256a50531','format':'iframe','height':90,'width':728,'params':{}};</script><script data-cfasync="false" src="https://bauval.org/22/2da062ed8ca1d2aadcf87f6256a50531"></script>`
    }
  },
  files: [
    {
      id: 'file-demo-1',
      name: 'Client Tool Suite v1.0 (Demo)',
      filename: 'VaultGate_Client_v1.0.txt',
      version: '1.0.0',
      sizeLabel: '0.3 KB',
      description: 'Sample protected download package. Upload your real ZIP/EXE/APK in the Admin Panel.',
      downloads: 0,
      createdAt: Date.now()
    }
  ],
  keys: [],
  sessions: {},
  downloadTokens: {},
  stats: {
    gateStarts: 0,
    gateCompletions: 0,
    totalKeysIssued: 0,
    totalDownloads: 0
  }
};

// Restore default texts whose emoji / © were destroyed by a wrong-encoding save
function repairBrokenText(settings) {
  if (settings.announcementText === '?? Welcome to ARENA KEY PORTAL! Join @aminularena for daily free keys & updates.') {
    settings.announcementText = DEFAULT_DB.settings.announcementText;
  }
  if (settings.footerText.startsWith('\uFFFD')) settings.footerText = '©' + settings.footerText.slice(1);
  return settings;
}

function loadDB() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), 'utf8');
      return JSON.parse(JSON.stringify(DEFAULT_DB));
    }
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return {
      ...DEFAULT_DB,
      ...parsed,
      settings: repairBrokenText({
        ...DEFAULT_DB.settings,
        ...(parsed.settings || {}),
        adSlots: { ...DEFAULT_DB.settings.adSlots, ...((parsed.settings && parsed.settings.adSlots) || {}) }
      }),
      stats: { ...DEFAULT_DB.stats, ...(parsed.stats || {}) }
    };
  } catch (err) {
    console.error('DB load error, resetting:', err.message);
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
}

let db = loadDB();

function saveDB() {
  // Clean up expired sessions (> 2 hours) & expired download tokens (> 10 min)
  const now = Date.now();
  for (const [sid, s] of Object.entries(db.sessions)) {
    if (now - s.createdAt > 2 * 60 * 60 * 1000) delete db.sessions[sid];
  }
  for (const [tok, t] of Object.entries(db.downloadTokens)) {
    if (now > t.expiresAt) delete db.downloadTokens[tok];
  }
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

// Helpers
function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  const raw = fwd ? String(fwd).split(',')[0].trim() : (req.socket.remoteAddress || 'unknown');
  return crypto.createHash('sha256').update(raw + SERVER_SECRET).digest('hex').slice(0, 16);
}

function generateKeyCode(prefix = 'VG') {
  const cleanPrefix = (prefix || 'VG').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'VG';
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${cleanPrefix}-${seg()}-${seg()}-${seg()}`;
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SERVER_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyAdminToken(req) {
  const auth = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || !token.includes('.')) return false;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SERVER_SECRET).update(data).digest('base64url');
  if (sig !== expected) return false;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    return parsed.role === 'admin' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function serveStatic(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

// Link-locker steps are not offered: without provider-side token validation the
// callback can be called directly. A server-enforced timer is used instead.
function getGateStepsForMode(settings) {
  const mode = settings.gateMode;
  const steps = [];
  if (settings.requireTelegramJoin && settings.telegramUrl) {
    steps.push({
      type: 'telegram',
      label: settings.telegramLabel || 'Join Our Telegram Channel',
      telegramUrl: settings.telegramUrl,
      seconds: 5
    });
  }
  if (mode === 'timer') {
    const count = Math.max(1, Math.min(3, Number(settings.timerSteps) || 1));
    for (let i = 1; i <= count; i++) {
      steps.push({ type: 'timer', label: `Ad Checkpoint ${i}`, seconds: Math.max(3, Number(settings.timerSeconds) || 10) });
    }
  } else if (mode === 'linklocker') {
    if (settings.smartlinkUrl && settings.smartlinkUrl.trim()) {
      steps.push({ type: 'smartlink', label: 'Sponsored Offer Verification', smartlinkUrl: settings.smartlinkUrl.trim(), seconds: 10 });
    } else {
      steps.push({ type: 'timer', label: 'Ad Verification Timer', seconds: Math.max(3, Number(settings.timerSeconds) || 10) });
    }
  } else {
    // hybrid
    steps.push({ type: 'timer', label: 'Ad Verification Timer', seconds: Math.max(3, Number(settings.timerSeconds) || 10) });
    if (settings.smartlinkUrl && settings.smartlinkUrl.trim()) {
      steps.push({ type: 'smartlink', label: 'Sponsored Offer Verification', smartlinkUrl: settings.smartlinkUrl.trim(), seconds: 10 });
    } else {
      steps.push({ type: 'timer', label: 'Final Checkpoint', seconds: Math.max(3, Number(settings.timerSeconds) || 10) });
    }
  }
  return steps;
}

// The smartlink URL is only reachable through /api/gate/go, so the server sees it being opened
function publicStep(step) {
  if (!step) return null;
  const { smartlinkUrl, ...rest } = step;
  return rest;
}

function publicSettings(settings) {
  const { fixedKey, smartlinkUrl, linkLockerUrl, linkLockerProvider, ...rest } = settings;
  return { ...rest, keyExpires: !(fixedKey || '').trim() };
}

const activeDownloads = new Set();

function finalizeReward(session) {
  if (session.reward) return session.reward;
  db.stats.gateCompletions += 1;

  if (session.targetType === 'key') {
    const hours = Math.max(1, Number(db.settings.keyDurationHours) || 24);
    const now = Date.now();
    const customFixedKey = (db.settings.fixedKey || '').trim();
    if (customFixedKey) {
      db.stats.totalKeysIssued += 1;
      session.reward = {
        type: 'key',
        key: customFixedKey,
        tier: 'free',
        expiresAt: null, // one shared key: it stays valid until the admin changes it
        durationHours: null
      };
    } else {
      const keyObj = {
        code: generateKeyCode(db.settings.brandName.slice(0, 2)),
        tier: 'free',
        createdAt: now,
        expiresAt: now + hours * 60 * 60 * 1000,
        hwid: null,
        revoked: false,
        ipHash: session.ipHash
      };
      db.keys.unshift(keyObj);
      if (db.keys.length > 2000) db.keys = db.keys.slice(0, 2000);
      db.stats.totalKeysIssued += 1;
      session.reward = {
        type: 'key',
        key: keyObj.code,
        tier: keyObj.tier,
        expiresAt: keyObj.expiresAt,
        durationHours: hours
      };
    }
  } else {
    const file = db.files.find((f) => f.id === session.fileId);
    if (!file) throw new Error('Target file not found');
    const dlToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
    db.downloadTokens[dlToken] = {
      fileId: file.id,
      filename: file.filename,
      displayName: file.name,
      expiresAt,
      used: false
    };
    session.reward = {
      type: 'file',
      fileId: file.id,
      fileName: file.name,
      version: file.version,
      sizeLabel: file.sizeLabel,
      downloadUrl: `/api/download/${dlToken}`,
      expiresAt
    };
  }
  session.completed = true;
  saveDB();
  return session.reward;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = req.method;

  try {
    // ── PUBLIC CONFIG ──
    if (method === 'GET' && pathname === '/api/config') {
      const now = Date.now();
      const activeKeys = db.keys.filter((k) => !k.revoked && (!k.expiresAt || k.expiresAt > now)).length;
      const steps = getGateStepsForMode(db.settings);
      return sendJson(res, 200, {
        settings: publicSettings(db.settings),
        stepsCount: steps.length,
        files: db.files.map((f) => ({
          id: f.id,
          name: f.name,
          version: f.version,
          sizeLabel: f.sizeLabel,
          description: f.description,
          downloads: f.downloads
        })),
        publicStats: {
          activeKeys,
          totalKeysIssued: db.stats.totalKeysIssued,
          totalDownloads: db.stats.totalDownloads
        }
      });
    }

    // ── START GATE SESSION ──
    if (method === 'POST' && pathname === '/api/gate/start') {
      const body = await readJsonBody(req);
      const targetType = body.targetType === 'file' ? 'file' : 'key';
      let fileId = null;
      if (targetType === 'file') {
        const file = db.files.find((f) => f.id === body.fileId);
        if (!file) return sendJson(res, 404, { error: 'File not found' });
        fileId = file.id;
      }
      const steps = getGateStepsForMode(db.settings);
      const sessionId = crypto.randomBytes(16).toString('hex');
      const now = Date.now();
      const session = {
        id: sessionId,
        ipHash: getClientIp(req),
        targetType,
        fileId,
        steps,
        currentStepIndex: 0,
        stepStartedAt: now,
        completed: false,
        reward: null,
        createdAt: now
      };
      db.sessions[sessionId] = session;
      db.stats.gateStarts += 1;
      saveDB();

      return sendJson(res, 200, {
        sessionId,
        totalSteps: steps.length,
        currentStepIndex: 0,
        step: publicStep(steps[0])
      });
    }

    // ── GET GATE SESSION STATUS ──
    if (method === 'GET' && pathname === '/api/gate/status') {
      const sid = urlObj.searchParams.get('session');
      const session = sid && db.sessions[sid];
      if (!session) return sendJson(res, 404, { error: 'Session expired or invalid. Please start again.' });

      const currentStep = session.steps[session.currentStepIndex] || null;
      const elapsedSec = Math.floor((Date.now() - session.stepStartedAt) / 1000);
      const remainingSec = currentStep ? Math.max(0, currentStep.seconds - elapsedSec) : 0;

      return sendJson(res, 200, {
        sessionId: session.id,
        targetType: session.targetType,
        completed: session.completed,
        totalSteps: session.steps.length,
        currentStepIndex: session.currentStepIndex,
        step: publicStep(currentStep),
        remainingSeconds: remainingSec,
        reward: session.completed ? session.reward : null
      });
    }

    // ── OPEN SPONSORED LINK (records the open server-side, then redirects) ──
    if (method === 'GET' && pathname === '/api/gate/go') {
      const sid = urlObj.searchParams.get('session');
      const session = sid && db.sessions[sid];
      const step = session && !session.completed && session.steps[session.currentStepIndex];
      if (!step || step.type !== 'smartlink') {
        res.writeHead(302, { Location: '/' });
        return res.end();
      }
      if (!session.smartlinkOpenedAt) {
        session.smartlinkOpenedAt = Date.now();
        saveDB();
      }
      res.writeHead(302, { Location: step.smartlinkUrl, 'Cache-Control': 'no-store' });
      return res.end();
    }

    // ── ADVANCE TIMER STEP (SERVER-SIDE ANTI-BYPASS CHECK) ──
    if (method === 'POST' && pathname === '/api/gate/advance') {
      const body = await readJsonBody(req);
      const session = body.sessionId && db.sessions[body.sessionId];
      if (!session) return sendJson(res, 404, { error: 'Invalid or expired session.' });
      if (session.completed) return sendJson(res, 200, { completed: true, reward: session.reward });

      const step = session.steps[session.currentStepIndex];
      if (!step) return sendJson(res, 400, { error: 'No active step.' });
      if (step.type === 'telegram' && !body.telegramClicked) {
        return sendJson(res, 400, { error: 'Please click the Join Telegram button first.' });
      }
      if (step.type === 'smartlink') {
        if (!session.smartlinkOpenedAt) {
          return sendJson(res, 400, { error: 'Please click the Sponsored Offer button first.' });
        }
        const awaySec = Number(body.awaySeconds) || 0;
        const openedMs = Date.now() - session.smartlinkOpenedAt;
        if (awaySec < step.seconds - 1 || openedMs < step.seconds * 1000 - 500) {
          return sendJson(res, 429, { error: `Please stay on the Sponsored Ad tab for at least ${step.seconds} seconds.` });
        }
      }

      const elapsedMs = Date.now() - session.stepStartedAt;
      const requiredMs = step.seconds * 1000 - 500; // 0.5s network grace
      if (elapsedMs < requiredMs) {
        const waitMore = Math.ceil((requiredMs - elapsedMs) / 1000);
        return sendJson(res, 429, { error: `Anti-bypass check: Please wait ${waitMore}s more before continuing.` });
      }

      session.currentStepIndex += 1;
      session.stepStartedAt = Date.now();

      if (session.currentStepIndex >= session.steps.length) {
        const reward = finalizeReward(session);
        return sendJson(res, 200, { completed: true, reward });
      }

      saveDB();
      return sendJson(res, 200, {
        completed: false,
        currentStepIndex: session.currentStepIndex,
        totalSteps: session.steps.length,
        step: publicStep(session.steps[session.currentStepIndex])
      });
    }

    // ── PROTECTED SIGNED ONE-TIME FILE DOWNLOAD ──
    if (method === 'GET' && pathname.startsWith('/api/download/')) {
      const dlToken = pathname.slice('/api/download/'.length);
      const record = db.downloadTokens[dlToken];
      if (!record || Date.now() > record.expiresAt) {
        res.writeHead(410, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Download link expired or invalid. Please complete the verification again.');
      }
      if (record.used || activeDownloads.has(dlToken)) {
        res.writeHead(410, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('This one-time download link was already used. Please complete the verification again.');
      }
      const fullPath = path.join(STORAGE_DIR, path.basename(record.filename));
      if (!fs.existsSync(fullPath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('File missing on server.');
      }

      // Spend the link only once the whole file was sent, so a dropped connection can retry
      activeDownloads.add(dlToken);
      res.on('finish', () => {
        record.used = true;
        db.stats.totalDownloads += 1;
        const f = db.files.find((x) => x.id === record.fileId);
        if (f) f.downloads += 1;
        saveDB();
      });
      res.on('close', () => activeDownloads.delete(dlToken));

      const stat = fs.statSync(fullPath);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${path.basename(record.filename)}"`,
        'Content-Length': stat.size,
        'Cache-Control': 'no-store'
      });
      return fs.createReadStream(fullPath).pipe(res);
    }

    // ── EXTERNAL APP / CLIENT KEY VERIFICATION API ──
    if (method === 'POST' && pathname === '/api/verify-key') {
      const body = await readJsonBody(req);
      const code = String(body.key || '').trim().toUpperCase();
      const hwid = body.hwid ? String(body.hwid).trim().slice(0, 128) : null;
      if (!code) return sendJson(res, 400, { valid: false, reason: 'Missing key' });

      const fixed = (db.settings.fixedKey || '').trim().toUpperCase();
      if (fixed && code === fixed) {
        return sendJson(res, 200, {
          valid: true,
          tier: 'free',
          expiresAt: null,
          remainingSeconds: null,
          hwidBound: false
        });
      }

      const keyObj = db.keys.find((k) => k.code.toUpperCase() === code);
      if (!keyObj) return sendJson(res, 404, { valid: false, reason: 'Key not found' });
      if (keyObj.revoked) return sendJson(res, 403, { valid: false, reason: 'Key has been revoked' });
      if (keyObj.expiresAt && Date.now() > keyObj.expiresAt) {
        return sendJson(res, 403, { valid: false, reason: 'Key expired' });
      }
      if (hwid) {
        if (!keyObj.hwid) {
          keyObj.hwid = hwid;
          saveDB();
        } else if (keyObj.hwid !== hwid) {
          return sendJson(res, 403, { valid: false, reason: 'Key is locked to another device (HWID mismatch)' });
        }
      }

      const remainingSeconds = keyObj.expiresAt ? Math.max(0, Math.floor((keyObj.expiresAt - Date.now()) / 1000)) : null;
      return sendJson(res, 200, {
        valid: true,
        tier: keyObj.tier,
        expiresAt: keyObj.expiresAt,
        remainingSeconds,
        hwidBound: Boolean(keyObj.hwid)
      });
    }

    // ── ADMIN LOGIN ──
    if (method === 'POST' && pathname === '/api/admin/login') {
      const body = await readJsonBody(req);
      if (String(body.password || '') !== ADMIN_PASSWORD) {
        return sendJson(res, 401, { error: 'Incorrect admin password' });
      }
      const token = signToken({ role: 'admin', exp: Date.now() + 24 * 60 * 60 * 1000 });
      return sendJson(res, 200, { token });
    }

    // ── ADMIN PROTECTED ROUTES ──
    if (pathname.startsWith('/api/admin/')) {
      if (!verifyAdminToken(req)) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }

      if (method === 'GET' && pathname === '/api/admin/dashboard') {
        const now = Date.now();
        const activeKeys = db.keys.filter((k) => !k.revoked && (!k.expiresAt || k.expiresAt > now)).length;
        const conversionRate = db.stats.gateStarts > 0
          ? Math.round((db.stats.gateCompletions / db.stats.gateStarts) * 100)
          : 0;
        return sendJson(res, 200, {
          settings: db.settings,
          files: db.files,
          keys: db.keys.slice(0, 100),
          stats: { ...db.stats, activeKeys, conversionRate }
        });
      }

      if (method === 'POST' && pathname === '/api/admin/settings') {
        const body = await readJsonBody(req);
        const s = db.settings;
        if (typeof body.brandName === 'string' && body.brandName.trim()) s.brandName = body.brandName.trim().slice(0, 60);
        if (typeof body.brandTagline === 'string') s.brandTagline = body.brandTagline.trim().slice(0, 120);
        if (typeof body.brandLogoUrl === 'string') s.brandLogoUrl = body.brandLogoUrl.trim().slice(0, 400);
        if (typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim())) s.accentColor = body.accentColor.trim();
        if (typeof body.announcementEnabled === 'boolean') s.announcementEnabled = body.announcementEnabled;
        if (typeof body.announcementText === 'string') s.announcementText = body.announcementText.trim().slice(0, 240);
        if (typeof body.keyCardTitle === 'string' && body.keyCardTitle.trim()) s.keyCardTitle = body.keyCardTitle.trim().slice(0, 80);
        if (typeof body.keyCardDesc === 'string') s.keyCardDesc = body.keyCardDesc.trim().slice(0, 220);
        if (typeof body.keyButtonText === 'string' && body.keyButtonText.trim()) s.keyButtonText = body.keyButtonText.trim().slice(0, 50);
        if (typeof body.showVipCard === 'boolean') s.showVipCard = body.showVipCard;
        if (typeof body.youtubeUrl === 'string') s.youtubeUrl = body.youtubeUrl.trim().slice(0, 300);
        if (typeof body.youtubeLabel === 'string') s.youtubeLabel = body.youtubeLabel.trim().slice(0, 40);
        if (typeof body.discordUrl === 'string') s.discordUrl = body.discordUrl.trim().slice(0, 300);
        if (typeof body.discordLabel === 'string') s.discordLabel = body.discordLabel.trim().slice(0, 40);
        if (typeof body.footerText === 'string') s.footerText = body.footerText.trim().slice(0, 160);
        if (Array.isArray(body.vipFeatures)) s.vipFeatures = body.vipFeatures.map(x => String(x).trim()).filter(Boolean).slice(0, 8);
        if (Array.isArray(body.rewardButtons)) {
          s.rewardButtons = body.rewardButtons
            .map(b => ({
              label: String((b && b.label) || '').trim().slice(0, 60),
              url: String((b && b.url) || '').trim().slice(0, 400),
              style: ['primary', 'vip', 'outline', 'danger'].includes(b && b.style) ? b.style : 'outline'
            }))
            .filter(b => b.label && b.url)
            .slice(0, 12);
        }
        if (['hybrid', 'timer', 'linklocker'].includes(body.gateMode)) s.gateMode = body.gateMode;
        if (body.timerSeconds !== undefined) s.timerSeconds = Math.max(3, Math.min(120, Number(body.timerSeconds) || 10));
        if (body.timerSteps !== undefined) s.timerSteps = Math.max(1, Math.min(3, Number(body.timerSteps) || 1));
        if (body.keyDurationHours !== undefined) s.keyDurationHours = Math.max(1, Math.min(720, Number(body.keyDurationHours) || 24));
        if (typeof body.fixedKey === 'string') s.fixedKey = body.fixedKey.trim().slice(0, 120);
        if (typeof body.requireTelegramJoin === 'boolean') s.requireTelegramJoin = body.requireTelegramJoin;
        if (typeof body.telegramUrl === 'string') s.telegramUrl = body.telegramUrl.trim().slice(0, 300);
        if (typeof body.telegramLabel === 'string') s.telegramLabel = body.telegramLabel.trim().slice(0, 100);
        if (typeof body.smartlinkUrl === 'string') s.smartlinkUrl = body.smartlinkUrl.trim().slice(0, 500);
        if (typeof body.linkLockerProvider === 'string') s.linkLockerProvider = body.linkLockerProvider.trim().slice(0, 60);
        if (typeof body.linkLockerUrl === 'string') s.linkLockerUrl = body.linkLockerUrl.trim().slice(0, 500);
        if (typeof body.requireAdblockOff === 'boolean') s.requireAdblockOff = body.requireAdblockOff;
        if (typeof body.vipTitle === 'string') s.vipTitle = body.vipTitle.trim().slice(0, 80);
        if (typeof body.vipPrice === 'string') s.vipPrice = body.vipPrice.trim().slice(0, 40);
        if (typeof body.vipBuyUrl === 'string') s.vipBuyUrl = body.vipBuyUrl.trim().slice(0, 300);
        if (body.adSlots && typeof body.adSlots === 'object') {
          if (typeof body.adSlots.topBanner === 'string') s.adSlots.topBanner = body.adSlots.topBanner;
          if (typeof body.adSlots.gateSlot === 'string') s.adSlots.gateSlot = body.adSlots.gateSlot;
          if (typeof body.adSlots.rewardBanner === 'string') s.adSlots.rewardBanner = body.adSlots.rewardBanner;
        }
        saveDB();
        return sendJson(res, 200, { ok: true, settings: s });
      }

      if (method === 'POST' && pathname === '/api/admin/keys/create') {
        const body = await readJsonBody(req);
        const tier = body.tier === 'vip' ? 'vip' : 'free';
        const days = Number(body.days);
        const now = Date.now();
        const expiresAt = days === 0 ? null : now + (days > 0 ? days : 30) * 24 * 60 * 60 * 1000;
        const keyObj = {
          code: generateKeyCode(tier === 'vip' ? 'VIP' : db.settings.brandName.slice(0, 2)),
          tier,
          createdAt: now,
          expiresAt,
          hwid: null,
          revoked: false,
          ipHash: 'admin'
        };
        db.keys.unshift(keyObj);
        db.stats.totalKeysIssued += 1;
        saveDB();
        return sendJson(res, 200, { ok: true, key: keyObj });
      }

      if (method === 'POST' && pathname === '/api/admin/keys/revoke') {
        const body = await readJsonBody(req);
        const k = db.keys.find((x) => x.code === body.code);
        if (!k) return sendJson(res, 404, { error: 'Key not found' });
        k.revoked = !k.revoked;
        saveDB();
        return sendJson(res, 200, { ok: true, key: k });
      }

      if (method === 'POST' && pathname === '/api/admin/files/upload') {
        const body = await readJsonBody(req, 25 * 1024 * 1024);
        if (!body.name || !body.filename || !body.base64) {
          return sendJson(res, 400, { error: 'Missing file fields' });
        }
        const safeName = Date.now() + '_' + path.basename(body.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
        const buf = Buffer.from(body.base64, 'base64');
        fs.writeFileSync(path.join(STORAGE_DIR, safeName), buf);
        const sizeKB = buf.length / 1024;
        const sizeLabel = sizeKB > 1024 ? `${(sizeKB / 1024).toFixed(2)} MB` : `${sizeKB.toFixed(1)} KB`;
        const fileEntry = {
          id: 'file-' + crypto.randomBytes(6).toString('hex'),
          name: String(body.name).trim().slice(0, 80),
          filename: safeName,
          version: String(body.version || '1.0').trim().slice(0, 20),
          sizeLabel,
          description: String(body.description || '').trim().slice(0, 200),
          downloads: 0,
          createdAt: Date.now()
        };
        db.files.unshift(fileEntry);
        saveDB();
        return sendJson(res, 200, { ok: true, file: fileEntry });
      }

      if (method === 'POST' && pathname === '/api/admin/files/delete') {
        const body = await readJsonBody(req);
        const idx = db.files.findIndex((f) => f.id === body.id);
        if (idx === -1) return sendJson(res, 404, { error: 'File not found' });
        const [removed] = db.files.splice(idx, 1);
        const diskPath = path.join(STORAGE_DIR, path.basename(removed.filename));
        if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
        saveDB();
        return sendJson(res, 200, { ok: true });
      }
    }

    // ── STATIC PAGES ──
    if (method === 'GET') {
      if (pathname === '/' || pathname === '/index.html') {
        return serveStatic(res, path.join(PUBLIC_DIR, 'index.html'));
      }
      if (pathname === '/gate' || pathname === '/gate.html') {
        return serveStatic(res, path.join(PUBLIC_DIR, 'gate.html'));
      }
      if (pathname === '/admin' || pathname === '/admin.html') {
        return serveStatic(res, path.join(PUBLIC_DIR, 'admin.html'));
      }
      const safeRel = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
      return serveStatic(res, path.join(PUBLIC_DIR, safeRel));
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, () => {
  console.log(`\n🚀 ARENA KEY PORTAL running at: http://localhost:${PORT}`);
  console.log(`🔐 Admin Panel: http://localhost:${PORT}/admin`);
  console.log(usesEnvPassword ? '   Password: from ADMIN_PASSWORD\n' : `   Password is saved in: ${path.join(DATA_DIR, 'admin-password.txt')}\n`);
});
