import express, { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';
import {
  checkContentSafety,
  clearAllSessionKeysForUser,
  clearSessionOnlyKey,
  encryptApiKey,
  generateId,
  generateSessionToken,
  getSessionOnlyKey,
  hashPassword,
  setSessionOnlyKey,
  verifyPassword,
} from './security.ts';
import {
  evaluateBadgesForUser,
  extractMentions,
  logAudit,
  normalizeTags,
  runMatchingForPost,
} from './engines.ts';
import {
  PROVIDER_CATALOG,
  streamAiCompletion,
  suggestTagsWithAi,
  testProviderConnection,
} from './aiProviders.ts';
import { broadcastToRoom, broadcastToUser } from './wsHub.ts';

export interface AuthedRequest extends Request {
  user?: {
    id: string;
    student_id: string;
    display_name: string;
    email: string | null;
    role: 'student' | 'staff';
    university_id: string | null;
    bio: string;
    avatar_color: string;
    interests: string[];
    theme: string;
    training_opt_in: boolean;
    onboarding_completed: boolean;
  };
  sessionToken?: string;
}

const AVATAR_PALETTE = ['#665CE6', '#0EA5E9', '#EC4899', '#F97316', '#14B8A6', '#8B5CF6'];

function mapUserRow(row: any) {
  return {
    id: row.id,
    student_id: row.student_id,
    display_name: row.display_name,
    email: row.email || null,
    role: row.role as 'student' | 'staff',
    university_id: row.university_id || null,
    bio: row.bio || '',
    avatar_color: row.avatar_color || '#665CE6',
    interests: safeJsonParse(row.interests_json, []),
    theme: row.theme || 'light',
    training_opt_in: Boolean(row.training_opt_in),
    onboarding_completed: Boolean(row.onboarding_completed),
    created_at: row.created_at,
  };
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function createSession(userId: string, res: Response): string {
  const token = generateSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 14 * 24 * 3600 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expiresAt,
    now.toISOString()
  );
  const reqObj = res.req as Request | undefined;
  const isHttps =
    Boolean(reqObj?.secure) ||
    String(reqObj?.headers?.['x-forwarded-proto'] || '').includes('https');
  res.cookie('saathi_session', token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 14 * 24 * 3600 * 1000,
  });
  return token;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookieToken = req.cookies?.saathi_session;
  const token = bearerToken || cookieToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const row = db
    .prepare(
      `SELECT u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`
    )
    .get(token, new Date().toISOString()) as any;

  if (!row) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.user = mapUserRow(row);
  req.sessionToken = token;
  next();
}

function isCourseMember(courseId: string, userId: string): { role: string } | undefined {
  return db
    .prepare('SELECT role FROM course_memberships WHERE course_id = ? AND user_id = ?')
    .get(courseId, userId) as { role: string } | undefined;
}

function isSharedBoxMember(boxId: string, userId: string): { role: string; status: string } | undefined {
  return db
    .prepare('SELECT role, status FROM shared_box_members WHERE box_id = ? AND user_id = ?')
    .get(boxId, userId) as { role: string; status: string } | undefined;
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // =========================================================================
  // AUTH & IDENTITY
  // =========================================================================

  router.get('/auth/demo-accounts', (_req, res) => {
    const accounts = db
      .prepare(
        `SELECT id, student_id, display_name, role, bio, avatar_color
         FROM users
         WHERE id IN ('usr_marie', 'usr_aanya', 'usr_kabir', 'usr_zoya', 'usr_alex', 'usr_elena')
         ORDER BY CASE id
           WHEN 'usr_marie' THEN 1
           WHEN 'usr_aanya' THEN 2
           WHEN 'usr_kabir' THEN 3
           WHEN 'usr_zoya' THEN 4
           WHEN 'usr_alex' THEN 5
           WHEN 'usr_elena' THEN 6
         END`
      )
      .all();
    res.json({ accounts });
  });

  router.get('/catalog/universities-courses', (_req, res) => {
    const universities = db.prepare('SELECT * FROM universities ORDER BY name ASC').all();
    const courses = db
      .prepare(
        `SELECT c.*, u.display_name as facilitator_name,
         (SELECT COUNT(*) FROM course_memberships cm WHERE cm.course_id = c.id) as member_count
         FROM courses c
         LEFT JOIN users u ON u.id = c.facilitator_id
         ORDER BY CASE WHEN c.id = 'course_ai_creativity' THEN 0 ELSE 1 END, c.code ASC`
      )
      .all();
    res.json({ universities, courses });
  });

  router.post('/auth/signup', (req, res) => {
    const { studentId, displayName, passcode, role, email } = req.body || {};
    const rawName = String(displayName || '').trim();
    const rawId = String(studentId || '').trim();

    // Prototype mode: allow empty fields by generating a friendly handle/name automatically
    const fallbackSuffix = Math.floor(1000 + Math.random() * 9000);
    let cleanName = rawName || rawId || `Guest ${fallbackSuffix}`;
    cleanName = cleanName.slice(0, 64);

    let cleanId = (rawId || rawName)
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/\s+/g, '.')
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 28);

    if (cleanId.length < 2) {
      cleanId = `student.${fallbackSuffix}`;
    }

    const cleanPass = String(passcode || '').trim() || `proto-${Math.random().toString(36).slice(2, 8)}`;
    const chosenRole = role === 'staff' ? 'staff' : 'student';

    // If Student ID already exists, sign directly into that profile in prototype mode
    const existing = db.prepare('SELECT * FROM users WHERE LOWER(student_id) = ?').get(cleanId) as any;
    if (existing) {
      const token = createSession(existing.id, res);
      logAudit(existing.id, 'auth.login_via_signup', 'user', existing.id);
      res.status(200).json({ user: mapUserRow(existing), token });
      return;
    }

    const userId = generateId('usr');
    const now = new Date().toISOString();
    const color = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

    db.prepare(
      `INSERT INTO users
       (id, student_id, display_name, email, password_hash, role, university_id, bio, avatar_color, interests_json, theme, training_opt_in, onboarding_completed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'uni_csm', '', ?, '[]', 'light', 0, 0, ?)`
    ).run(userId, cleanId, cleanName, email ? String(email).trim() : null, hashPassword(cleanPass), chosenRole, color, now);

    db.prepare(
      `INSERT INTO ai_model_preferences
       (user_id, favourite_provider, favourite_model, default_myspace_provider, default_myspace_model, default_sharedbox_provider, default_sharedbox_model, updated_at)
       VALUES (?, 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', ?)`
    ).run(userId, now);

    // Auto-enroll in flagship seminar & Narrative Environments so the workspace is immediately rich
    db.prepare(
      `INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at)
       VALUES ('course_ai_creativity', ?, ?, ?)`
    ).run(userId, chosenRole, now);
    db.prepare(
      `INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at)
       VALUES ('course_narrative', ?, ?, ?)`
    ).run(userId, chosenRole, now);

    const token = createSession(userId, res);
    logAudit(userId, 'auth.signup', 'user', userId, { studentId: cleanId, role: chosenRole });

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    res.status(201).json({ user: mapUserRow(created), token });
  });

  router.post('/auth/login', (req, res) => {
    const { studentId, passcode } = req.body || {};
    const rawInput = String(studentId || '').trim();
    const cleanId = rawInput.toLowerCase().replace(/^@+/, '');

    // Prototype mode: clicking Sign In with empty fields signs straight into Aksh
    if (!cleanId) {
      const aksh = db.prepare("SELECT * FROM users WHERE id = 'usr_marie' OR LOWER(student_id) = 'aksh' LIMIT 1").get() as any;
      if (aksh) {
        const token = createSession(aksh.id, res);
        logAudit(aksh.id, 'auth.prototype_login', 'user', aksh.id);
        res.json({ user: mapUserRow(aksh), token });
        return;
      }
    }

    // Match by Student ID, display name, or email — no password block in prototype mode
    let row = db
      .prepare('SELECT * FROM users WHERE LOWER(student_id) = ? OR LOWER(display_name) = ? OR LOWER(email) = ?')
      .get(cleanId, rawInput.toLowerCase(), cleanId) as any;

    if (!row) {
      // Auto-create a ready-to-use profile for any name/ID typed into Sign In
      const derivedId =
        cleanId.replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '').slice(0, 28) ||
        `student.${Math.floor(1000 + Math.random() * 9000)}`;
      const displayName = rawInput.replace(/^@+/, '').slice(0, 64) || derivedId;
      const randomPass = String(passcode || '').trim() || `proto-${Math.random().toString(36).slice(2, 8)}`;
      const userId = generateId('usr');
      const now = new Date().toISOString();
      const color = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

      // Handle collision if derivedId already exists
      const uniqueId = db.prepare('SELECT id FROM users WHERE LOWER(student_id) = ?').get(derivedId)
        ? `${derivedId.slice(0, 22)}.${Math.floor(100 + Math.random() * 900)}`
        : derivedId;

      db.prepare(
        `INSERT INTO users
         (id, student_id, display_name, email, password_hash, role, university_id, bio, avatar_color, interests_json, theme, training_opt_in, onboarding_completed, created_at)
         VALUES (?, ?, ?, NULL, ?, 'student', 'uni_csm', '', ?, '[]', 'light', 0, 1, ?)`
      ).run(userId, uniqueId, displayName, hashPassword(randomPass), color, now);

      db.prepare(
        `INSERT INTO ai_model_preferences
         (user_id, favourite_provider, favourite_model, default_myspace_provider, default_myspace_model, default_sharedbox_provider, default_sharedbox_model, updated_at)
         VALUES (?, 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', ?)`
      ).run(userId, now);

      db.prepare(
        `INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at)
         VALUES ('course_ai_creativity', ?, 'student', ?)`
      ).run(userId, now);
      db.prepare(
        `INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at)
         VALUES ('course_narrative', ?, 'student', ?)`
      ).run(userId, now);

      row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      logAudit(userId, 'auth.auto_create_login', 'user', userId, { studentId: uniqueId });
    }

    const token = createSession(row.id, res);
    logAudit(row.id, 'auth.login', 'user', row.id);
    res.json({ user: mapUserRow(row), token });
  });

  router.post('/auth/demo-login', (req, res) => {
    const { studentId } = req.body || {};
    let cleanId = String(studentId || '').trim().toLowerCase();
    if (cleanId === 'marie.l') cleanId = 'aksh';
    const row = db
      .prepare('SELECT * FROM users WHERE LOWER(student_id) = ? AND is_sample = 1')
      .get(cleanId) as any;
    if (!row) {
      res.status(404).json({ error: 'Sample profile not found.' });
      return;
    }
    const token = createSession(row.id, res);
    logAudit(row.id, 'auth.demo_login', 'user', row.id);
    res.json({ user: mapUserRow(row), token });
  });

  router.post('/auth/reset-passcode', (req, res) => {
    const { studentId, displayName, newPasscode } = req.body || {};
    const cleanId = String(studentId || '').trim().toLowerCase().replace(/^@+/, '');
    const cleanName = String(displayName || '').trim().toLowerCase();
    const pass = String(newPasscode || '').trim();
    if (pass.length < 4) {
      res.status(400).json({ error: 'New passcode must be at least 4 characters.' });
      return;
    }
    const row = db.prepare('SELECT * FROM users WHERE LOWER(student_id) = ?').get(cleanId) as any;
    if (!row || row.display_name.toLowerCase() !== cleanName) {
      res.status(404).json({ error: 'Student ID and display name did not match an existing profile.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(pass), row.id);
    logAudit(row.id, 'auth.reset_passcode', 'user', row.id);
    res.json({ ok: true, message: 'Passcode updated. You can now sign in with your new passcode.' });
  });

  router.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.sessionToken) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
    }
    if (req.user) {
      clearAllSessionKeysForUser(req.user.id);
    }
    res.clearCookie('saathi_session', { path: '/' });
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const courses = db
      .prepare(
        `SELECT c.*, cm.role as membership_role, u.display_name as facilitator_name,
         (SELECT COUNT(*) FROM course_memberships m2 WHERE m2.course_id = c.id) as member_count
         FROM course_memberships cm
         JOIN courses c ON c.id = cm.course_id
         LEFT JOIN users u ON u.id = c.facilitator_id
         WHERE cm.user_id = ?
         ORDER BY CASE WHEN c.id = 'course_ai_creativity' THEN 0 ELSE 1 END, c.code ASC`
      )
      .all(userId);

    const badges = db
      .prepare(
        `SELECT b.*, c.title as course_title
         FROM badges b
         JOIN courses c ON c.id = b.course_id
         WHERE b.user_id = ?
         ORDER BY b.awarded_at DESC`
      )
      .all(userId);

    const unreadNotifications = (
      db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0').get(userId) as { c: number }
    ).c;

    const university = req.user!.university_id
      ? db.prepare('SELECT * FROM universities WHERE id = ?').get(req.user!.university_id)
      : null;

    res.json({
      user: req.user,
      university,
      courses,
      badges,
      unreadNotifications,
      sessionToken: req.sessionToken,
    });
  });

  // =========================================================================
  // ONBOARDING & PROFILE / SETTINGS
  // =========================================================================

  router.post('/onboarding/complete', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { universityId, courseIds, interests, bio, displayName } = req.body || {};
    const now = new Date().toISOString();

    const cleanInterests = Array.isArray(interests) ? normalizeTags(interests.map(String)) : [];

    db.prepare(
      `UPDATE users
       SET university_id = COALESCE(?, university_id),
           display_name = COALESCE(?, display_name),
           bio = COALESCE(?, bio),
           interests_json = ?,
           onboarding_completed = 1
       WHERE id = ?`
    ).run(
      universityId || null,
      displayName ? String(displayName).trim() : null,
      typeof bio === 'string' ? bio.trim().slice(0, 280) : null,
      JSON.stringify(cleanInterests),
      userId
    );

    const selectedCourses = Array.isArray(courseIds) && courseIds.length > 0 ? courseIds : ['course_narrative'];
    const insertMem = db.prepare(
      'INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
    );
    for (const cid of selectedCourses) {
      const courseExists = db.prepare('SELECT id FROM courses WHERE id = ?').get(cid);
      if (courseExists) {
        insertMem.run(cid, userId, req.user!.role, now);
      }
    }

    logAudit(userId, 'onboarding.complete', 'user', userId, { courses: selectedCourses });
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    res.json({ user: mapUserRow(updated) });
  });

  router.patch('/profile', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { displayName, bio, interests, theme, trainingOptIn, avatarColor } = req.body || {};

    const cleanInterests = Array.isArray(interests) ? JSON.stringify(normalizeTags(interests.map(String))) : undefined;
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;

    db.prepare(
      `UPDATE users
       SET display_name = ?,
           bio = ?,
           interests_json = ?,
           theme = ?,
           training_opt_in = ?,
           avatar_color = ?
       WHERE id = ?`
    ).run(
      displayName ? String(displayName).trim().slice(0, 64) : existing.display_name,
      typeof bio === 'string' ? bio.trim().slice(0, 320) : existing.bio,
      cleanInterests ?? existing.interests_json,
      theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : existing.theme,
      typeof trainingOptIn === 'boolean' ? (trainingOptIn ? 1 : 0) : existing.training_opt_in,
      typeof avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(avatarColor) ? avatarColor : existing.avatar_color,
      userId
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    res.json({ user: mapUserRow(updated) });
  });

  router.get('/profile/summary', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const badges = db
      .prepare(
        `SELECT b.*, c.title as course_title
         FROM badges b JOIN courses c ON c.id = b.course_id
         WHERE b.user_id = ? ORDER BY b.awarded_at DESC`
      )
      .all(userId);

    const posts = db
      .prepare(
        `SELECT p.*, c.title as course_title
         FROM course_posts p JOIN courses c ON c.id = p.course_id
         WHERE p.author_id = ? AND p.visibility = 'course' AND p.is_hidden = 0
         ORDER BY p.created_at DESC LIMIT 20`
      )
      .all(userId)
      .map((p: any) => ({
        ...p,
        tags: (db.prepare('SELECT tag FROM post_tags WHERE post_id = ?').all(p.id) as any[]).map((t) => t.tag),
        resources: safeJsonParse(p.resources_json, []),
      }));

    res.json({ user: req.user, badges, posts });
  });

  router.get('/account/export', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const conversations = db.prepare('SELECT * FROM private_conversations WHERE user_id = ?').all(userId) as any[];
    const messagesByConv: Record<string, any[]> = {};
    for (const c of conversations) {
      messagesByConv[c.id] = db.prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC').all(c.id);
    }
    const myBox = db.prepare('SELECT * FROM my_box_items WHERE user_id = ?').all(userId);
    const posts = db.prepare('SELECT * FROM course_posts WHERE author_id = ?').all(userId);
    const badges = db.prepare('SELECT * FROM badges WHERE user_id = ?').all(userId);
    const notifications = db.prepare('SELECT * FROM notifications WHERE user_id = ?').all(userId);

    logAudit(userId, 'account.export', 'user', userId);
    res.json({
      exportedAt: new Date().toISOString(),
      note: 'API keys are intentionally excluded from data exports for security.',
      profile: req.user,
      privateConversations: conversations.map((c) => ({ ...c, messages: messagesByConv[c.id] || [] })),
      myBoxItems: myBox,
      coursePosts: posts,
      badges,
      notifications,
    });
  });

  router.delete('/account', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const protectedDemo = new Set(['usr_marie', 'usr_alex', 'usr_maya', 'usr_alan', 'usr_elena']);
    if (protectedDemo.has(userId)) {
      res.status(400).json({ error: 'Seeded demo accounts cannot be deleted. Register a custom Student ID to test full account deletion.' });
      return;
    }
    clearAllSessionKeysForUser(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    res.clearCookie('saathi_session', { path: '/' });
    res.json({ ok: true });
  });

  // =========================================================================
  // STUDENT HOME OVERVIEW & GLOBAL SEARCH
  // =========================================================================

  router.get('/home', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;

    const recentChats = db
      .prepare(
        `SELECT pc.*,
         (SELECT content FROM chat_messages cm WHERE cm.conversation_id = pc.id ORDER BY cm.created_at DESC LIMIT 1) as last_message
         FROM private_conversations pc
         WHERE pc.user_id = ? AND pc.is_archived = 0
         ORDER BY pc.is_pinned DESC, pc.updated_at DESC
         LIMIT 5`
      )
      .all(userId);

    const recentMyBox = db
      .prepare('SELECT * FROM my_box_items WHERE user_id = ? ORDER BY updated_at DESC LIMIT 6')
      .all(userId)
      .map((item: any) => ({ ...item, tags: safeJsonParse(item.tags_json, []) }));

    const joinedCourses = db
      .prepare(
        `SELECT c.*, cm.role as membership_role, u.display_name as facilitator_name,
         (SELECT COUNT(*) FROM course_posts cp WHERE cp.course_id = c.id AND cp.visibility = 'course' AND cp.is_hidden = 0) as post_count,
         (SELECT COUNT(*) FROM course_memberships m2 WHERE m2.course_id = c.id) as member_count
         FROM course_memberships cm
         JOIN courses c ON c.id = cm.course_id
         LEFT JOIN users u ON u.id = c.facilitator_id
         WHERE cm.user_id = ?`
      )
      .all(userId);

    const recentDiscussions = db
      .prepare(
        `SELECT p.id, p.course_id, p.title, p.post_type, p.created_at, p.helpful_count,
                u.display_name as author_name, u.avatar_color as author_color, c.title as course_title,
                (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = p.id AND cm.is_hidden = 0) as comment_count
         FROM course_posts p
         JOIN course_memberships m ON m.course_id = p.course_id AND m.user_id = ?
         JOIN users u ON u.id = p.author_id
         JOIN courses c ON c.id = p.course_id
         WHERE p.visibility = 'course' AND p.is_hidden = 0
         ORDER BY p.created_at DESC
         LIMIT 6`
      )
      .all(userId);

    const mentionsAndReplies = db
      .prepare(
        `SELECT * FROM notifications
         WHERE user_id = ? AND type IN ('mention', 'reply')
         ORDER BY created_at DESC LIMIT 5`
      )
      .all(userId);

    const suggestions = db
      .prepare(
        `SELECT ms.*, u.display_name as matched_user_name, u.student_id as matched_student_id,
                u.avatar_color as matched_avatar_color, p.title as matched_post_title, c.title as course_title
         FROM matching_suggestions ms
         JOIN users u ON u.id = ms.matched_user_id
         JOIN course_posts p ON p.id = ms.matched_post_id
         JOIN courses c ON c.id = ms.course_id
         WHERE ms.user_id = ? AND ms.status IN ('pending', 'viewed')
         ORDER BY ms.created_at DESC LIMIT 4`
      )
      .all(userId)
      .map((s: any) => ({ ...s, shared_tags: safeJsonParse(s.shared_tags_json, []) }));

    const sharedBoxes = db
      .prepare(
        `SELECT sb.*, sbm.status as member_status, sbm.role as member_role, c.title as course_title,
         (SELECT COUNT(*) FROM shared_box_members m2 WHERE m2.box_id = sb.id) as participant_count
         FROM shared_box_members sbm
         JOIN shared_boxes sb ON sb.id = sbm.box_id
         JOIN courses c ON c.id = sb.course_id
         WHERE sbm.user_id = ?
         ORDER BY sb.updated_at DESC`
      )
      .all(userId);

    res.json({
      recentChats,
      recentMyBox,
      joinedCourses,
      recentDiscussions,
      mentionsAndReplies,
      suggestions,
      sharedBoxes,
    });
  });

  router.get('/search', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ chats: [], myBox: [], posts: [], sharedBoxes: [] });
      return;
    }
    const like = `%${q}%`;

    const chats = db
      .prepare(
        `SELECT id, title, updated_at FROM private_conversations
         WHERE user_id = ? AND title LIKE ? ORDER BY updated_at DESC LIMIT 6`
      )
      .all(userId, like);

    const myBox = db
      .prepare(
        `SELECT id, title, type, updated_at FROM my_box_items
         WHERE user_id = ? AND (title LIKE ? OR content LIKE ? OR tags_json LIKE ?)
         ORDER BY updated_at DESC LIMIT 6`
      )
      .all(userId, like, like, like);

    const posts = db
      .prepare(
        `SELECT DISTINCT p.id, p.course_id, p.title, p.post_type, c.title as course_title, u.display_name as author_name
         FROM course_posts p
         JOIN course_memberships cm ON cm.course_id = p.course_id AND cm.user_id = ?
         JOIN courses c ON c.id = p.course_id
         JOIN users u ON u.id = p.author_id
         LEFT JOIN post_tags pt ON pt.post_id = p.id
         WHERE p.visibility = 'course' AND p.is_hidden = 0
           AND (p.title LIKE ? OR p.content LIKE ? OR pt.tag LIKE ?)
         ORDER BY p.created_at DESC LIMIT 8`
      )
      .all(userId, like, like, like);

    const sharedBoxes = db
      .prepare(
        `SELECT sb.id, sb.name, sb.purpose, c.title as course_title
         FROM shared_box_members sbm
         JOIN shared_boxes sb ON sb.id = sbm.box_id
         JOIN courses c ON c.id = sb.course_id
         WHERE sbm.user_id = ? AND (sb.name LIKE ? OR sb.purpose LIKE ?)
         LIMIT 5`
      )
      .all(userId, like, like);

    res.json({ chats, myBox, posts, sharedBoxes });
  });

  // =========================================================================
  // AI PROVIDERS & MODELS ("Your AI. Your choice.")
  // =========================================================================

  router.get('/providers', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const rows = db
      .prepare(
        `SELECT id, provider, label, storage_mode, base_url, selected_model, available_models_json, status, last_tested_at, created_at
         FROM provider_connections WHERE user_id = ?`
      )
      .all(userId) as any[];

    const connections = rows.map((r) => {
      const sessionActive = r.storage_mode === 'session' ? Boolean(getSessionOnlyKey(userId, r.provider)) : true;
      return {
        id: r.id,
        provider: r.provider,
        label: r.label,
        storage_mode: r.storage_mode,
        base_url: r.base_url || '',
        selected_model: r.selected_model,
        available_models: safeJsonParse(r.available_models_json, PROVIDER_CATALOG[r.provider]?.defaultModels || []),
        status: sessionActive ? r.status : 'session_expired',
        last_tested_at: r.last_tested_at,
        created_at: r.created_at,
      };
    });

    let prefs = db.prepare('SELECT * FROM ai_model_preferences WHERE user_id = ?').get(userId) as any;
    if (!prefs) {
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO ai_model_preferences
         (user_id, favourite_provider, favourite_model, default_myspace_provider, default_myspace_model, default_sharedbox_provider, default_sharedbox_model, updated_at)
         VALUES (?, 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', ?)`
      ).run(userId, now);
      prefs = db.prepare('SELECT * FROM ai_model_preferences WHERE user_id = ?').get(userId);
    }

    const builtInAvailable = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');

    res.json({
      catalog: PROVIDER_CATALOG,
      builtInAvailable,
      connections,
      preferences: prefs,
    });
  });

  router.post('/providers/test', requireAuth, async (req: AuthedRequest, res) => {
    const { provider, apiKey, baseUrl, model } = req.body || {};
    const result = await testProviderConnection({
      provider: String(provider || ''),
      apiKey: String(apiKey || ''),
      baseUrl: baseUrl ? String(baseUrl) : undefined,
      model: model ? String(model) : undefined,
    });
    res.json(result);
  });

  router.post('/providers/connect', requireAuth, async (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { provider, apiKey, baseUrl, selectedModel, storageMode, availableModels, label } = req.body || {};
    const validProviders = new Set(['gemini', 'openai', 'anthropic', 'compatible']);
    if (!validProviders.has(provider)) {
      res.status(400).json({ error: 'Invalid provider.' });
      return;
    }
    const rawKey = String(apiKey || '').trim();
    if (!rawKey) {
      res.status(400).json({ error: 'API key is required.' });
      return;
    }

    const mode = storageMode === 'session' ? 'session' : 'vault';
    const now = new Date().toISOString();
    const modelName =
      String(selectedModel || '').trim() || PROVIDER_CATALOG[provider]?.defaultModels[0]?.id || 'gpt-4o-mini';
    const modelsList =
      Array.isArray(availableModels) && availableModels.length > 0
        ? availableModels
        : PROVIDER_CATALOG[provider]?.defaultModels || [];
    const displayLabel = String(label || PROVIDER_CATALOG[provider]?.name || provider).trim();

    let enc: { encrypted: string; iv: string; authTag: string } | null = null;
    if (mode === 'session') {
      setSessionOnlyKey(userId, provider, rawKey);
    } else {
      clearSessionOnlyKey(userId, provider);
      enc = encryptApiKey(rawKey);
    }

    const existing = db
      .prepare('SELECT id FROM provider_connections WHERE user_id = ? AND provider = ?')
      .get(userId, provider) as any;

    if (existing) {
      db.prepare(
        `UPDATE provider_connections
         SET label = ?, storage_mode = ?, encrypted_key = ?, iv = ?, auth_tag = ?, base_url = ?, selected_model = ?, available_models_json = ?, status = 'connected', last_tested_at = ?
         WHERE id = ?`
      ).run(
        displayLabel,
        mode,
        enc ? enc.encrypted : null,
        enc ? enc.iv : null,
        enc ? enc.authTag : null,
        baseUrl ? String(baseUrl).trim() : '',
        modelName,
        JSON.stringify(modelsList),
        now,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO provider_connections
         (id, user_id, provider, label, storage_mode, encrypted_key, iv, auth_tag, base_url, selected_model, available_models_json, status, last_tested_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'connected', ?, ?)`
      ).run(
        generateId('prov'),
        userId,
        provider,
        displayLabel,
        mode,
        enc ? enc.encrypted : null,
        enc ? enc.iv : null,
        enc ? enc.authTag : null,
        baseUrl ? String(baseUrl).trim() : '',
        modelName,
        JSON.stringify(modelsList),
        now,
        now
      );
    }

    logAudit(userId, 'provider.connect', 'provider', provider, { storageMode: mode, model: modelName });
    res.json({ ok: true, provider, selectedModel: modelName, storageMode: mode });
  });

  router.delete('/providers/:provider', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const provider = String(req.params.provider);
    clearSessionOnlyKey(userId, provider);
    db.prepare('DELETE FROM provider_connections WHERE user_id = ? AND provider = ?').run(userId, provider);
    logAudit(userId, 'provider.disconnect', 'provider', provider);
    res.json({ ok: true });
  });

  router.patch('/providers/preferences', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const {
      favouriteProvider,
      favouriteModel,
      defaultMyspaceProvider,
      defaultMyspaceModel,
      defaultSharedboxProvider,
      defaultSharedboxModel,
    } = req.body || {};

    const now = new Date().toISOString();
    const cur = (db.prepare('SELECT * FROM ai_model_preferences WHERE user_id = ?').get(userId) as any) || {};

    db.prepare(
      `INSERT INTO ai_model_preferences
       (user_id, favourite_provider, favourite_model, default_myspace_provider, default_myspace_model, default_sharedbox_provider, default_sharedbox_model, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         favourite_provider = excluded.favourite_provider,
         favourite_model = excluded.favourite_model,
         default_myspace_provider = excluded.default_myspace_provider,
         default_myspace_model = excluded.default_myspace_model,
         default_sharedbox_provider = excluded.default_sharedbox_provider,
         default_sharedbox_model = excluded.default_sharedbox_model,
         updated_at = excluded.updated_at`
    ).run(
      userId,
      favouriteProvider || cur.favourite_provider || 'builtin_gemini',
      favouriteModel || cur.favourite_model || 'gemini-4-hydrogen',
      defaultMyspaceProvider || cur.default_myspace_provider || 'builtin_gemini',
      defaultMyspaceModel || cur.default_myspace_model || 'gemini-4-hydrogen',
      defaultSharedboxProvider || cur.default_sharedbox_provider || 'builtin_gemini',
      defaultSharedboxModel || cur.default_sharedbox_model || 'gemini-4-hydrogen',
      now
    );

    const updated = db.prepare('SELECT * FROM ai_model_preferences WHERE user_id = ?').get(userId);
    res.json({ preferences: updated });
  });

  // =========================================================================
  // MY SPACE — STRICTLY PRIVATE AI WORKSPACE (Stage 2)
  // =========================================================================

  router.get('/my-space/conversations', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const archived = req.query.archived === '1' ? 1 : 0;
    const rows = db
      .prepare(
        `SELECT pc.*,
         (SELECT COUNT(*) FROM chat_messages cm WHERE cm.conversation_id = pc.id) as message_count,
         (SELECT content FROM chat_messages cm WHERE cm.conversation_id = pc.id ORDER BY cm.created_at DESC LIMIT 1) as preview
         FROM private_conversations pc
         WHERE pc.user_id = ? AND pc.is_archived = ?
         ORDER BY pc.is_pinned DESC, pc.updated_at DESC`
      )
      .all(userId, archived);
    res.json({ conversations: rows });
  });

  router.post('/my-space/conversations', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { title, courseId, provider, model } = req.body || {};
    const prefs = db.prepare('SELECT * FROM ai_model_preferences WHERE user_id = ?').get(userId) as any;
    const now = new Date().toISOString();
    const id = generateId('conv');

    db.prepare(
      `INSERT INTO private_conversations (id, user_id, course_id, title, provider, model, is_pinned, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      id,
      userId,
      courseId || null,
      String(title || 'New research exploration').trim().slice(0, 120),
      provider || prefs?.default_myspace_provider || 'builtin_gemini',
      model || prefs?.default_myspace_model || 'gemini-4-hydrogen',
      now,
      now
    );

    const conv = db.prepare('SELECT * FROM private_conversations WHERE id = ?').get(id);
    res.status(201).json({ conversation: conv });
  });

  router.get('/my-space/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const conv = db
      .prepare('SELECT * FROM private_conversations WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId);

    if (!conv) {
      res.status(404).json({ error: 'Private conversation not found.' });
      return;
    }

    const messages = db
      .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC')
      .all(req.params.id);

    const savedItems = db
      .prepare('SELECT * FROM my_box_items WHERE user_id = ? AND source_conversation_id = ? ORDER BY created_at DESC')
      .all(userId, req.params.id)
      .map((i: any) => ({ ...i, tags: safeJsonParse(i.tags_json, []) }));

    res.json({ conversation: conv, messages, savedItems });
  });

  router.patch('/my-space/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const conv = db
      .prepare('SELECT * FROM private_conversations WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as any;
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const { title, is_pinned, is_archived, provider, model, course_id } = req.body || {};
    db.prepare(
      `UPDATE private_conversations
       SET title = ?, is_pinned = ?, is_archived = ?, provider = ?, model = ?, course_id = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : conv.title,
      typeof is_pinned === 'boolean' ? (is_pinned ? 1 : 0) : conv.is_pinned,
      typeof is_archived === 'boolean' ? (is_archived ? 1 : 0) : conv.is_archived,
      provider || conv.provider,
      model || conv.model,
      course_id !== undefined ? course_id : conv.course_id,
      new Date().toISOString(),
      req.params.id,
      userId
    );
    const updated = db.prepare('SELECT * FROM private_conversations WHERE id = ?').get(req.params.id);
    res.json({ conversation: updated });
  });

  router.delete('/my-space/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = db
      .prepare('DELETE FROM private_conversations WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Streaming AI chat in My Space (SSE)
  router.post('/my-space/conversations/:id/stream', requireAuth, async (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const convId = String(req.params.id);
    const conv = db
      .prepare('SELECT * FROM private_conversations WHERE id = ? AND user_id = ?')
      .get(convId, userId) as any;

    if (!conv) {
      res.status(404).json({ error: 'Private conversation not found.' });
      return;
    }

    const { content, provider, model, regenerate } = req.body || {};
    const activeProvider = String(provider || conv.provider || 'builtin_gemini');
    const activeModel = String(model || conv.model || 'gemini-4-hydrogen');
    const now = new Date().toISOString();

    let userMsgId = '';
    if (regenerate) {
      // Remove last assistant turn if regenerating
      const lastMsg = db
        .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(convId) as any;
      if (lastMsg && lastMsg.role === 'assistant') {
        db.prepare('DELETE FROM chat_messages WHERE id = ?').run(lastMsg.id);
      }
    } else {
      const cleanContent = String(content || '').trim();
      if (!cleanContent) {
        res.status(400).json({ error: 'Message content cannot be empty.' });
        return;
      }

      const mod = checkContentSafety(cleanContent);
      if (mod.blocked) {
        logAudit(userId, 'moderation.block', 'private_conversation', convId, { reason: mod.reason });
        res.status(400).json({ error: `Safety moderation notice: ${mod.reason}` });
        return;
      }

      userMsgId = generateId('msg');
      db.prepare(
        `INSERT INTO chat_messages (id, conversation_id, role, content, provider, model, is_flagged, flag_reason, created_at)
         VALUES (?, ?, 'user', ?, ?, ?, ?, ?, ?)`
      ).run(userMsgId, convId, cleanContent, activeProvider, activeModel, mod.flagged ? 1 : 0, mod.reason || null, now);

      // Auto-title conversation on first turn
      const msgCount = (
        db.prepare('SELECT COUNT(*) as c FROM chat_messages WHERE conversation_id = ?').get(convId) as { c: number }
      ).c;
      const newTitle =
        msgCount <= 1 && conv.title === 'New research exploration'
          ? cleanContent.slice(0, 58) + (cleanContent.length > 58 ? '…' : '')
          : conv.title;

      db.prepare(
        'UPDATE private_conversations SET title = ?, provider = ?, model = ?, updated_at = ? WHERE id = ?'
      ).run(newTitle, activeProvider, activeModel, now, convId);
    }

    // Build history
    const historyRows = db
      .prepare('SELECT role, content FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC')
      .all(convId) as Array<{ role: 'user' | 'assistant'; content: string }>;

    // Course learning goal context if linked
    let courseContext = '';
    if (conv.course_id) {
      const course = db.prepare('SELECT title, description FROM courses WHERE id = ?').get(conv.course_id) as any;
      const goals = db
        .prepare('SELECT title FROM learning_goals WHERE course_id = ?')
        .all(conv.course_id) as { title: string }[];
      if (course) {
        courseContext = `\nCourse Context: ${course.title} — ${course.description}\nLearning Goals: ${goals
          .map((g) => g.title)
          .join('; ')}`;
      }
    }

    const systemInstruction = `You are Saathi, a thoughtful university research companion helping a student explore ideas privately before sharing selected takeaways with classmates.
Be clear, structured, intellectually stimulating, and concise. Use Markdown headings and bullets when helpful. Help the student refine research questions, surface theoretical frameworks, and suggest ways to discuss their ideas with peers—without writing entire essays for them.${courseContext}`;

    // Stream SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const { fullText, provider: usedProvider, model: usedModel } = await streamAiCompletion({
        userId,
        provider: activeProvider,
        model: activeModel,
        systemInstruction,
        history: historyRows,
        onChunk: (chunk) => sendEvent('delta', { text: chunk }),
      });

      const assistantId = generateId('msg');
      const doneAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO chat_messages (id, conversation_id, role, content, provider, model, is_flagged, created_at)
         VALUES (?, ?, 'assistant', ?, ?, ?, 0, ?)`
      ).run(assistantId, convId, fullText, usedProvider, usedModel, doneAt);

      db.prepare('UPDATE private_conversations SET updated_at = ? WHERE id = ?').run(doneAt, convId);

      sendEvent('done', {
        userMessageId: userMsgId,
        assistantMessage: {
          id: assistantId,
          conversation_id: convId,
          role: 'assistant',
          content: fullText,
          provider: usedProvider,
          model: usedModel,
          created_at: doneAt,
        },
      });
      res.end();
    } catch (err: any) {
      sendEvent('error', { message: err?.message || 'AI request failed.' });
      res.end();
    }
  });

  // =========================================================================
  // MY BOX — PERSONAL RESEARCH LIBRARY (Stage 3)
  // =========================================================================

  router.get('/my-box', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const items = db
      .prepare('SELECT * FROM my_box_items WHERE user_id = ? ORDER BY is_favourite DESC, updated_at DESC')
      .all(userId)
      .map((item: any) => ({ ...item, tags: safeJsonParse(item.tags_json, []), is_favourite: Boolean(item.is_favourite) }));
    res.json({ items });
  });

  router.post('/my-box', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { type, title, content, courseId, sourceConversationId, tags, url, isFavourite } = req.body || {};
    const validTypes = new Set(['prompt', 'response', 'note', 'context', 'question', 'resource', 'reference']);
    const itemType = validTypes.has(type) ? type : 'note';
    const cleanTitle = String(title || '').trim().slice(0, 140);
    const cleanContent = String(content || '').trim();
    if (!cleanTitle || !cleanContent) {
      res.status(400).json({ error: 'Title and content are required.' });
      return;
    }

    const id = generateId('boxitem');
    const now = new Date().toISOString();
    const normTags = normalizeTags(Array.isArray(tags) ? tags.map(String) : []);

    db.prepare(
      `INSERT INTO my_box_items
       (id, user_id, course_id, type, title, content, source_conversation_id, tags_json, url, is_favourite, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      courseId || null,
      itemType,
      cleanTitle,
      cleanContent,
      sourceConversationId || null,
      JSON.stringify(normTags),
      url ? String(url).trim() : '',
      isFavourite ? 1 : 0,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM my_box_items WHERE id = ?').get(id) as any;
    res.status(201).json({
      item: { ...created, tags: normTags, is_favourite: Boolean(created.is_favourite) },
    });
  });

  router.patch('/my-box/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const existing = db.prepare('SELECT * FROM my_box_items WHERE id = ? AND user_id = ?').get(req.params.id, userId) as any;
    if (!existing) {
      res.status(404).json({ error: 'My Box item not found.' });
      return;
    }

    const { type, title, content, tags, url, is_favourite } = req.body || {};
    const normTags = Array.isArray(tags) ? normalizeTags(tags.map(String)) : safeJsonParse(existing.tags_json, []);
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE my_box_items
       SET type = ?, title = ?, content = ?, tags_json = ?, url = ?, is_favourite = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      type || existing.type,
      typeof title === 'string' && title.trim() ? title.trim().slice(0, 140) : existing.title,
      typeof content === 'string' && content.trim() ? content.trim() : existing.content,
      JSON.stringify(normTags),
      typeof url === 'string' ? url.trim() : existing.url,
      typeof is_favourite === 'boolean' ? (is_favourite ? 1 : 0) : existing.is_favourite,
      now,
      req.params.id,
      userId
    );

    const updated = db.prepare('SELECT * FROM my_box_items WHERE id = ?').get(req.params.id) as any;
    res.json({ item: { ...updated, tags: normTags, is_favourite: Boolean(updated.is_favourite) } });
  });

  router.delete('/my-box/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = db.prepare('DELETE FROM my_box_items WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'My Box item not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // CLASS CANVAS, POSTS, TAGS & MATCHING (Stages 4 & 5)
  // =========================================================================

  router.post('/courses/:courseId/join', requireAuth, (req: AuthedRequest, res) => {
    const courseId = String(req.params.courseId);
    const course = db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    db.prepare('INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)').run(
      courseId,
      req.user!.id,
      req.user!.role,
      new Date().toISOString()
    );
    res.json({ ok: true });
  });

  router.get('/courses/:courseId', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const courseId = String(req.params.courseId);
    const membership = isCourseMember(courseId, userId);
    if (!membership) {
      res.status(403).json({ error: 'You are not enrolled in this course.' });
      return;
    }

    const course = db
      .prepare(
        `SELECT c.*, u.display_name as facilitator_name, u.student_id as facilitator_student_id, u.bio as facilitator_bio
         FROM courses c LEFT JOIN users u ON u.id = c.facilitator_id WHERE c.id = ?`
      )
      .get(courseId);

    const members = db
      .prepare(
        `SELECT u.id, u.student_id, u.display_name, u.avatar_color, u.bio, cm.role, cm.joined_at,
         (SELECT GROUP_CONCAT(badge_type) FROM badges b WHERE b.user_id = u.id AND b.course_id = cm.course_id) as badges_csv
         FROM course_memberships cm
         JOIN users u ON u.id = cm.user_id
         WHERE cm.course_id = ?
         ORDER BY cm.role DESC, u.display_name ASC`
      )
      .all(courseId)
      .map((m: any) => ({
        ...m,
        badges: m.badges_csv ? String(m.badges_csv).split(',') : [],
      }));

    const learningGoals = db
      .prepare('SELECT * FROM learning_goals WHERE course_id = ? ORDER BY created_at ASC')
      .all(courseId);

    const announcements = db
      .prepare(
        `SELECT a.*, u.display_name as author_name
         FROM course_announcements a JOIN users u ON u.id = a.author_id
         WHERE a.course_id = ? ORDER BY a.created_at DESC`
      )
      .all(courseId);

    const posts = db
      .prepare(
        `SELECT p.*, u.display_name as author_name, u.student_id as author_student_id, u.avatar_color as author_avatar_color,
                lg.title as learning_goal_title,
                (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = p.id AND cm.is_hidden = 0) as comment_count,
                (SELECT 1 FROM post_helpful_votes hv WHERE hv.post_id = p.id AND hv.user_id = ?) as user_marked_helpful
         FROM course_posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN learning_goals lg ON lg.id = p.learning_goal_id
         WHERE p.course_id = ?
           AND p.is_hidden = 0
           AND (p.visibility = 'course' OR p.author_id = ?)
         ORDER BY p.created_at DESC`
      )
      .all(userId, courseId, userId)
      .map((p: any) => ({
        ...p,
        tags: (db.prepare('SELECT tag FROM post_tags WHERE post_id = ?').all(p.id) as any[]).map((t) => t.tag),
        resources: safeJsonParse(p.resources_json, []),
        user_marked_helpful: Boolean(p.user_marked_helpful),
      }));

    const popularTags = db
      .prepare(
        `SELECT pt.tag, COUNT(*) as count
         FROM post_tags pt
         JOIN course_posts cp ON cp.id = pt.post_id
         WHERE pt.course_id = ? AND cp.visibility = 'course' AND cp.is_hidden = 0
         GROUP BY pt.tag
         ORDER BY count DESC, pt.tag ASC`
      )
      .all(courseId);

    const suggestions = db
      .prepare(
        `SELECT ms.*, u.display_name as matched_user_name, u.student_id as matched_student_id,
                u.avatar_color as matched_avatar_color, p.title as matched_post_title, c.title as course_title
         FROM matching_suggestions ms
         JOIN users u ON u.id = ms.matched_user_id
         JOIN course_posts p ON p.id = ms.matched_post_id
         JOIN courses c ON c.id = ms.course_id
         WHERE ms.user_id = ? AND ms.course_id = ? AND ms.status IN ('pending', 'viewed')
         ORDER BY ms.created_at DESC`
      )
      .all(userId, courseId)
      .map((s: any) => ({ ...s, shared_tags: safeJsonParse(s.shared_tags_json, []) }));

    res.json({
      course,
      membershipRole: membership.role,
      members,
      learningGoals,
      announcements,
      posts,
      popularTags,
      suggestions,
    });
  });

  router.post('/courses/:courseId/suggest-tags', requireAuth, async (req: AuthedRequest, res) => {
    const courseId = String(req.params.courseId);
    if (!isCourseMember(courseId, req.user!.id)) {
      res.status(403).json({ error: 'Not enrolled in this course.' });
      return;
    }
    const { title, content } = req.body || {};
    const existing = (
      db.prepare('SELECT DISTINCT tag FROM post_tags WHERE course_id = ? LIMIT 30').all(courseId) as { tag: string }[]
    ).map((r) => r.tag);

    try {
      const suggested = await suggestTagsWithAi(String(title || ''), String(content || ''), existing);
      res.json({ tags: normalizeTags(suggested) });
    } catch {
      res.json({ tags: existing.slice(0, 3) });
    }
  });

  router.post('/courses/:courseId/posts', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const courseId = String(req.params.courseId);
    if (!isCourseMember(courseId, userId)) {
      res.status(403).json({ error: 'Not enrolled in this course.' });
      return;
    }

    const {
      title,
      researchQuestion,
      clusterId,
      content,
      postType,
      excerptPrompt,
      excerptResponse,
      tags,
      learningGoalId,
      resources,
      visibility,
    } = req.body || {};

    const cleanTitle = String(title || '').trim().slice(0, 160);
    const cleanQuestion = String(researchQuestion || '').trim().slice(0, 260);
    const cleanContent = String(content || '').trim();
    if (!cleanTitle || !cleanContent) {
      res.status(400).json({ error: 'Title and explanation are required.' });
      return;
    }

    const mod = checkContentSafety(`${cleanTitle}\n${cleanContent}`);
    if (mod.blocked) {
      res.status(400).json({ error: `Safety moderation notice: ${mod.reason}` });
      return;
    }

    const id = generateId('post');
    const now = new Date().toISOString();
    const vis = visibility === 'draft' ? 'draft' : 'course';
    const normTags = normalizeTags(Array.isArray(tags) ? tags.map(String) : []);
    const cleanResources = Array.isArray(resources)
      ? resources
          .filter((r: any) => r && r.title && r.url)
          .map((r: any) => ({ title: String(r.title).trim().slice(0, 140), url: String(r.url).trim() }))
      : [];

    // Resolve cluster: explicit or fallback to first cluster in course
    let resolvedClusterId: string | null = clusterId ? String(clusterId) : null;
    if (!resolvedClusterId) {
      const firstCl = db
        .prepare('SELECT id FROM research_clusters WHERE course_id = ? ORDER BY order_index ASC LIMIT 1')
        .get(courseId) as { id: string } | undefined;
      resolvedClusterId = firstCl?.id || null;
    }

    db.prepare(
      `INSERT INTO course_posts
       (id, course_id, author_id, post_type, title, research_question, content, excerpt_prompt, excerpt_response, learning_goal_id, cluster_id, resources_json, visibility, helpful_count, is_hidden, is_sample, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`
    ).run(
      id,
      courseId,
      userId,
      postType || 'idea',
      cleanTitle,
      cleanQuestion,
      cleanContent,
      String(excerptPrompt || '').trim(),
      String(excerptResponse || '').trim(),
      learningGoalId || null,
      resolvedClusterId,
      JSON.stringify(cleanResources),
      vis,
      now,
      now
    );

    const insertTag = db.prepare('INSERT INTO post_tags (id, course_id, post_id, tag) VALUES (?, ?, ?, ?)');
    for (const tag of normTags) {
      insertTag.run(generateId('pt'), courseId, id, tag);
    }

    let suggestions: any[] = [];
    let awardedBadges: any[] = [];

    if (vis === 'course') {
      suggestions = runMatchingForPost(id);
      for (const s of suggestions) {
        broadcastToUser(userId, 'suggestion:new', s);
      }

      awardedBadges = evaluateBadgesForUser(userId, courseId);
      for (const b of awardedBadges) {
        broadcastToUser(userId, 'badge:awarded', b);
      }

      broadcastToRoom(`course:${courseId}`, 'post:created', { courseId, postId: id });
    }

    logAudit(userId, 'post.create', 'course_post', id, { courseId, visibility: vis, tagCount: normTags.length });
    res.status(201).json({ id, suggestions, awardedBadges });
  });

  router.post('/courses/:courseId/posts/:postId/helpful', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const courseId = String(req.params.courseId);
    const postId = String(req.params.postId);
    if (!isCourseMember(courseId, userId)) {
      res.status(403).json({ error: 'Not enrolled in this course.' });
      return;
    }

    const post = db.prepare('SELECT * FROM course_posts WHERE id = ? AND course_id = ?').get(postId, courseId) as any;
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const exists = db.prepare('SELECT 1 FROM post_helpful_votes WHERE post_id = ? AND user_id = ?').get(postId, userId);
    if (exists) {
      db.prepare('DELETE FROM post_helpful_votes WHERE post_id = ? AND user_id = ?').run(postId, userId);
      db.prepare('UPDATE course_posts SET helpful_count = MAX(0, helpful_count - 1) WHERE id = ?').run(postId);
    } else {
      db.prepare('INSERT INTO post_helpful_votes (post_id, user_id, created_at) VALUES (?, ?, ?)').run(
        postId,
        userId,
        new Date().toISOString()
      );
      db.prepare('UPDATE course_posts SET helpful_count = helpful_count + 1 WHERE id = ?').run(postId);

      // Evaluate Helpful badge for the post author
      const badges = evaluateBadgesForUser(post.author_id, courseId);
      for (const b of badges) {
        broadcastToUser(post.author_id, 'badge:awarded', b);
      }
    }

    const updated = db.prepare('SELECT helpful_count FROM course_posts WHERE id = ?').get(postId) as { helpful_count: number };
    res.json({ helpful_count: updated.helpful_count, user_marked_helpful: !exists });
  });

  // =========================================================================
  // DISCUSSION THREADS, NESTED REPLIES & @MENTIONS (Stages 6 & 7)
  // =========================================================================

  router.get('/courses/:courseId/posts/:postId', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const courseId = String(req.params.courseId);
    const postId = String(req.params.postId);
    if (!isCourseMember(courseId, userId)) {
      res.status(403).json({ error: 'Not enrolled in this course.' });
      return;
    }

    const post = db
      .prepare(
        `SELECT p.*, u.display_name as author_name, u.student_id as author_student_id, u.avatar_color as author_avatar_color,
                c.title as course_title, lg.title as learning_goal_title,
                (SELECT 1 FROM post_helpful_votes hv WHERE hv.post_id = p.id AND hv.user_id = ?) as user_marked_helpful
         FROM course_posts p
         JOIN users u ON u.id = p.author_id
         JOIN courses c ON c.id = p.course_id
         LEFT JOIN learning_goals lg ON lg.id = p.learning_goal_id
         WHERE p.id = ? AND p.course_id = ?`
      )
      .get(userId, postId, courseId) as any;

    if (!post || (post.visibility === 'draft' && post.author_id !== userId)) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const tags = (db.prepare('SELECT tag FROM post_tags WHERE post_id = ?').all(postId) as any[]).map((t) => t.tag);

    const comments = db
      .prepare(
        `SELECT cm.*, u.display_name as author_name, u.student_id as author_student_id, u.avatar_color as author_avatar_color,
                (SELECT 1 FROM comment_helpful_votes chv WHERE chv.comment_id = cm.id AND chv.user_id = ?) as user_marked_helpful
         FROM comments cm
         JOIN users u ON u.id = cm.author_id
         WHERE cm.post_id = ? AND cm.is_hidden = 0
         ORDER BY cm.created_at ASC`
      )
      .all(userId, postId)
      .map((c: any) => ({
        ...c,
        mentions: safeJsonParse(c.mentions_json, []),
        resources: safeJsonParse(c.resources_json, []),
        user_marked_helpful: Boolean(c.user_marked_helpful),
      }));

    const members = db
      .prepare(
        `SELECT u.id, u.student_id, u.display_name, u.avatar_color
         FROM course_memberships cm JOIN users u ON u.id = cm.user_id
         WHERE cm.course_id = ?`
      )
      .all(courseId);

    const linkedSharedBoxes = db
      .prepare(
        `SELECT sb.* FROM shared_boxes sb
         JOIN shared_box_members sbm ON sbm.box_id = sb.id
         WHERE sb.source_post_id = ? AND sbm.user_id = ?`
      )
      .all(postId, userId);

    res.json({
      post: {
        ...post,
        tags,
        resources: safeJsonParse(post.resources_json, []),
        user_marked_helpful: Boolean(post.user_marked_helpful),
      },
      comments,
      members,
      linkedSharedBoxes,
    });
  });

  router.post('/courses/:courseId/posts/:postId/comments', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const courseId = String(req.params.courseId);
    const postId = String(req.params.postId);
    if (!isCourseMember(courseId, userId)) {
      res.status(403).json({ error: 'Not enrolled in this course.' });
      return;
    }

    const post = db.prepare('SELECT * FROM course_posts WHERE id = ? AND course_id = ?').get(postId, courseId) as any;
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const { content, parentId, resources } = req.body || {};
    const cleanContent = String(content || '').trim();
    if (!cleanContent) {
      res.status(400).json({ error: 'Reply content is required.' });
      return;
    }

    const mentions = extractMentions(courseId, cleanContent);
    const cleanResources = Array.isArray(resources)
      ? resources
          .filter((r: any) => r && r.title && r.url)
          .map((r: any) => ({ title: String(r.title).trim().slice(0, 160), url: String(r.url).trim() }))
      : [];

    const id = generateId('cmt');
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO comments (id, post_id, parent_id, author_id, content, mentions_json, resources_json, helpful_count, is_hidden, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      id,
      postId,
      parentId || null,
      userId,
      cleanContent,
      JSON.stringify(mentions.map((m) => m.id)),
      JSON.stringify(cleanResources),
      now,
      now
    );

    const notifiedUsers = new Set<string>([userId]);

    // Notify @mentioned classmates
    for (const m of mentions) {
      if (notifiedUsers.has(m.id)) continue;
      notifiedUsers.add(m.id);
      const nid = generateId('notif');
      const title = `${req.user!.display_name} mentioned you in "${post.title}"`;
      const body = cleanContent.slice(0, 140);
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
         VALUES (?, ?, 'mention', ?, ?, ?, ?, ?, 0, ?)`
      ).run(nid, m.id, title, body, `/app/courses/${courseId}/posts/${postId}`, userId, id, now);
      broadcastToUser(m.id, 'notification:new', {
        id: nid,
        type: 'mention',
        title,
        body,
        link_url: `/app/courses/${courseId}/posts/${postId}`,
        created_at: now,
      });
    }

    // Notify post author
    if (!notifiedUsers.has(post.author_id)) {
      const nid = generateId('notif');
      const title = `${req.user!.display_name} replied to "${post.title}"`;
      const body =
        cleanResources.length > 0
          ? `Shared ${cleanResources.length} research resource(s): ${cleanContent.slice(0, 110)}`
          : cleanContent.slice(0, 140);
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
         VALUES (?, ?, 'reply', ?, ?, ?, ?, ?, 0, ?)`
      ).run(nid, post.author_id, title, body, `/app/courses/${courseId}/posts/${postId}`, userId, id, now);
      broadcastToUser(post.author_id, 'notification:new', {
        id: nid,
        type: 'reply',
        title,
        body,
        link_url: `/app/courses/${courseId}/posts/${postId}`,
        created_at: now,
      });
    }

    // Evaluate badges for commenter (Helpful if shared resources, Curious if exploring)
    const awardedBadges = evaluateBadgesForUser(userId, courseId);
    for (const b of awardedBadges) {
      broadcastToUser(userId, 'badge:awarded', b);
    }

    const createdComment = {
      id,
      post_id: postId,
      parent_id: parentId || null,
      author_id: userId,
      author_name: req.user!.display_name,
      author_student_id: req.user!.student_id,
      author_avatar_color: req.user!.avatar_color,
      content: cleanContent,
      mentions: mentions.map((m) => m.id),
      resources: cleanResources,
      helpful_count: 0,
      user_marked_helpful: false,
      created_at: now,
      updated_at: now,
    };

    broadcastToRoom(`course:${courseId}`, 'comment:created', { postId, comment: createdComment });
    res.status(201).json({ comment: createdComment, awardedBadges });
  });

  router.patch('/comments/:commentId', requireAuth, (req: AuthedRequest, res) => {
    const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(req.params.commentId) as any;
    if (!comment || comment.author_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only edit your own comments.' });
      return;
    }
    const clean = String(req.body?.content || '').trim();
    if (!clean) {
      res.status(400).json({ error: 'Content cannot be empty.' });
      return;
    }
    db.prepare('UPDATE comments SET content = ?, updated_at = ? WHERE id = ?').run(
      clean,
      new Date().toISOString(),
      req.params.commentId
    );
    res.json({ ok: true, content: clean });
  });

  router.delete('/comments/:commentId', requireAuth, (req: AuthedRequest, res) => {
    const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(req.params.commentId) as any;
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    if (comment.author_id !== req.user!.id && req.user!.role !== 'staff') {
      res.status(403).json({ error: 'Not authorized to delete this comment.' });
      return;
    }
    db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.commentId);
    res.json({ ok: true });
  });

  router.post('/comments/:commentId/helpful', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const commentId = String(req.params.commentId);
    const comment = db
      .prepare(
        `SELECT cm.*, cp.course_id FROM comments cm JOIN course_posts cp ON cp.id = cm.post_id WHERE cm.id = ?`
      )
      .get(commentId) as any;
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }

    const exists = db.prepare('SELECT 1 FROM comment_helpful_votes WHERE comment_id = ? AND user_id = ?').get(commentId, userId);
    if (exists) {
      db.prepare('DELETE FROM comment_helpful_votes WHERE comment_id = ? AND user_id = ?').run(commentId, userId);
      db.prepare('UPDATE comments SET helpful_count = MAX(0, helpful_count - 1) WHERE id = ?').run(commentId);
    } else {
      db.prepare('INSERT INTO comment_helpful_votes (comment_id, user_id, created_at) VALUES (?, ?, ?)').run(
        commentId,
        userId,
        new Date().toISOString()
      );
      db.prepare('UPDATE comments SET helpful_count = helpful_count + 1 WHERE id = ?').run(commentId);
      const badges = evaluateBadgesForUser(comment.author_id, comment.course_id);
      for (const b of badges) broadcastToUser(comment.author_id, 'badge:awarded', b);
    }
    const updated = db.prepare('SELECT helpful_count FROM comments WHERE id = ?').get(commentId) as { helpful_count: number };
    res.json({ helpful_count: updated.helpful_count, user_marked_helpful: !exists });
  });

  // =========================================================================
  // SMART SUGGESTIONS (Stage 5)
  // =========================================================================

  router.patch('/suggestions/:id', requireAuth, (req: AuthedRequest, res) => {
    const status = req.body?.status;
    if (!['viewed', 'dismissed', 'acted'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    db.prepare('UPDATE matching_suggestions SET status = ? WHERE id = ? AND user_id = ?').run(
      status,
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  });

  // =========================================================================
  // SHARED BOX — REAL-TIME COLLABORATIVE AI & WHITEBOARD (Stage 8)
  // =========================================================================

  router.get('/shared-boxes', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const boxes = db
      .prepare(
        `SELECT sb.*, sbm.role as member_role, sbm.status as member_status, c.title as course_title,
         (SELECT COUNT(*) FROM shared_box_members m2 WHERE m2.box_id = sb.id) as participant_count,
         (SELECT COUNT(*) FROM whiteboard_elements wb WHERE wb.box_id = sb.id) as board_item_count
         FROM shared_box_members sbm
         JOIN shared_boxes sb ON sb.id = sbm.box_id
         JOIN courses c ON c.id = sb.course_id
         WHERE sbm.user_id = ?
         ORDER BY sb.updated_at DESC`
      )
      .all(userId);
    res.json({ boxes });
  });

  router.post('/shared-boxes', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { courseId, sourcePostId, name, purpose, inviteUserIds } = req.body || {};
    const targetCourse = courseId || 'course_narrative';
    if (!isCourseMember(targetCourse, userId)) {
      res.status(403).json({ error: 'You must be enrolled in the course to create a Shared Box.' });
      return;
    }

    const cleanName = String(name || '').trim().slice(0, 120);
    if (!cleanName) {
      res.status(400).json({ error: 'Shared Box name is required.' });
      return;
    }

    const boxId = generateId('sbox');
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO shared_boxes (id, course_id, source_post_id, name, purpose, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(boxId, targetCourse, sourcePostId || null, cleanName, String(purpose || '').trim().slice(0, 400), userId, now, now);

    db.prepare('INSERT INTO shared_box_members (box_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)').run(
      boxId,
      userId,
      'owner',
      'active',
      now
    );

    // Seed an initial whiteboard anchor card representing the Shared Box purpose
    db.prepare(
      `INSERT INTO whiteboard_elements
       (id, box_id, kind, x, y, width, height, title, text, color, meta_json, points_json, author_id, updated_by, updated_at)
       VALUES (?, ?, 'card', 100, 90, 270, 145, ?, ?, '#F1EEFF', ?, '[]', ?, ?, ?)`
    ).run(
      generateId('wb'),
      boxId,
      cleanName,
      String(purpose || 'Shared research focus — drag cards, add sticky notes, or pin AI insights here together.'),
      JSON.stringify({ authorName: req.user!.display_name, tag: 'Focus' }),
      userId,
      userId,
      now
    );

    // Invite classmates
    const invitees = Array.isArray(inviteUserIds) ? inviteUserIds.map(String) : [];
    for (const uid of invitees) {
      if (uid === userId) continue;
      if (!isCourseMember(targetCourse, uid)) continue;
      db.prepare('INSERT OR IGNORE INTO shared_box_members (box_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)').run(
        boxId,
        uid,
        'member',
        'invited',
        now
      );

      const nid = generateId('notif');
      const title = `${req.user!.display_name} invited you to Shared Box "${cleanName}"`;
      const body = String(purpose || 'Collaborate live with shared AI prompts and an interactive whiteboard.');
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
         VALUES (?, ?, 'shared_box_invite', ?, ?, ?, ?, ?, 0, ?)`
      ).run(nid, uid, title, body, `/app/shared-boxes/${boxId}`, userId, boxId, now);

      broadcastToUser(uid, 'notification:new', {
        id: nid,
        type: 'shared_box_invite',
        title,
        body,
        link_url: `/app/shared-boxes/${boxId}`,
        created_at: now,
      });
    }

    // System welcome turn
    db.prepare(
      `INSERT INTO shared_messages (id, box_id, sender_id, kind, content, created_at)
       VALUES (?, ?, ?, 'system', ?, ?)`
    ).run(
      generateId('smsg'),
      boxId,
      userId,
      `${req.user!.display_name} started this Shared Box. Personal AI chats stay private — only messages, prompts, resources, and board cards added here are shared with participants.`,
      now
    );

    logAudit(userId, 'shared_box.create', 'shared_box', boxId, { inviteCount: invitees.length });
    res.status(201).json({ id: boxId });
  });

  router.get('/shared-boxes/:boxId', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const boxId = String(req.params.boxId);
    const membership = isSharedBoxMember(boxId, userId);
    if (!membership) {
      res.status(403).json({ error: 'Only invited participants can access this Shared Box.' });
      return;
    }

    // Auto-accept invite when participant opens the Shared Box
    if (membership.status === 'invited') {
      db.prepare("UPDATE shared_box_members SET status = 'active' WHERE box_id = ? AND user_id = ?").run(boxId, userId);
    }

    const box = db
      .prepare(
        `SELECT sb.*, c.title as course_title, c.code as course_code
         FROM shared_boxes sb JOIN courses c ON c.id = sb.course_id
         WHERE sb.id = ?`
      )
      .get(boxId) as any;

    const participants = db
      .prepare(
        `SELECT u.id, u.student_id, u.display_name, u.avatar_color, sbm.role, sbm.status, sbm.joined_at
         FROM shared_box_members sbm JOIN users u ON u.id = sbm.user_id
         WHERE sbm.box_id = ? ORDER BY sbm.role DESC, u.display_name ASC`
      )
      .all(boxId);

    const courseClassmates = db
      .prepare(
        `SELECT u.id, u.student_id, u.display_name, u.avatar_color
         FROM course_memberships cm JOIN users u ON u.id = cm.user_id
         WHERE cm.course_id = ? AND u.id NOT IN (SELECT user_id FROM shared_box_members WHERE box_id = ?)`
      )
      .all(box.course_id, boxId);

    const messages = db
      .prepare(
        `SELECT sm.*, u.display_name as sender_name, u.student_id as sender_student_id, u.avatar_color as sender_color,
                tu.display_name as triggered_by_name
         FROM shared_messages sm
         LEFT JOIN users u ON u.id = sm.sender_id
         LEFT JOIN users tu ON tu.id = sm.triggered_by_user_id
         WHERE sm.box_id = ?
         ORDER BY sm.created_at ASC`
      )
      .all(boxId);

    const resources = db
      .prepare(
        `SELECT sr.*, u.display_name as added_by_name, u.student_id as added_by_student_id
         FROM shared_resources sr JOIN users u ON u.id = sr.added_by
         WHERE sr.box_id = ? ORDER BY sr.created_at DESC`
      )
      .all(boxId);

    const pinnedNotes = db
      .prepare(
        `SELECT pn.*, u.display_name as author_name
         FROM shared_pinned_notes pn JOIN users u ON u.id = pn.author_id
         WHERE pn.box_id = ? ORDER BY pn.created_at DESC`
      )
      .all(boxId);

    const whiteboardElements = db
      .prepare('SELECT * FROM whiteboard_elements WHERE box_id = ? ORDER BY updated_at ASC')
      .all(boxId)
      .map((el: any) => ({
        ...el,
        meta: safeJsonParse(el.meta_json, {}),
        points: safeJsonParse(el.points_json, []),
      }));

    res.json({
      box,
      participants,
      courseClassmates,
      messages,
      resources,
      pinnedNotes,
      whiteboardElements,
    });
  });

  router.post('/shared-boxes/:boxId/invite', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const boxId = String(req.params.boxId);
    if (!isSharedBoxMember(boxId, userId)) {
      res.status(403).json({ error: 'Not a participant of this Shared Box.' });
      return;
    }
    const targetUserId = String(req.body?.userId || '');
    const box = db.prepare('SELECT * FROM shared_boxes WHERE id = ?').get(boxId) as any;
    if (!box || !isCourseMember(box.course_id, targetUserId)) {
      res.status(400).json({ error: 'Selected user is not in this course.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('INSERT OR IGNORE INTO shared_box_members (box_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)').run(
      boxId,
      targetUserId,
      'member',
      'invited',
      now
    );

    const nid = generateId('notif');
    const title = `${req.user!.display_name} invited you to "${box.name}"`;
    const body = box.purpose || 'Join the live Shared Box chat and collaborative whiteboard.';
    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
       VALUES (?, ?, 'shared_box_invite', ?, ?, ?, ?, ?, 0, ?)`
    ).run(nid, targetUserId, title, body, `/app/shared-boxes/${boxId}`, userId, boxId, now);

    broadcastToUser(targetUserId, 'notification:new', {
      id: nid,
      type: 'shared_box_invite',
      title,
      body,
      link_url: `/app/shared-boxes/${boxId}`,
      created_at: now,
    });

    res.json({ ok: true });
  });

  router.post('/shared-boxes/:boxId/messages', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const boxId = String(req.params.boxId);
    if (!isSharedBoxMember(boxId, userId)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const clean = String(req.body?.content || '').trim();
    if (!clean) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const id = generateId('smsg');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO shared_messages (id, box_id, sender_id, kind, content, created_at)
       VALUES (?, ?, ?, 'human', ?, ?)`
    ).run(id, boxId, userId, clean, now);
    db.prepare('UPDATE shared_boxes SET updated_at = ? WHERE id = ?').run(now, boxId);

    const msg = {
      id,
      box_id: boxId,
      sender_id: userId,
      sender_name: req.user!.display_name,
      sender_student_id: req.user!.student_id,
      sender_color: req.user!.avatar_color,
      kind: 'human',
      content: clean,
      created_at: now,
    };

    broadcastToRoom(`box:${boxId}`, 'shared:message', { boxId, message: msg });
    res.status(201).json({ message: msg });
  });

  // Collaborative AI Request inside Shared Box (strictly uses requester's own selected provider/key!)
  router.post('/shared-boxes/:boxId/ask-ai', requireAuth, async (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const boxId = String(req.params.boxId);
    if (!isSharedBoxMember(boxId, userId)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }

    const { prompt, provider, model, boardContext } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Prompt cannot be empty.' });
      return;
    }

    const mod = checkContentSafety(cleanPrompt);
    if (mod.blocked) {
      res.status(400).json({ error: `Safety moderation notice: ${mod.reason}` });
      return;
    }

    const box = db.prepare('SELECT * FROM shared_boxes WHERE id = ?').get(boxId) as any;
    const prefs = db.prepare('SELECT * FROM ai_model_preferences WHERE user_id = ?').get(userId) as any;
    const activeProvider = String(provider || prefs?.default_sharedbox_provider || 'builtin_gemini');
    const activeModel = String(model || prefs?.default_sharedbox_model || 'gemini-4-hydrogen');
    const now = new Date().toISOString();

    const promptId = generateId('smsg');
    db.prepare(
      `INSERT INTO shared_messages (id, box_id, sender_id, kind, content, provider, model, triggered_by_user_id, created_at)
       VALUES (?, ?, ?, 'ai_prompt', ?, ?, ?, ?, ?)`
    ).run(promptId, boxId, userId, cleanPrompt, activeProvider, activeModel, userId, now);

    const promptMsg = {
      id: promptId,
      box_id: boxId,
      sender_id: userId,
      sender_name: req.user!.display_name,
      sender_student_id: req.user!.student_id,
      sender_color: req.user!.avatar_color,
      kind: 'ai_prompt',
      content: cleanPrompt,
      provider: activeProvider,
      model: activeModel,
      triggered_by_user_id: userId,
      triggered_by_name: req.user!.display_name,
      created_at: now,
    };
    broadcastToRoom(`box:${boxId}`, 'shared:message', { boxId, message: promptMsg });

    // Build shared conversation context (strictly from this Shared Box, NEVER private chats)
    const recentTurns = db
      .prepare(
        `SELECT sm.kind, sm.content, u.display_name as sender_name
         FROM shared_messages sm LEFT JOIN users u ON u.id = sm.sender_id
         WHERE sm.box_id = ? AND sm.kind != 'system'
         ORDER BY sm.created_at DESC LIMIT 12`
      )
      .all(boxId)
      .reverse() as any[];

    const history = recentTurns.map((t) => ({
      role: (t.kind === 'ai_response' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: t.kind === 'ai_response' ? t.content : `${t.sender_name || 'Student'}: ${t.content}`,
    }));

    const boardSnippet = boardContext ? `\nSelected Whiteboard Context:\n${String(boardContext).slice(0, 1200)}` : '';
    const systemInstruction = `You are Saathi collaborating with university classmates inside the Shared Box "${box.name}".
Shared Purpose: ${box.purpose || 'Collaborative research exploration'}.${boardSnippet}
Synthesize multiple student perspectives, suggest concrete research angles, and keep answers concise, structured, and easy to pin onto their collaborative whiteboard.`;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const { fullText, provider: usedProvider, model: usedModel } = await streamAiCompletion({
        userId,
        provider: activeProvider,
        model: activeModel,
        systemInstruction,
        history,
        onChunk: (chunk) => sendEvent('delta', { text: chunk }),
      });

      const aiMsgId = generateId('smsg');
      const doneAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO shared_messages (id, box_id, sender_id, kind, content, provider, model, triggered_by_user_id, created_at)
         VALUES (?, ?, NULL, 'ai_response', ?, ?, ?, ?, ?)`
      ).run(aiMsgId, boxId, fullText, usedProvider, usedModel, userId, doneAt);
      db.prepare('UPDATE shared_boxes SET updated_at = ? WHERE id = ?').run(doneAt, boxId);

      const aiMsg = {
        id: aiMsgId,
        box_id: boxId,
        sender_id: null,
        kind: 'ai_response',
        content: fullText,
        provider: usedProvider,
        model: usedModel,
        triggered_by_user_id: userId,
        triggered_by_name: req.user!.display_name,
        created_at: doneAt,
      };

      broadcastToRoom(`box:${boxId}`, 'shared:message', { boxId, message: aiMsg });
      sendEvent('done', { message: aiMsg });
      res.end();
    } catch (err: any) {
      sendEvent('error', { message: err?.message || 'Collaborative AI request failed.' });
      res.end();
    }
  });

  router.post('/shared-boxes/:boxId/resources', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const boxId = String(req.params.boxId);
    if (!isSharedBoxMember(boxId, userId)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const { title, url, summary, resourceType } = req.body || {};
    if (!String(title || '').trim() || !String(url || '').trim()) {
      res.status(400).json({ error: 'Resource title and URL are required.' });
      return;
    }
    const id = generateId('sres');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO shared_resources (id, box_id, added_by, title, url, summary, resource_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, boxId, userId, String(title).trim().slice(0, 160), String(url).trim(), String(summary || '').trim(), resourceType || 'article', now);

    const box = db.prepare('SELECT course_id FROM shared_boxes WHERE id = ?').get(boxId) as any;
    const badges = box ? evaluateBadgesForUser(userId, box.course_id) : [];
    for (const b of badges) broadcastToUser(userId, 'badge:awarded', b);

    const created = {
      id,
      box_id: boxId,
      added_by: userId,
      added_by_name: req.user!.display_name,
      added_by_student_id: req.user!.student_id,
      title: String(title).trim().slice(0, 160),
      url: String(url).trim(),
      summary: String(summary || '').trim(),
      resource_type: resourceType || 'article',
      created_at: now,
    };
    broadcastToRoom(`box:${boxId}`, 'shared:resource', { boxId, resource: created });
    res.status(201).json({ resource: created, awardedBadges: badges });
  });

  router.post('/shared-boxes/:boxId/pins', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const boxId = String(req.params.boxId);
    if (!isSharedBoxMember(boxId, userId)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const { title, content, sourceMessageId } = req.body || {};
    if (!String(content || '').trim()) {
      res.status(400).json({ error: 'Pinned note content is required.' });
      return;
    }
    const id = generateId('spn');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO shared_pinned_notes (id, box_id, author_id, title, content, source_message_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, boxId, userId, String(title || 'Pinned Insight').trim().slice(0, 120), String(content).trim(), sourceMessageId || null, now);

    const pin = {
      id,
      box_id: boxId,
      author_id: userId,
      author_name: req.user!.display_name,
      title: String(title || 'Pinned Insight').trim().slice(0, 120),
      content: String(content).trim(),
      source_message_id: sourceMessageId || null,
      created_at: now,
    };
    broadcastToRoom(`box:${boxId}`, 'shared:pin', { boxId, pin });
    res.status(201).json({ pin });
  });

  // =========================================================================
  // NOTIFICATIONS, FEEDBACK & REPORTS (Stage 9 & Support Processes)
  // =========================================================================

  router.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const items = db
      .prepare(
        `SELECT n.*, u.display_name as actor_name, u.avatar_color as actor_color
         FROM notifications n
         LEFT JOIN users u ON u.id = n.actor_id
         WHERE n.user_id = ?
         ORDER BY n.created_at DESC
         LIMIT 50`
      )
      .all(userId)
      .map((n: any) => ({ ...n, is_read: Boolean(n.is_read) }));

    const badges = db
      .prepare(
        `SELECT b.*, c.title as course_title FROM badges b JOIN courses c ON c.id = b.course_id WHERE b.user_id = ? ORDER BY b.awarded_at DESC`
      )
      .all(userId);

    res.json({ notifications: items, badges });
  });

  router.patch('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ ok: true });
  });

  router.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  router.post('/ai-feedback', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { messageId, source, rating, comment, provider, model, consentForImprovement } = req.body || {};
    if (!messageId || !['up', 'down'].includes(rating)) {
      res.status(400).json({ error: 'Valid messageId and rating (up/down) required.' });
      return;
    }
    const id = generateId('fb');
    db.prepare(
      `INSERT INTO ai_feedback (id, user_id, message_id, source, rating, comment, provider, model, consent_for_improvement, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      String(messageId),
      source === 'shared_box' ? 'shared_box' : 'my_space',
      rating,
      String(comment || '').trim().slice(0, 400),
      provider || null,
      model || null,
      consentForImprovement ? 1 : 0,
      new Date().toISOString()
    );
    logAudit(userId, 'ai.feedback', 'ai_feedback', id, { rating, consent: Boolean(consentForImprovement) });
    res.status(201).json({ ok: true, id });
  });

  router.post('/reports', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { courseId, targetType, targetId, reason, details } = req.body || {};
    if (!['post', 'comment', 'ai_message'].includes(targetType) || !targetId || !reason) {
      res.status(400).json({ error: 'Target type, target ID, and reason are required.' });
      return;
    }
    const id = generateId('rep');
    db.prepare(
      `INSERT INTO reports (id, reporter_id, course_id, target_type, target_id, reason, details, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`
    ).run(
      id,
      userId,
      courseId || null,
      targetType,
      String(targetId),
      String(reason).trim().slice(0, 140),
      String(details || '').trim().slice(0, 500),
      new Date().toISOString()
    );
    logAudit(userId, 'moderation.report', targetType, String(targetId), { reason });
    res.status(201).json({ ok: true, id });
  });

  // =========================================================================
  // COURSE STAFF CONTROLS (Strict privacy: zero access to private chats/My Box)
  // =========================================================================

  function requireCourseStaff(req: AuthedRequest, res: Response, next: NextFunction): void {
    const courseId = String(req.params.courseId);
    const membership = isCourseMember(courseId, req.user!.id);
    if (!membership || (membership.role !== 'staff' && req.user!.role !== 'staff')) {
      res.status(403).json({ error: 'Authorized course staff access required.' });
      return;
    }
    next();
  }

  router.get('/courses/:courseId/staff/overview', requireAuth, requireCourseStaff, (req: AuthedRequest, res) => {
    const courseId = String(req.params.courseId);
    const reports = db
      .prepare(
        `SELECT r.*, u.display_name as reporter_name
         FROM reports r JOIN users u ON u.id = r.reporter_id
         WHERE r.course_id = ? OR r.course_id IS NULL
         ORDER BY r.created_at DESC LIMIT 30`
      )
      .all(courseId);

    // Aggregate non-private course engagement only (never private chats or My Box)
    const stats = {
      publishedPosts: (
        db.prepare(`SELECT COUNT(*) as c FROM course_posts WHERE course_id = ? AND visibility = 'course'`).get(courseId) as any
      ).c,
      totalReplies: (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM comments cm JOIN course_posts cp ON cp.id = cm.post_id WHERE cp.course_id = ?`
          )
          .get(courseId) as any
      ).c,
      activeSharedBoxes: (
        db.prepare('SELECT COUNT(*) as c FROM shared_boxes WHERE course_id = ?').get(courseId) as any
      ).c,
      badgesAwarded: (db.prepare('SELECT COUNT(*) as c FROM badges WHERE course_id = ?').get(courseId) as any).c,
    };

    const feedbackSummary = db
      .prepare(
        `SELECT rating, COUNT(*) as count FROM ai_feedback GROUP BY rating`
      )
      .all();

    res.json({ reports, stats, feedbackSummary });
  });

  router.patch('/courses/:courseId/staff/info', requireAuth, requireCourseStaff, (req: AuthedRequest, res) => {
    const courseId = String(req.params.courseId);
    const { title, description, term } = req.body || {};
    const cur = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId) as any;
    db.prepare('UPDATE courses SET title = ?, description = ?, term = ? WHERE id = ?').run(
      title ? String(title).trim().slice(0, 120) : cur.title,
      description ? String(description).trim().slice(0, 600) : cur.description,
      term ? String(term).trim().slice(0, 48) : cur.term,
      courseId
    );
    logAudit(req.user!.id, 'staff.update_course', 'course', courseId);
    res.json({ ok: true });
  });

  router.post('/courses/:courseId/staff/goals', requireAuth, requireCourseStaff, (req: AuthedRequest, res) => {
    const courseId = String(req.params.courseId);
    const { title, description, weekLabel } = req.body || {};
    if (!String(title || '').trim()) {
      res.status(400).json({ error: 'Goal title is required.' });
      return;
    }
    const id = generateId('goal');
    db.prepare(
      `INSERT INTO learning_goals (id, course_id, title, description, week_label, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      courseId,
      String(title).trim().slice(0, 140),
      String(description || '').trim().slice(0, 400),
      String(weekLabel || '').trim().slice(0, 32),
      req.user!.id,
      new Date().toISOString()
    );
    res.status(201).json({ id });
  });

  router.delete('/courses/:courseId/staff/goals/:goalId', requireAuth, requireCourseStaff, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM learning_goals WHERE id = ? AND course_id = ?').run(req.params.goalId, req.params.courseId);
    res.json({ ok: true });
  });

  router.post('/courses/:courseId/staff/announcements', requireAuth, requireCourseStaff, (req: AuthedRequest, res) => {
    const courseId = String(req.params.courseId);
    const { title, body } = req.body || {};
    if (!String(title || '').trim() || !String(body || '').trim()) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }
    const id = generateId('ann');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO course_announcements (id, course_id, author_id, title, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, courseId, req.user!.id, String(title).trim().slice(0, 140), String(body).trim().slice(0, 1000), now);

    const members = db.prepare('SELECT user_id FROM course_memberships WHERE course_id = ?').all(courseId) as { user_id: string }[];
    for (const m of members) {
      if (m.user_id === req.user!.id) continue;
      const nid = generateId('notif');
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
         VALUES (?, ?, 'announcement', ?, ?, ?, ?, ?, 0, ?)`
      ).run(nid, m.user_id, `Course Announcement: ${String(title).trim()}`, String(body).trim().slice(0, 160), `/app/courses/${courseId}`, req.user!.id, id, now);
      broadcastToUser(m.user_id, 'notification:new', {
        id: nid,
        type: 'announcement',
        title: `Course Announcement: ${String(title).trim()}`,
        body: String(body).trim().slice(0, 160),
        link_url: `/app/courses/${courseId}`,
        created_at: now,
      });
    }
    res.status(201).json({ id });
  });

  router.patch('/courses/:courseId/staff/reports/:reportId', requireAuth, requireCourseStaff, (req: AuthedRequest, res) => {
    const { status, hideContent } = req.body || {};
    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.reportId) as any;
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    db.prepare('UPDATE reports SET status = ?, reviewed_by = ? WHERE id = ?').run(
      status === 'resolved' ? 'resolved' : 'reviewed',
      req.user!.id,
      report.id
    );
    if (hideContent) {
      if (report.target_type === 'post') {
        db.prepare('UPDATE course_posts SET is_hidden = 1 WHERE id = ?').run(report.target_id);
      } else if (report.target_type === 'comment') {
        db.prepare('UPDATE comments SET is_hidden = 1 WHERE id = ?').run(report.target_id);
      }
    }
    logAudit(req.user!.id, 'staff.review_report', 'report', report.id, { status, hideContent: Boolean(hideContent) });
    res.json({ ok: true });
  });

  // =========================================================================
  // IDEA LANDSCAPE (STRICTLY PUBLISHED CLASS CANVAS CONTRIBUTIONS ONLY)
  // =========================================================================

  router.get('/landscape', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const requestedCourseId = String(req.query.courseId || '').trim();

    const courses = db
      .prepare(
        `SELECT c.id, c.code, c.title, c.term, c.description
         FROM courses c
         ORDER BY CASE c.id WHEN 'course_ai_creativity' THEN 0 WHEN 'course_narrative' THEN 1 ELSE 2 END, c.code ASC`
      )
      .all() as any[];

    const activeCourse =
      courses.find((c) => c.id === requestedCourseId) ||
      courses.find((c) => c.id === 'course_ai_creativity') ||
      courses[0];

    if (!activeCourse) {
      res.json({ course: null, courses: [], clusters: [], nodes: [], edges: [], students: [], isSampleEnvironment: true });
      return;
    }

    const clusters = db
      .prepare('SELECT * FROM research_clusters WHERE course_id = ? ORDER BY order_index ASC')
      .all(activeCourse.id) as any[];

    // Strictly published Class Canvas posts ONLY — never private chats or My Box items
    const rawPosts = db
      .prepare(
        `SELECT p.id, p.course_id, p.author_id, p.post_type, p.title, p.research_question, p.content,
                p.cluster_id, p.learning_goal_id, p.helpful_count, p.is_sample, p.created_at,
                u.display_name as author_name, u.student_id as author_student_id, u.avatar_color as author_avatar_color,
                u.bio as author_bio, u.interests_json as author_interests_json, u.is_sample as author_is_sample,
                lg.title as learning_goal_title,
                (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = p.id AND cm.is_hidden = 0) as comment_count
         FROM course_posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN learning_goals lg ON lg.id = p.learning_goal_id
         WHERE p.course_id = ? AND p.visibility = 'course' AND p.is_hidden = 0
         ORDER BY p.created_at ASC`
      )
      .all(activeCourse.id) as any[];

    const tagRows = db
      .prepare('SELECT post_id, tag FROM post_tags WHERE course_id = ?')
      .all(activeCourse.id) as Array<{ post_id: string; tag: string }>;
    const tagsByPost = new Map<string, string[]>();
    for (const row of tagRows) {
      if (!tagsByPost.has(row.post_id)) tagsByPost.set(row.post_id, []);
      tagsByPost.get(row.post_id)!.push(row.tag);
    }

    const rawEdges = db
      .prepare(
        `SELECT * FROM idea_connections
         WHERE course_id = ?
         ORDER BY strength DESC`
      )
      .all(activeCourse.id) as any[];

    const postIdSet = new Set(rawPosts.map((p) => p.id));
    const validEdges = rawEdges.filter((e) => postIdSet.has(e.source_post_id) && postIdSet.has(e.target_post_id));

    const degreeMap = new Map<string, number>();
    for (const e of validEdges) {
      degreeMap.set(e.source_post_id, (degreeMap.get(e.source_post_id) || 0) + 1);
      degreeMap.set(e.target_post_id, (degreeMap.get(e.target_post_id) || 0) + 1);
    }

    const fallbackClusterId = clusters[0]?.id || 'cl_default';
    const nodes = rawPosts.map((p) => ({
      id: p.id,
      course_id: p.course_id,
      cluster_id: p.cluster_id || fallbackClusterId,
      post_type: p.post_type,
      title: p.title,
      research_question: p.research_question || p.title,
      content: p.content,
      tags: tagsByPost.get(p.id) || [],
      learning_goal_title: p.learning_goal_title || null,
      helpful_count: p.helpful_count,
      comment_count: p.comment_count,
      connection_count: degreeMap.get(p.id) || 0,
      is_sample: Boolean(p.is_sample),
      created_at: p.created_at,
      author: {
        id: p.author_id,
        student_id: p.author_student_id,
        display_name: p.author_name,
        avatar_color: p.author_avatar_color,
        bio: p.author_bio || '',
        interests: safeJsonParse<string[]>(p.author_interests_json, []),
        is_sample: Boolean(p.author_is_sample),
      },
    }));

    // Distinct students contributing in this course
    const studentRows = db
      .prepare(
        `SELECT u.id, u.student_id, u.display_name, u.bio, u.avatar_color, u.interests_json, u.role, u.is_sample,
                (SELECT COUNT(*) FROM course_posts cp WHERE cp.author_id = u.id AND cp.course_id = ? AND cp.visibility = 'course' AND cp.is_hidden = 0) as post_count
         FROM course_memberships cm
         JOIN users u ON u.id = cm.user_id
         WHERE cm.course_id = ? AND u.role = 'student'
         ORDER BY post_count DESC, u.display_name ASC`
      )
      .all(activeCourse.id, activeCourse.id) as any[];

    const students = studentRows.map((s) => ({
      id: s.id,
      student_id: s.student_id,
      display_name: s.display_name,
      bio: s.bio || '',
      avatar_color: s.avatar_color,
      interests: safeJsonParse<string[]>(s.interests_json, []),
      post_count: s.post_count,
      is_sample: Boolean(s.is_sample),
    }));

    logAudit(userId, 'landscape.view', 'course', activeCourse.id);
    res.json({
      course: activeCourse,
      courses,
      clusters,
      nodes,
      edges: validEdges,
      students,
      isSampleEnvironment: nodes.some((n) => n.is_sample),
    });
  });

  // Public student profile panel for Idea Landscape & Evolution (zero private data!)
  router.get('/students/:studentUserId/public-profile', requireAuth, (req: AuthedRequest, res) => {
    const targetId = String(req.params.studentUserId);
    const u = db
      .prepare(
        `SELECT id, student_id, display_name, role, bio, avatar_color, interests_json, is_sample, created_at
         FROM users WHERE id = ? OR LOWER(student_id) = ?`
      )
      .get(targetId, targetId.toLowerCase()) as any;

    if (!u) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }

    const publishedPosts = db
      .prepare(
        `SELECT p.id, p.course_id, p.title, p.research_question, p.post_type, p.cluster_id, p.helpful_count, p.created_at,
                c.title as course_title
         FROM course_posts p
         JOIN courses c ON c.id = p.course_id
         WHERE p.author_id = ? AND p.visibility = 'course' AND p.is_hidden = 0
         ORDER BY p.created_at DESC`
      )
      .all(u.id) as any[];

    const badges = db
      .prepare(
        `SELECT b.*, c.title as course_title
         FROM badges b
         JOIN courses c ON c.id = b.course_id
         WHERE b.user_id = ?
         ORDER BY b.awarded_at DESC`
      )
      .all(u.id);

    res.json({
      student: {
        id: u.id,
        student_id: u.student_id,
        display_name: u.display_name,
        role: u.role,
        bio: u.bio || '',
        avatar_color: u.avatar_color,
        interests: safeJsonParse<string[]>(u.interests_json, []),
        is_sample: Boolean(u.is_sample),
      },
      publishedPosts,
      badges,
    });
  });

  // =========================================================================
  // IDEA EVOLUTION (LIVING RESEARCH TIMELINE + TRACEABLE AI SYNTHESIS)
  // =========================================================================

  router.get('/evolution', requireAuth, (req: AuthedRequest, res) => {
    const requestedCourseId = String(req.query.courseId || '').trim();
    const projectRows = db
      .prepare(
        `SELECT ep.*, c.title as course_title, c.code as course_code
         FROM evolution_projects ep
         JOIN courses c ON c.id = ep.course_id
         ${requestedCourseId ? 'WHERE ep.course_id = ?' : ''}
         ORDER BY CASE ep.id WHEN 'evol_ai_creativity' THEN 0 ELSE 1 END, ep.updated_at DESC`
      )
      .all(...(requestedCourseId ? [requestedCourseId] : [])) as any[];

    const projects = projectRows.map((p) => {
      const milestones = db
        .prepare(
          `SELECT m.*, u.display_name as contributor_name, u.student_id as contributor_student_id,
                  u.avatar_color as contributor_color, cp.title as linked_post_title, cp.course_id as linked_post_course_id
           FROM evolution_milestones m
           LEFT JOIN users u ON u.id = m.contributor_id
           LEFT JOIN course_posts cp ON cp.id = m.linked_post_id
           WHERE m.project_id = ?
           ORDER BY m.stage_number ASC, m.created_at ASC`
        )
        .all(p.id)
        .map((m: any) => ({
          ...m,
          viewpoints: safeJsonParse<Array<{ author: string; stance: string; summary: string }>>(m.viewpoints_json, []),
          is_sample: Boolean(m.is_sample),
        }));

      const coursePosts = db
        .prepare(
          `SELECT p.id, p.title, p.course_id, u.display_name as author_name
           FROM course_posts p
           JOIN users u ON u.id = p.author_id
           WHERE p.course_id = ? AND p.visibility = 'course' AND p.is_hidden = 0
           ORDER BY p.created_at DESC LIMIT 30`
        )
        .all(p.course_id);

      return {
        ...p,
        remaining_questions: safeJsonParse<string[]>(p.remaining_questions_json, []),
        next_steps: safeJsonParse<string[]>(p.next_steps_json, []),
        is_sample: Boolean(p.is_sample),
        milestones,
        availablePosts: coursePosts,
      };
    });

    res.json({ projects });
  });

  router.post('/evolution/:projectId/milestones', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    const project = db.prepare('SELECT * FROM evolution_projects WHERE id = ?').get(projectId) as any;
    if (!project) {
      res.status(404).json({ error: 'Evolution project not found.' });
      return;
    }

    const {
      title,
      whatHappened,
      perspectiveIntroduced,
      howItChanged,
      linkedPostId,
      linkedResourceTitle,
      linkedResourceUrl,
      updatedQuestion,
      diagramKind,
    } = req.body || {};

    const cleanTitle = String(title || '').trim().slice(0, 140);
    const cleanWhat = String(whatHappened || '').trim();
    const cleanPersp = String(perspectiveIntroduced || '').trim();
    const cleanChanged = String(howItChanged || '').trim();

    if (!cleanTitle || !cleanWhat || !cleanChanged) {
      res.status(400).json({ error: 'Title, what happened, and how understanding changed are required.' });
      return;
    }

    const mod = checkContentSafety(`${cleanTitle}\n${cleanWhat}\n${cleanPersp}\n${cleanChanged}`);
    if (mod.blocked) {
      res.status(400).json({ error: `Safety moderation notice: ${mod.reason}` });
      return;
    }

    const maxRow = db
      .prepare('SELECT COALESCE(MAX(stage_number), 0) as maxStage FROM evolution_milestones WHERE project_id = ?')
      .get(projectId) as { maxStage: number };
    const nextStage = maxRow.maxStage + 1;
    const stageLabel = `Stage ${String(nextStage).padStart(2, '0')}`;
    const now = new Date().toISOString();
    const id = generateId('ms');

    db.prepare(
      `INSERT INTO evolution_milestones
       (id, project_id, stage_number, stage_label, title, event_date, contributor_id, what_happened, perspective_introduced, how_it_changed, viewpoints_json, linked_post_id, linked_resource_title, linked_resource_url, diagram_kind, is_sample, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, 0, ?)`
    ).run(
      id,
      projectId,
      nextStage,
      stageLabel,
      cleanTitle,
      now,
      userId,
      cleanWhat,
      cleanPersp || cleanWhat,
      cleanChanged,
      linkedPostId || null,
      String(linkedResourceTitle || '').trim().slice(0, 160),
      String(linkedResourceUrl || '').trim().slice(0, 300),
      ['spark', 'orbit', 'weave', 'vectors', 'lens', 'constellation'].includes(String(diagramKind))
        ? String(diagramKind)
        : 'constellation',
      now
    );

    if (String(updatedQuestion || '').trim()) {
      db.prepare('UPDATE evolution_projects SET current_question = ?, updated_at = ? WHERE id = ?').run(
        String(updatedQuestion).trim().slice(0, 260),
        now,
        projectId
      );
    } else {
      db.prepare('UPDATE evolution_projects SET updated_at = ? WHERE id = ?').run(now, projectId);
    }

    logAudit(userId, 'evolution.add_milestone', 'evolution_milestone', id, { projectId, nextStage });
    broadcastToRoom(`course:${project.course_id}`, 'evolution:updated', { projectId, milestoneId: id });
    res.status(201).json({ id, stage_number: nextStage, stage_label: stageLabel });
  });

  router.post('/evolution/:projectId/synthesize', requireAuth, async (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    const project = db.prepare('SELECT * FROM evolution_projects WHERE id = ?').get(projectId) as any;
    if (!project) {
      res.status(404).json({ error: 'Evolution project not found.' });
      return;
    }

    const milestones = db
      .prepare(
        `SELECT m.*, u.display_name as contributor_name
         FROM evolution_milestones m
         LEFT JOIN users u ON u.id = m.contributor_id
         WHERE m.project_id = ?
         ORDER BY m.stage_number ASC`
      )
      .all(projectId) as any[];

    const sourceList = milestones.map(
      (m) =>
        `[${m.stage_label} · ${m.contributor_name || 'Student'}]: Title="${m.title}". What happened: ${m.what_happened} Perspective: ${m.perspective_introduced} Shift: ${m.how_it_changed}`
    );

    const pref = db.prepare('SELECT * FROM ai_model_preferences WHERE user_id = ?').get(userId) as any;
    const provider = pref?.default_myspace_provider || 'builtin_gemini';
    const model = pref?.default_myspace_model || 'gemini-4-hydrogen';

    try {
      let generated = '';
      const result = await streamAiCompletion({
        userId,
        provider,
        model,
        systemInstruction:
          'You are an academic research historian assisting university students on Saathi. Write a concise 1-paragraph (80-120 words) editable synthesis explaining how the group’s thinking evolved across the provided milestones. CRITICAL RULES: (1) Trace every claim explicitly to actual milestones using bracket citations like [Stage 01 · Aanya Mehta]. (2) NEVER invent student quotes, facts, or contributions that are not present in the provided milestone log. (3) Clearly frame this as an editable synthesis rather than a student quote.',
        history: [
          {
            role: 'user',
            content: `Project: ${project.title}\nOriginal Question: ${project.original_question}\nCurrent Question: ${project.current_question}\n\nRecorded Milestones:\n${sourceList.join('\n')}`,
          },
        ],
        onChunk: (chunk) => {
          generated += chunk;
        },
      });

      const synthesisText = (result.fullText || generated).trim();
      db.prepare('UPDATE evolution_projects SET ai_synthesis = ?, updated_at = ? WHERE id = ?').run(
        synthesisText,
        new Date().toISOString(),
        projectId
      );

      res.json({
        synthesis: synthesisText,
        provider: result.provider,
        model: result.model,
        groundedCount: milestones.length,
      });
    } catch {
      // Clean deterministic source-traceable fallback if no AI key is configured
      const fallback = milestones
        .map((m) => `${m.contributor_name || 'A student'} (${m.stage_label}) shifted the inquiry by introducing "${m.title}"`)
        .join('; ');
      const synthesisText = `Traced across ${milestones.length} recorded contributions: ${fallback}. Together, these shifts moved the group from "${project.original_question}" to "${project.current_question}".`;
      db.prepare('UPDATE evolution_projects SET ai_synthesis = ?, updated_at = ? WHERE id = ?').run(
        synthesisText,
        new Date().toISOString(),
        projectId
      );
      res.json({
        synthesis: synthesisText,
        provider: 'source_trace',
        model: 'deterministic',
        groundedCount: milestones.length,
      });
    }
  });

  router.patch('/evolution/:projectId/synthesis', requireAuth, (req: AuthedRequest, res) => {
    const projectId = String(req.params.projectId);
    const project = db.prepare('SELECT * FROM evolution_projects WHERE id = ?').get(projectId) as any;
    if (!project) {
      res.status(404).json({ error: 'Evolution project not found.' });
      return;
    }
    const { aiSynthesis, currentQuestion } = req.body || {};
    const now = new Date().toISOString();
    db.prepare(
      'UPDATE evolution_projects SET ai_synthesis = ?, current_question = ?, updated_at = ? WHERE id = ?'
    ).run(
      aiSynthesis !== undefined ? String(aiSynthesis).trim().slice(0, 2000) : project.ai_synthesis,
      currentQuestion !== undefined && String(currentQuestion).trim()
        ? String(currentQuestion).trim().slice(0, 260)
        : project.current_question,
      now,
      projectId
    );
    logAudit(req.user!.id, 'evolution.edit_synthesis', 'evolution_project', projectId);
    res.json({ ok: true });
  });

  return router;
}
