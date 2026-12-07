import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { hashPassword } from './security.ts';
import { initExpansionSchemaAndSeed } from './sampleExpansion.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'saathi.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS universities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      location TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      student_id TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      university_id TEXT REFERENCES universities(id),
      bio TEXT DEFAULT '',
      avatar_color TEXT DEFAULT '#665CE6',
      interests_json TEXT DEFAULT '[]',
      theme TEXT DEFAULT 'light',
      training_opt_in INTEGER DEFAULT 0,
      onboarding_completed INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      university_id TEXT REFERENCES universities(id),
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      term TEXT NOT NULL,
      description TEXT NOT NULL,
      facilitator_id TEXT REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_memberships (
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'student',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (course_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS learning_goals (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      week_label TEXT DEFAULT '',
      created_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_announcements (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS private_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT REFERENCES courses(id),
      title TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'builtin_gemini',
      model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES private_conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      provider TEXT,
      model TEXT,
      is_flagged INTEGER NOT NULL DEFAULT 0,
      flag_reason TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS my_box_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT REFERENCES courses(id),
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      source_conversation_id TEXT,
      tags_json TEXT NOT NULL DEFAULT '[]',
      url TEXT DEFAULT '',
      is_favourite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_posts (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_type TEXT NOT NULL DEFAULT 'idea',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      excerpt_prompt TEXT DEFAULT '',
      excerpt_response TEXT DEFAULT '',
      learning_goal_id TEXT REFERENCES learning_goals(id) ON DELETE SET NULL,
      resources_json TEXT NOT NULL DEFAULT '[]',
      visibility TEXT NOT NULL DEFAULT 'course',
      helpful_count INTEGER NOT NULL DEFAULT 0,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS post_tags (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES course_posts(id) ON DELETE CASCADE,
      tag TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_post_tags_course_tag ON post_tags(course_id, tag);

    CREATE TABLE IF NOT EXISTS post_helpful_votes (
      post_id TEXT NOT NULL REFERENCES course_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES course_posts(id) ON DELETE CASCADE,
      parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      mentions_json TEXT NOT NULL DEFAULT '[]',
      resources_json TEXT NOT NULL DEFAULT '[]',
      helpful_count INTEGER NOT NULL DEFAULT 0,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comment_helpful_votes (
      comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (comment_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS matching_suggestions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      source_post_id TEXT NOT NULL REFERENCES course_posts(id) ON DELETE CASCADE,
      matched_post_id TEXT NOT NULL REFERENCES course_posts(id) ON DELETE CASCADE,
      matched_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score REAL NOT NULL,
      shared_tags_json TEXT NOT NULL DEFAULT '[]',
      explanation TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shared_boxes (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      source_post_id TEXT REFERENCES course_posts(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shared_box_members (
      box_id TEXT NOT NULL REFERENCES shared_boxes(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (box_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS shared_messages (
      id TEXT PRIMARY KEY,
      box_id TEXT NOT NULL REFERENCES shared_boxes(id) ON DELETE CASCADE,
      sender_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      kind TEXT NOT NULL DEFAULT 'human',
      content TEXT NOT NULL,
      provider TEXT,
      model TEXT,
      triggered_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shared_resources (
      id TEXT PRIMARY KEY,
      box_id TEXT NOT NULL REFERENCES shared_boxes(id) ON DELETE CASCADE,
      added_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      summary TEXT DEFAULT '',
      resource_type TEXT DEFAULT 'article',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shared_pinned_notes (
      id TEXT PRIMARY KEY,
      box_id TEXT NOT NULL REFERENCES shared_boxes(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      source_message_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whiteboard_elements (
      id TEXT PRIMARY KEY,
      box_id TEXT NOT NULL REFERENCES shared_boxes(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      x REAL NOT NULL DEFAULT 100,
      y REAL NOT NULL DEFAULT 100,
      width REAL NOT NULL DEFAULT 220,
      height REAL NOT NULL DEFAULT 140,
      title TEXT DEFAULT '',
      text TEXT DEFAULT '',
      color TEXT DEFAULT '#F1EEFF',
      meta_json TEXT DEFAULT '{}',
      points_json TEXT DEFAULT '[]',
      author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      link_url TEXT DEFAULT '',
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      related_id TEXT DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS badges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      badge_type TEXT NOT NULL,
      title TEXT NOT NULL,
      reason TEXT NOT NULL,
      awarded_at TEXT NOT NULL,
      UNIQUE (user_id, course_id, badge_type)
    );

    CREATE TABLE IF NOT EXISTS ai_feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message_id TEXT NOT NULL,
      source TEXT NOT NULL,
      rating TEXT NOT NULL,
      comment TEXT DEFAULT '',
      provider TEXT,
      model TEXT,
      consent_for_improvement INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      meta_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_connections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      label TEXT NOT NULL,
      storage_mode TEXT NOT NULL DEFAULT 'vault',
      encrypted_key TEXT,
      iv TEXT,
      auth_tag TEXT,
      base_url TEXT DEFAULT '',
      selected_model TEXT NOT NULL,
      available_models_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'connected',
      last_tested_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (user_id, provider)
    );

    CREATE TABLE IF NOT EXISTS ai_model_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      favourite_provider TEXT NOT NULL DEFAULT 'builtin_gemini',
      favourite_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      default_myspace_provider TEXT NOT NULL DEFAULT 'builtin_gemini',
      default_myspace_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      default_sharedbox_provider TEXT NOT NULL DEFAULT 'builtin_gemini',
      default_sharedbox_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      updated_at TEXT NOT NULL
    );
  `);

  seedDatabase();
  initExpansionSchemaAndSeed();
}

function seedDatabase(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM universities').get() as { count: number };
  if (existing.count > 0) {
    // Idempotent prototype migration: rename seeded Marie profile/card to Aksh if present
    db.prepare(
      `UPDATE users
       SET student_id = 'aksh', display_name = 'Aksh', email = 'aksh@csdu.edu'
       WHERE id = 'usr_marie' AND (student_id = 'marie.l' OR display_name = 'Marie Laurent')`
    ).run();
    db.prepare(
      `UPDATE whiteboard_elements
       SET title = 'Aksh · Spatial Memory Question',
           meta_json = ?
       WHERE id = 'wb_1' AND title LIKE 'Marie%'`
    ).run(JSON.stringify({ authorName: 'Aksh', tag: 'Research Focus' }));
    return;
  }

  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const demoPass = hashPassword('saathi123');

  // Universities
  const insertUni = db.prepare('INSERT INTO universities (id, name, domain, location) VALUES (?, ?, ?, ?)');
  insertUni.run('uni_csm', 'Central Saint Design University', 'csdu.edu', 'London, UK');
  insertUni.run('uni_arch', 'Nordic Spatial Institute', 'nsi.edu', 'Copenhagen, DK');

  // Users (Aksh, Alex, Maya, Alan, Dr. Elena Vance)
  const insertUser = db.prepare(`
    INSERT INTO users (id, student_id, display_name, email, password_hash, role, university_id, bio, avatar_color, interests_json, theme, training_opt_in, onboarding_completed, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'light', 0, 1, ?)
  `);

  insertUser.run(
    'usr_marie',
    'aksh',
    'Aksh',
    'aksh@csdu.edu',
    demoPass,
    'student',
    'uni_csm',
    'MA Narrative Environments student exploring how quiet architectural thresholds evoke personal and collective memory.',
    '#665CE6',
    JSON.stringify(['spatial-memory', 'exhibition-design', 'sensory-narrative', 'participatory-spaces']),
    hoursAgo(120)
  );
  insertUser.run(
    'usr_alex',
    'alex.c',
    'Alex Chen',
    'alex.chen@csdu.edu',
    demoPass,
    'student',
    'uni_csm',
    'Investigating acoustic storytelling, ambient soundscapes, and memory recall in contemporary museum exhibitions.',
    '#0EA5E9',
    JSON.stringify(['acoustic-storytelling', 'spatial-memory', 'exhibition-design', 'museum-soundscapes']),
    hoursAgo(118)
  );
  insertUser.run(
    'usr_maya',
    'maya.p',
    'Maya Patel',
    'maya.patel@csdu.edu',
    demoPass,
    'student',
    'uni_csm',
    'Focusing on community oral histories, multilingual wayfinding, and co-curated urban archives.',
    '#EC4899',
    JSON.stringify(['oral-history', 'participatory-spaces', 'community-archives', 'wayfinding']),
    hoursAgo(116)
  );
  insertUser.run(
    'usr_alan',
    'alan.b',
    'Alan Brooks',
    'alan.brooks@csdu.edu',
    demoPass,
    'student',
    'uni_csm',
    'Researching spatial pacing, lighting choreography, and emotional arcs in theatrical gallery journeys.',
    '#F97316',
    JSON.stringify(['lighting-choreography', 'spatial-pacing', 'exhibition-design', 'emotional-arcs']),
    hoursAgo(114)
  );
  insertUser.run(
    'usr_elena',
    'elena.vance',
    'Dr. Elena Vance',
    'elena.vance@csdu.edu',
    demoPass,
    'staff',
    'uni_csm',
    'Course Facilitator for Narrative Environments. Focuses on participatory exhibition design and critical spatial practice.',
    '#14B8A6',
    JSON.stringify(['narrative-environments', 'spatial-theory', 'pedagogy']),
    hoursAgo(150)
  );

  // Courses
  const insertCourse = db.prepare(`
    INSERT INTO courses (id, university_id, code, title, term, description, facilitator_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertCourse.run(
    'course_narrative',
    'uni_csm',
    'NE-402',
    'Narrative Environments',
    'Spring Studio',
    'Design research studio examining how physical spaces, sensory media, and participatory narratives shape collective meaning. Prepare your studio research proposal through individual inquiry and peer collaboration.',
    'usr_elena',
    hoursAgo(140)
  );
  insertCourse.run(
    'course_speculative',
    'uni_csm',
    'DES-310',
    'Speculative Interaction Design',
    'Spring Studio',
    'Critical futures and tangible prototyping studio exploring human-AI artifacts and civic imagination.',
    'usr_elena',
    hoursAgo(135)
  );
  insertCourse.run(
    'course_ethnography',
    'uni_csm',
    'HUM-215',
    'Digital Ethnography',
    'Spring Studio',
    'Field methods for observing lived cultural practices across physical and networked environments.',
    'usr_elena',
    hoursAgo(130)
  );

  // Course memberships
  const insertMember = db.prepare('INSERT INTO course_memberships (course_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)');
  for (const uid of ['usr_marie', 'usr_alex', 'usr_maya', 'usr_alan']) {
    insertMember.run('course_narrative', uid, 'student', hoursAgo(100));
  }
  insertMember.run('course_narrative', 'usr_elena', 'staff', hoursAgo(140));
  insertMember.run('course_speculative', 'usr_marie', 'student', hoursAgo(90));
  insertMember.run('course_speculative', 'usr_alex', 'student', hoursAgo(90));
  insertMember.run('course_speculative', 'usr_elena', 'staff', hoursAgo(135));
  insertMember.run('course_ethnography', 'usr_maya', 'student', hoursAgo(85));
  insertMember.run('course_ethnography', 'usr_elena', 'staff', hoursAgo(130));

  // Learning Goals
  const insertGoal = db.prepare('INSERT INTO learning_goals (id, course_id, title, description, week_label, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insertGoal.run(
    'goal_1',
    'course_narrative',
    'Frame a Focused Research Question',
    'Move from a broad spatial theme to a sharp, investigable research proposal question grounded in literature and site observation.',
    'Weeks 1–2',
    'usr_elena',
    hoursAgo(130)
  );
  insertGoal.run(
    'goal_2',
    'course_narrative',
    'Connect Sensory Media to Spatial Memory',
    'Analyze how sound, light, materiality, and threshold choreography influence visitor recall and emotional resonance.',
    'Weeks 3–4',
    'usr_elena',
    hoursAgo(128)
  );
  insertGoal.run(
    'goal_3',
    'course_narrative',
    'Synthesize Peer Perspectives & Precedents',
    'Cross-pollinate bibliography, exhibition precedents, and critique angles with classmates working on overlapping questions.',
    'Weeks 5–6',
    'usr_elena',
    hoursAgo(126)
  );
  insertGoal.run(
    'goal_4',
    'course_narrative',
    'Co-Develop Participatory Prototypes',
    'Translate theoretical frameworks into testable spatial storyboards, diagrams, or participatory exhibition prototypes.',
    'Weeks 7–9',
    'usr_elena',
    hoursAgo(124)
  );

  // Announcement
  db.prepare('INSERT INTO course_announcements (id, course_id, author_id, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    'ann_1',
    'course_narrative',
    'usr_elena',
    'Research Proposal Check-In: Share Your Early Context',
    'This week, use My Space to unpack your proposal brief privately, save the prompts or questions that clarified your angle into My Box, and share one concise post on the Class Canvas with 3–4 topic tags so you can find studio peers exploring nearby themes.',
    hoursAgo(28)
  );

  // Marie's Private AI Conversation (Stage 2)
  db.prepare(`
    INSERT INTO private_conversations (id, user_id, course_id, title, provider, model, is_pinned, is_archived, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'builtin_gemini', 'gemini-4-hydrogen', 1, 0, ?, ?)
  `).run(
    'conv_marie_1',
    'usr_marie',
    'course_narrative',
    'Research proposal framing: Spatial Memory in Museums',
    hoursAgo(6),
    hoursAgo(5)
  );

  const insertChatMsg = db.prepare(`
    INSERT INTO chat_messages (id, conversation_id, role, content, provider, model, is_flagged, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);
  insertChatMsg.run(
    'msg_marie_1',
    'conv_marie_1',
    'user',
    'I need to submit a research proposal for my Narrative Environments class. My topic is how quiet architectural transitions and sensory cues trigger spatial memory in exhibitions, but I feel unsure how to narrow my research question. Can you help me generate three concrete angles and key concepts to explore?',
    'builtin_gemini',
    'gemini-4-hydrogen',
    hoursAgo(6)
  );
  insertChatMsg.run(
    'msg_marie_2',
    'conv_marie_1',
    'assistant',
    `Here are three sharp ways to frame your Narrative Environments research proposal around **spatial memory and sensory thresholds**:

### 1. Acoustic Thresholds & Decompression Zones
- **Research question:** *How do shifts in acoustic reverberation and material dampening at gallery entrances prepare visitors to engage with personal or historical archives?*
- **Core lens:** Acoustic ecology, threshold rituals, embodied transition.

### 2. Participatory Memory Walls vs. Quiet Contemplation
- **Research question:** *When does participatory storytelling deepen visitor connection to an exhibition, and when does sensory overload erase reflective memory?*
- **Core lens:** Spatial pacing, narrative restraint, co-authored memory.

### 3. Object-Less Storytelling Through Light & Sound
- **Research question:** *How can intangible media—ambient voice, directional light, and architectural proportion—construct vivid historical presence without glass display cases?*
- **Core lens:** Sensory narrative, non-ocular exhibition design, spatial recall.

**Suggested next step for Class Canvas:** Share the angle that excites you most along with the prompt that unlocked it, and tag it with **#spatial-memory**, **#exhibition-design**, and **#sensory-narrative** to see if classmates are exploring soundscapes or visitor pacing.`,
    'builtin_gemini',
    'gemini-4-hydrogen',
    hoursAgo(5.9)
  );

  // Marie's My Box items (Stage 3 — ready to review & share!)
  const insertMyBox = db.prepare(`
    INSERT INTO my_box_items (id, user_id, course_id, type, title, content, source_conversation_id, tags_json, url, is_favourite, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertMyBox.run(
    'boxitem_marie_1',
    'usr_marie',
    'course_narrative',
    'prompt',
    'Proposal narrowing prompt: Sensory thresholds & spatial memory',
    'How do quiet architectural transitions, acoustic shifts, and sensory cues trigger spatial memory in contemporary exhibitions without relying on glass display cases?',
    'conv_marie_1',
    JSON.stringify(['spatial-memory', 'exhibition-design', 'sensory-narrative']),
    '',
    1,
    hoursAgo(5.5),
    hoursAgo(5.5)
  );
  insertMyBox.run(
    'boxitem_marie_2',
    'usr_marie',
    'course_narrative',
    'response',
    'Three proposal angles on intangible storytelling',
    'Angle 1: Acoustic thresholds & decompression zones at gallery entrances.\nAngle 2: Participatory memory walls vs. quiet contemplative pacing.\nAngle 3: Object-less historical presence via ambient voice, light, and proportion.',
    'conv_marie_1',
    JSON.stringify(['spatial-memory', 'sensory-narrative', 'participatory-spaces']),
    '',
    1,
    hoursAgo(5.4),
    hoursAgo(5.4)
  );
  insertMyBox.run(
    'boxitem_marie_3',
    'usr_marie',
    'course_narrative',
    'question',
    'Looking for soundscape & memory precedents',
    'Are there museum precedents where subtle spatial audio replaces traditional wall text? Trying to avoid gimmicky VR and focus on tactile, lived room atmosphere.',
    null,
    JSON.stringify(['exhibition-design', 'acoustic-storytelling']),
    '',
    0,
    hoursAgo(4.2),
    hoursAgo(4.2)
  );

  // Published Class Canvas Posts (Alex, Maya, Alan — ready for Marie to discover & match!)
  const insertPost = db.prepare(`
    INSERT INTO course_posts (id, course_id, author_id, post_type, title, content, excerpt_prompt, excerpt_response, learning_goal_id, resources_json, visibility, helpful_count, is_hidden, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'course', ?, 0, ?, ?)
  `);
  const insertTag = db.prepare('INSERT INTO post_tags (id, course_id, post_id, tag) VALUES (?, ?, ?, ?)');

  // Alex's published post — overlaps directly with Marie's topic!
  insertPost.run(
    'post_alex_1',
    'course_narrative',
    'usr_alex',
    'ai_context',
    'Acoustic Storytelling & Spatial Memory in Museum Thresholds',
    'While outlining my Narrative Environments proposal, I used AI to map how low-volume spatial soundscapes shape visitor memory when moving between exhibition rooms. I am especially curious about non-intrusive acoustic zones that let visitors pause and reflect instead of reading dense wall panels. Would love to exchange references with anyone exploring sensory narrative or memory spaces.',
    'Compare how directional sound domes vs. architectural acoustics influence long-term spatial memory in small heritage exhibitions.',
    'Directional domes create sharp micro-narratives for individuals, whereas architectural reverberation shifts (timber, felt, stone thresholds) prime emotional mood collectively before a visitor even encounters an artifact.',
    'goal_2',
    JSON.stringify([
      {
        title: 'Acoustic Territories & Sonic Memory in Exhibitions (LaBelle, 2019)',
        url: 'https://journals.example.edu/acoustic-territories-exhibitions',
      },
      {
        title: 'Designing Sensory Thresholds in Contemporary Museums',
        url: 'https://journals.example.edu/sensory-thresholds-museums',
      },
    ]),
    3,
    hoursAgo(14),
    hoursAgo(14)
  );
  for (const [idx, tag] of ['spatial-memory', 'exhibition-design', 'sensory-narrative', 'acoustic-storytelling'].entries()) {
    insertTag.run(`pt_alex_${idx}`, 'course_narrative', 'post_alex_1', tag);
  }

  // Maya's published post
  insertPost.run(
    'post_maya_1',
    'course_narrative',
    'usr_maya',
    'question',
    'How can community oral histories stay legible in participatory spaces?',
    'I am prototyping a neighborhood memory archive where residents contribute voice recordings and handwritten map annotations. My biggest design tension is keeping the space welcoming and participatory without turning it into visual clutter. Looking for case studies on gentle spatial curation.',
    'What spatial curation patterns preserve intimacy in crowd-contributed community archives?',
    'Layer contributions chronologically or geographically using tactile drawers, listening benches, and curated focal stations rather than exposing every entry simultaneously on one wall.',
    'goal_3',
    JSON.stringify([
      {
        title: 'Co-Curated Memory: Participatory Archive Case Studies',
        url: 'https://journals.example.edu/participatory-archives',
      },
    ]),
    2,
    hoursAgo(20),
    hoursAgo(20)
  );
  for (const [idx, tag] of ['participatory-spaces', 'oral-history', 'community-archives', 'spatial-memory'].entries()) {
    insertTag.run(`pt_maya_${idx}`, 'course_narrative', 'post_maya_1', tag);
  }

  // Alan's published post
  insertPost.run(
    'post_alan_1',
    'course_narrative',
    'usr_alan',
    'idea',
    'Choreographing Pacing & Light Ratios Across Three-Act Exhibitions',
    'Breaking down exhibition floorplans like a film storyboard: compressed entry corridor (low lux, warm tone) -> expansive central atrium (daylight, open sightlines) -> quiet epilogue alcove. Curious how sound and light ratios reinforce narrative pacing together.',
    '',
    '',
    'goal_1',
    JSON.stringify([
      {
        title: 'Spatial Pacing & Dramatic Lighting in Museum Architecture',
        url: 'https://journals.example.edu/lighting-choreography',
      },
    ]),
    4,
    hoursAgo(32),
    hoursAgo(32)
  );
  for (const [idx, tag] of ['lighting-choreography', 'spatial-pacing', 'exhibition-design', 'emotional-arcs'].entries()) {
    insertTag.run(`pt_alan_${idx}`, 'course_narrative', 'post_alan_1', tag);
  }

  // Seed Comments on Alex's & Maya's posts (Stage 7 context)
  const insertComment = db.prepare(`
    INSERT INTO comments (id, post_id, parent_id, author_id, content, mentions_json, resources_json, helpful_count, is_hidden, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);
  insertComment.run(
    'cmt_1',
    'post_maya_1',
    null,
    'usr_alex',
    '@maya.p Your tension between intimacy and visual clutter really resonates with my soundscape research! Here are three relevant articles on tactile listening benches and acoustic zoning in community archives that might spark a new angle.',
    JSON.stringify(['usr_maya']),
    JSON.stringify([
      { title: '1. Listening Benches as Intimate Public Archives (K. Lindholm)', url: 'https://journals.example.edu/listening-benches' },
      { title: '2. Sensory Pacing in Community-Curated Exhibitions (R. Okafor)', url: 'https://journals.example.edu/sensory-pacing-archives' },
      { title: '3. Sound, Silence, and Visitor Recall in Small Galleries (M. Sato)', url: 'https://journals.example.edu/sound-silence-recall' },
    ]),
    2,
    hoursAgo(12),
    hoursAgo(12)
  );
  insertComment.run(
    'cmt_2',
    'post_alex_1',
    null,
    'usr_alan',
    'Pairing material dampening with a drop in ambient light at the room threshold works amazingly well — visitors naturally slow their walking speed by almost 30%.',
    JSON.stringify([]),
    JSON.stringify([]),
    3,
    hoursAgo(10),
    hoursAgo(10)
  );

  // Seed a starter Shared Box (Marie & Alex) so the Collaborative Whiteboard & AI Chat can also be explored right away
  db.prepare(`
    INSERT INTO shared_boxes (id, course_id, source_post_id, name, purpose, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'sbox_sensory',
    'course_narrative',
    'post_alex_1',
    'Sensory Thresholds & Acoustic Memory Lab',
    'Co-developing spatial memory research angles, exhibition precedents, and sensory threshold prototypes for our Narrative Environments proposals.',
    'usr_alex',
    hoursAgo(8),
    hoursAgo(2)
  );
  db.prepare('INSERT INTO shared_box_members (box_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)').run(
    'sbox_sensory',
    'usr_alex',
    'owner',
    'active',
    hoursAgo(8)
  );
  db.prepare('INSERT INTO shared_box_members (box_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)').run(
    'sbox_sensory',
    'usr_marie',
    'member',
    'active',
    hoursAgo(7.5)
  );
  db.prepare('INSERT INTO shared_box_members (box_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)').run(
    'sbox_sensory',
    'usr_maya',
    'member',
    'invited',
    hoursAgo(4)
  );

  // Starter Shared Box Messages
  const insertSharedMsg = db.prepare(`
    INSERT INTO shared_messages (id, box_id, sender_id, kind, content, provider, model, triggered_by_user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSharedMsg.run(
    'smsg_1',
    'sbox_sensory',
    'usr_alex',
    'human',
    'Welcome to our Shared Box! I dropped our acoustic threshold notes and two museum readings onto the whiteboard canvas so we can map out overlapping research questions together.',
    null,
    null,
    null,
    hoursAgo(7)
  );
  insertSharedMsg.run(
    'smsg_2',
    'sbox_sensory',
    'usr_alex',
    'ai_prompt',
    'Synthesize a shared conceptual matrix comparing acoustic reverberation thresholds and tactile material transitions in exhibition design.',
    'builtin_gemini',
    'gemini-4-hydrogen',
    'usr_alex',
    hoursAgo(6.5)
  );
  insertSharedMsg.run(
    'smsg_3',
    'sbox_sensory',
    null,
    'ai_response',
    `**Conceptual Matrix: Acoustic vs. Tactile Exhibition Thresholds**

- **Entry Decompression:** Felt-lined alcoves + softer ceiling baffles reduce hallway chatter by ~10dB, signaling a shift into reflective listening.
- **Memory Anchoring:** Subtle ambient room tone paired with a change in floor texture (stone → warm timber) creates a repeatable embodied cue that strengthens spatial recall.
- **Proposal Opportunity:** Test a 3-meter transition corridor that pairs *one* acoustic cue with *one* material shift, measuring how visitors describe the room's narrative afterward.`,
    'builtin_gemini',
    'gemini-4-hydrogen',
    'usr_alex',
    hoursAgo(6.4)
  );

  // Shared Resources & Pinned Notes
  const insertRes = db.prepare(`
    INSERT INTO shared_resources (id, box_id, added_by, title, url, summary, resource_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertRes.run(
    'sres_1',
    'sbox_sensory',
    'usr_alex',
    'Acoustic Territories & Sonic Memory in Exhibitions (LaBelle, 2019)',
    'https://journals.example.edu/acoustic-territories-exhibitions',
    'Explores how ambient sound architectures anchor visitor memory without overt narration.',
    'article',
    hoursAgo(6.8)
  );
  insertRes.run(
    'sres_2',
    'sbox_sensory',
    'usr_alex',
    'Sound, Silence, and Visitor Recall in Small Galleries (M. Sato)',
    'https://journals.example.edu/sound-silence-recall',
    'Empirical study showing quiet decompression zones improve reflective recall.',
    'paper',
    hoursAgo(6.7)
  );

  db.prepare(`
    INSERT INTO shared_pinned_notes (id, box_id, author_id, title, content, source_message_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'spn_1',
    'sbox_sensory',
    'usr_alex',
    'Core Synthesis: Quiet Threshold Hypothesis',
    'Combining one material transition (stone to timber) with gentle acoustic dampening lowers cognitive friction and primes visitors for personal reflection.',
    'smsg_3',
    hoursAgo(6)
  );

  // Starter Konva Whiteboard Elements (Collaborative Spatial Map)
  const insertNode = db.prepare(`
    INSERT INTO whiteboard_elements (id, box_id, kind, x, y, width, height, title, text, color, meta_json, points_json, author_id, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertNode.run(
    'wb_1',
    'sbox_sensory',
    'card',
    70,
    70,
    250,
    145,
    'Aksh · Spatial Memory Question',
    'How do quiet architectural transitions trigger emotional recall without glass display cases?',
    '#F1EEFF',
    JSON.stringify({ authorName: 'Aksh', tag: 'Research Focus' }),
    '[]',
    'usr_marie',
    'usr_marie',
    hoursAgo(6)
  );
  insertNode.run(
    'wb_2',
    'sbox_sensory',
    'card',
    390,
    70,
    250,
    145,
    'Alex · Acoustic Thresholds',
    'Low-volume directional soundscapes + timber/felt dampening slow visitor pacing at gallery entrances.',
    '#EAF9F8',
    JSON.stringify({ authorName: 'Alex Chen', tag: 'Precedent' }),
    '[]',
    'usr_alex',
    'usr_alex',
    hoursAgo(6)
  );
  insertNode.run(
    'wb_3',
    'sbox_sensory',
    'ai_snippet',
    220,
    270,
    290,
    155,
    'AI Synthesis · Shared Prototype',
    'Test a 3-meter transition corridor pairing ONE acoustic shift with ONE floor texture change to measure visitor memory.',
    '#FFF0F6',
    JSON.stringify({ authorName: 'Saathi AI (via Alex)', tag: 'Pinned AI' }),
    '[]',
    'usr_alex',
    'usr_alex',
    hoursAgo(5.8)
  );
  insertNode.run(
    'wb_4',
    'sbox_sensory',
    'sticky',
    560,
    270,
    200,
    130,
    'Next Studio Step',
    'Invite @maya.p to map community voice bench placement inside the decompression zone.',
    '#FFF3E9',
    JSON.stringify({ authorName: 'Alex Chen', tag: 'Action' }),
    '[]',
    'usr_alex',
    'usr_alex',
    hoursAgo(5.5)
  );
  insertNode.run(
    'wb_arrow_1',
    'sbox_sensory',
    'arrow',
    0,
    0,
    0,
    0,
    '',
    '',
    '#665CE6',
    '{}',
    JSON.stringify([220, 215, 310, 270]),
    'usr_alex',
    'usr_alex',
    hoursAgo(5.7)
  );
  insertNode.run(
    'wb_arrow_2',
    'sbox_sensory',
    'arrow',
    0,
    0,
    0,
    0,
    '',
    '',
    '#0EA5E9',
    '{}',
    JSON.stringify([480, 215, 410, 270]),
    'usr_alex',
    'usr_alex',
    hoursAgo(5.7)
  );

  // Seed Alan's Helpful badge (as shown in the Glassbox Service Blueprint!)
  db.prepare(`
    INSERT INTO badges (id, user_id, course_id, badge_type, title, reason, awarded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'bdg_alan_helpful',
    'usr_alan',
    'course_narrative',
    'helpful',
    'Helpful',
    'Recognized by Narrative Environments classmates for constructive exhibition pacing feedback and shared spatial precedents.',
    hoursAgo(9)
  );

  // Seed initial notifications for Marie so inbox feels alive on entry
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);
  insertNotif.run(
    'notif_marie_1',
    'usr_marie',
    'announcement',
    'New announcement in Narrative Environments',
    'Dr. Elena Vance posted: "Research Proposal Check-In: Share Your Early Context"',
    '/app/courses/course_narrative',
    'usr_elena',
    'ann_1',
    hoursAgo(28)
  );
  insertNotif.run(
    'notif_marie_2',
    'usr_marie',
    'shared_box_invite',
    'Shared Box ready: Sensory Thresholds & Acoustic Memory Lab',
    'Alex Chen invited you to collaborate on the live AI chat and interactive whiteboard.',
    '/app/shared-boxes/sbox_sensory',
    'usr_alex',
    'sbox_sensory',
    hoursAgo(7.5)
  );

  // Default AI model preferences for seeded users
  const insertPref = db.prepare(`
    INSERT INTO ai_model_preferences (user_id, favourite_provider, favourite_model, default_myspace_provider, default_myspace_model, default_sharedbox_provider, default_sharedbox_model, updated_at)
    VALUES (?, 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', ?)
  `);
  for (const uid of ['usr_marie', 'usr_alex', 'usr_maya', 'usr_alan', 'usr_elena']) {
    insertPref.run(uid, hoursAgo(50));
  }
}
