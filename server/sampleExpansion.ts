import { db } from './db.ts';
import { hashPassword } from './security.ts';

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initExpansionSchemaAndSeed(): void {
  // 1. Create expansion tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS research_clusters (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      short_label TEXT NOT NULL,
      description TEXT NOT NULL,
      color TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS idea_connections (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      source_post_id TEXT NOT NULL REFERENCES course_posts(id) ON DELETE CASCADE,
      target_post_id TEXT NOT NULL REFERENCES course_posts(id) ON DELETE CASCADE,
      relation_type TEXT NOT NULL DEFAULT 'shared',
      strength REAL NOT NULL DEFAULT 0.7,
      summary TEXT NOT NULL,
      difference_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evolution_projects (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      shared_box_id TEXT REFERENCES shared_boxes(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      original_question TEXT NOT NULL,
      current_question TEXT NOT NULL,
      original_summary TEXT NOT NULL DEFAULT '',
      current_summary TEXT NOT NULL DEFAULT '',
      remaining_questions_json TEXT NOT NULL DEFAULT '[]',
      next_steps_json TEXT NOT NULL DEFAULT '[]',
      ai_synthesis TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 1,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evolution_milestones (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES evolution_projects(id) ON DELETE CASCADE,
      stage_number INTEGER NOT NULL,
      stage_label TEXT NOT NULL,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      contributor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      what_happened TEXT NOT NULL,
      perspective_introduced TEXT NOT NULL,
      how_it_changed TEXT NOT NULL,
      viewpoints_json TEXT NOT NULL DEFAULT '[]',
      linked_post_id TEXT REFERENCES course_posts(id) ON DELETE SET NULL,
      linked_resource_title TEXT DEFAULT '',
      linked_resource_url TEXT DEFAULT '',
      diagram_kind TEXT NOT NULL DEFAULT 'spark',
      is_sample INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  // 2. Safely extend existing tables
  ensureColumn('users', 'is_sample', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('course_posts', 'research_question', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('course_posts', 'cluster_id', 'TEXT DEFAULT NULL');
  ensureColumn('course_posts', 'is_sample', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('matching_suggestions', 'relation_type', "TEXT NOT NULL DEFAULT 'shared'");
  ensureColumn('matching_suggestions', 'difference_note', "TEXT NOT NULL DEFAULT ''");

  // Mark existing seeded demo profiles as sample classroom personas
  db.prepare(
    `UPDATE users SET is_sample = 1 WHERE id IN ('usr_marie', 'usr_alex', 'usr_maya', 'usr_alan', 'usr_elena')`
  ).run();

  // Check if flagship AI & Creativity sample classroom is already seeded
  const hasCourse = db
    .prepare("SELECT id FROM courses WHERE id = 'course_ai_creativity'")
    .get();
  if (hasCourse) {
    // Ensure Aksh is enrolled and any newly created user has access if needed
    db.prepare(
      `INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at)
       VALUES ('course_ai_creativity', 'usr_marie', 'student', ?)`
    ).run(new Date().toISOString());
    return;
  }

  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 3600 * 1000).toISOString();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const samplePass = hashPassword('saathi123');

  // =========================================================================
  // 12 FICTIONAL SAMPLE STUDENTS
  // =========================================================================
  const students = [
    {
      id: 'usr_aanya',
      student_id: 'aanya.m',
      display_name: 'Aanya Mehta',
      email: 'aanya.mehta@csdu.edu',
      bio: 'Investigating how studio students sustain personal creative voice and divergent ideation when working alongside generative AI.',
      color: '#E86F4A',
      interests: ['creative-independence', 'divergent-thinking', 'studio-pedagogy', 'ai-ideation'],
    },
    {
      id: 'usr_kabir',
      student_id: 'kabir.r',
      display_name: 'Kabir Rao',
      email: 'kabir.rao@csdu.edu',
      bio: 'Designing assistive creative workflows where generative models expand participation for neurodivergent and disabled makers.',
      color: '#178E7B',
      interests: ['accessibility', 'inclusive-design', 'assistive-creativity', 'co-creation'],
    },
    {
      id: 'usr_meera',
      student_id: 'meera.i',
      display_name: 'Meera Iyer',
      email: 'meera.iyer@csdu.edu',
      bio: 'Researching multilingual aesthetics, regional idioms, and cultural flattening inside English-dominant AI systems.',
      color: '#C94A78',
      interests: ['multilingual-ai', 'cultural-representation', 'language-identity', 'south-asian-typography'],
    },
    {
      id: 'usr_zoya',
      student_id: 'zoya.k',
      display_name: 'Zoya Khan',
      email: 'zoya.khan@csdu.edu',
      bio: 'Documenting handloom weaving and oral craft lineages to rethink what originality means beyond Western solo authorship.',
      color: '#D99326',
      interests: ['traditional-crafts', 'cultural-knowledge', 'living-archives', 'collective-authorship'],
    },
    {
      id: 'usr_arjun',
      student_id: 'arjun.s',
      display_name: 'Arjun Sen',
      email: 'arjun.sen@csdu.edu',
      bio: 'Studying digital authorship, attribution trails, and provenance standards in hybrid human-AI visual work.',
      color: '#274156',
      interests: ['digital-authorship', 'originality', 'provenance', 'creative-rights'],
    },
    {
      id: 'usr_nisha',
      student_id: 'nisha.t',
      display_name: 'Nisha Thomas',
      email: 'nisha.thomas@csdu.edu',
      bio: 'Exploring formative assessment, process portfolios, and reflective AI literacy in university seminar classrooms.',
      color: '#4F46E5',
      interests: ['ai-in-education', 'reflective-learning', 'assessment-design', 'critical-literacy'],
    },
    {
      id: 'usr_rohan',
      student_id: 'rohan.d',
      display_name: 'Rohan Das',
      email: 'rohan.das@csdu.edu',
      bio: 'Analyzing how automation reshapes junior creative labour, design apprenticeships, and artistic livelihoods.',
      color: '#B45309',
      interests: ['creative-labour', 'design-economy', 'authorship', 'craft-skills'],
    },
    {
      id: 'usr_tara',
      student_id: 'tara.b',
      display_name: 'Tara Bose',
      email: 'tara.bose@csdu.edu',
      bio: 'Examining student data privacy, consent architecture, and trustworthy human-centered defaults for educational AI.',
      color: '#7C5CBF',
      interests: ['digital-trust', 'privacy-by-design', 'responsible-ai', 'student-agency'],
    },
    {
      id: 'usr_dev',
      student_id: 'dev.m',
      display_name: 'Dev Malhotra',
      email: 'dev.malhotra@csdu.edu',
      bio: 'Connecting material ecology, compute footprints, and slow-design principles to sustainable AI studio practices.',
      color: '#2F855A',
      interests: ['sustainable-design', 'frugal-ai', 'ecological-ethics', 'slow-making'],
    },
    {
      id: 'usr_isha',
      student_id: 'isha.k',
      display_name: 'Isha Kapoor',
      email: 'isha.kapoor@csdu.edu',
      bio: 'Auditing visual stereotypes and latent dataset bias in generative design tools used by architecture and media students.',
      color: '#BE185D',
      interests: ['algorithmic-bias', 'representation', 'visual-culture', 'fairness-audits'],
    },
    {
      id: 'usr_farah',
      student_id: 'farah.a',
      display_name: 'Farah Ali',
      email: 'farah.ali@csdu.edu',
      bio: 'Building participatory co-design methods so local communities govern how their visual and oral heritage is digitized.',
      color: '#0E7490',
      interests: ['participatory-design', 'community-knowledge', 'data-sovereignty', 'co-curation'],
    },
    {
      id: 'usr_kunal',
      student_id: 'kunal.s',
      display_name: 'Kunal Shah',
      email: 'kunal.shah@csdu.edu',
      bio: 'Designing peer-learning interfaces that turn solitary AI exploration into structured classroom synthesis.',
      color: '#3B5BDB',
      interests: ['collaborative-learning', 'knowledge-graphs', 'peer-synthesis', 'edtech'],
    },
  ];

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users
    (id, student_id, display_name, email, password_hash, role, university_id, bio, avatar_color, interests_json, theme, training_opt_in, onboarding_completed, is_sample, created_at)
    VALUES (?, ?, ?, ?, ?, 'student', 'uni_csm', ?, ?, ?, 'light', 0, 1, 1, ?)
  `);
  const insertPref = db.prepare(`
    INSERT OR IGNORE INTO ai_model_preferences
    (user_id, favourite_provider, favourite_model, default_myspace_provider, default_myspace_model, default_sharedbox_provider, default_sharedbox_model, updated_at)
    VALUES (?, 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', 'builtin_gemini', 'gemini-4-hydrogen', ?)
  `);

  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    insertUser.run(
      s.id,
      s.student_id,
      s.display_name,
      s.email,
      samplePass,
      s.bio,
      s.color,
      JSON.stringify(s.interests),
      daysAgo(28 - i)
    );
    insertPref.run(s.id, daysAgo(20));
  }

  // =========================================================================
  // FLAGSHIP COURSE: AI, Creativity & Collective Intelligence (DES-415)
  // =========================================================================
  db.prepare(`
    INSERT INTO courses (id, university_id, code, title, term, description, facilitator_id, created_at)
    VALUES (?, 'uni_csm', ?, ?, ?, ?, 'usr_elena', ?)
  `).run(
    'course_ai_creativity',
    'DES-415',
    'AI, Creativity & Collective Intelligence',
    'Spring 2026',
    'An interdisciplinary studio seminar investigating how generative AI reshapes creative independence, authorship, cultural craft, accessibility, and collective inquiry across university classrooms.',
    daysAgo(30)
  );

  // Enroll Aksh, Dr. Elena Vance, and all 12 fictional students
  const insertMember = db.prepare(`
    INSERT OR IGNORE INTO course_memberships (course_id, user_id, role, joined_at)
    VALUES (?, ?, ?, ?)
  `);
  // Make Aksh's joined_at slightly earlier so DES-415 appears cleanly alongside Narrative Environments
  insertMember.run('course_ai_creativity', 'usr_marie', 'student', daysAgo(29));
  insertMember.run('course_ai_creativity', 'usr_elena', 'staff', daysAgo(30));
  insertMember.run('course_ai_creativity', 'usr_alex', 'student', daysAgo(27));
  for (const s of students) {
    insertMember.run('course_ai_creativity', s.id, 'student', daysAgo(26));
  }

  // Learning Goals for DES-415
  const insertGoal = db.prepare(`
    INSERT INTO learning_goals (id, course_id, title, description, week_label, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, 'usr_elena', ?)
  `);
  insertGoal.run(
    'goal_ai_1',
    'course_ai_creativity',
    'Question Assumptions About Creative Agency',
    'Articulate a sharp research question on how generative tools support or constrain original creative thinking.',
    'Weeks 1–3',
    daysAgo(28)
  );
  insertGoal.run(
    'goal_ai_2',
    'course_ai_creativity',
    'Surface Diverse & Contrasting Perspectives',
    'Bring accessibility, cultural craft, multilingual representation, and labour viewpoints into dialogue.',
    'Weeks 4–6',
    daysAgo(22)
  );
  insertGoal.run(
    'goal_ai_3',
    'course_ai_creativity',
    'Trace Collective Reframing & Responsible Practice',
    'Document how peer critique and shared evidence reshape your original thesis into a grounded studio framework.',
    'Weeks 7–10',
    daysAgo(14)
  );

  // Course Announcements for DES-415
  const insertAnn = db.prepare(`
    INSERT INTO course_announcements (id, course_id, author_id, title, body, created_at)
    VALUES (?, ?, 'usr_elena', ?, ?, ?)
  `);
  insertAnn.run(
    'ann_ai_1',
    'course_ai_creativity',
    'Explore the Idea Landscape Before Studio Critique',
    'Our class now has 18 published inquiries spanning seven research clusters. Before Thursday seminar, open Idea Landscape and find at least one classmate whose perspective contrasts with or complements your own.',
    daysAgo(2)
  );
  insertAnn.run(
    'ann_ai_2',
    'course_ai_creativity',
    'Documenting How Your Question Evolves',
    'Remember that changing your research question in response to a peer’s evidence is a strength, not a detour. Record major turning points in Idea Evolution with links back to the thread or reading that sparked the shift.',
    daysAgo(5)
  );

  // =========================================================================
  // 7 RESEARCH CLUSTERS FOR DES-415 (+ 3 FOR NARRATIVE ENVIRONMENTS)
  // =========================================================================
  const insertCluster = db.prepare(`
    INSERT INTO research_clusters (id, course_id, name, short_label, description, color, order_index)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const aiClusters = [
    {
      id: 'cl_independence',
      name: 'AI and Creative Independence',
      short: 'Creative Independence',
      desc: 'Examining when generative tools deepen divergent exploration versus when they pull students toward homogenous defaults.',
      color: '#E86F4A',
      idx: 0,
    },
    {
      id: 'cl_authorship',
      name: 'Authorship and Originality',
      short: 'Authorship & Originality',
      desc: 'Rethinking credit, provenance, creative labour, and what makes an idea genuinely authored in human-AI workflows.',
      color: '#274156',
      idx: 1,
    },
    {
      id: 'cl_crafts',
      name: 'Cultural Knowledge and Traditional Crafts',
      short: 'Crafts & Heritage',
      desc: 'Grounding debates on creativity in artisan lineages, participatory heritage, and ecological making.',
      color: '#D99326',
      idx: 2,
    },
    {
      id: 'cl_accessibility',
      name: 'Accessibility and Inclusive Design',
      short: 'Accessibility & Inclusion',
      desc: 'Understanding how AI lowers expression barriers for disabled and neurodivergent creators without erasing agency.',
      color: '#178E7B',
      idx: 3,
    },
    {
      id: 'cl_education',
      name: 'AI in Education',
      short: 'AI in Education',
      desc: 'Designing studio critique, formative reflection, and peer synthesis systems where AI accelerates real understanding.',
      color: '#4F46E5',
      idx: 4,
    },
    {
      id: 'cl_language',
      name: 'Language, Identity and Representation',
      short: 'Language & Representation',
      desc: 'Exposing linguistic bias, cultural flattening, and visual stereotypes embedded in mainstream generative models.',
      color: '#C94A78',
      idx: 5,
    },
    {
      id: 'cl_trust',
      name: 'Trust, Agency and Responsible AI',
      short: 'Trust & Responsible AI',
      desc: 'Establishing privacy boundaries, transparent model choice, and sustainable compute practices in learning spaces.',
      color: '#7C5CBF',
      idx: 6,
    },
  ];

  for (const cl of aiClusters) {
    insertCluster.run(cl.id, 'course_ai_creativity', cl.name, cl.short, cl.desc, cl.color, cl.idx);
  }

  // Clusters for existing Narrative Environments course so switching courses in Landscape is rich too
  insertCluster.run(
    'cl_ne_sensory',
    'course_narrative',
    'Acoustic & Sensory Thresholds',
    'Sensory Thresholds',
    'Investigating how soundscapes, silence, and material transitions prime visitor recall.',
    '#178E7B',
    0
  );
  insertCluster.run(
    'cl_ne_memory',
    'course_narrative',
    'Community Oral Histories & Archives',
    'Oral Histories',
    'Co-curated urban memory, multilingual signage, and participatory storytelling.',
    '#C94A78',
    1
  );
  insertCluster.run(
    'cl_ne_pacing',
    'course_narrative',
    'Spatial Pacing & Light Choreography',
    'Spatial Pacing',
    'Theatrical timing, luminance arcs, and emotional decompression across gallery rooms.',
    '#E86F4A',
    2
  );

  // Assign clusters + research questions to existing Narrative Environments posts
  db.prepare(
    `UPDATE course_posts SET cluster_id = 'cl_ne_sensory', research_question = ?, is_sample = 1 WHERE id = 'post_alex_1'`
  ).run('How do low-volume acoustic transitions and material shifts deepen visitor memory in small exhibitions?');
  db.prepare(
    `UPDATE course_posts SET cluster_id = 'cl_ne_memory', research_question = ?, is_sample = 1 WHERE id = 'post_maya_1'`
  ).run('How can multilingual neighborhood oral histories be spatialized without turning lived memory into static wall text?');
  db.prepare(
    `UPDATE course_posts SET cluster_id = 'cl_ne_pacing', research_question = ?, is_sample = 1 WHERE id = 'post_alan_1'`
  ).run('How does lighting choreography pace emotional tension across threshold corridors in museum galleries?');

  // =========================================================================
  // 18 PUBLISHED CLASS CANVAS POSTS FOR DES-415
  // =========================================================================
  const insertPost = db.prepare(`
    INSERT INTO course_posts
    (id, course_id, author_id, post_type, title, research_question, content, excerpt_prompt, excerpt_response, learning_goal_id, cluster_id, resources_json, visibility, helpful_count, is_hidden, is_sample, created_at, updated_at)
    VALUES (?, 'course_ai_creativity', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'course', ?, 0, 1, ?, ?)
  `);
  const insertTag = db.prepare('INSERT INTO post_tags (id, course_id, post_id, tag) VALUES (?, ?, ?, ?)');

  const postsData = [
    {
      id: 'post_ai_1',
      author: 'usr_aanya',
      type: 'question',
      title: 'When AI Finishes Our Sketches Too Early: Measuring Creative Drift',
      question: 'Does using generative AI early in studio brainstorming reduce creative originality among university students?',
      content:
        'In our early studio trials, students who prompted image or text models before sketching on paper converged on remarkably similar visual metaphors within 15 minutes. I am testing whether delaying AI use until after an initial human divergence phase preserves idiosyncratic ideas while still benefiting from AI critique.',
      prompt: 'What cognitive mechanisms cause design students to anchor prematurely on the first fluent AI-generated concept?',
      response: 'Fluency bias and design fixation interact: polished early outputs feel resolved, discouraging structural exploration unless prompts explicitly ask for contrasting lenses.',
      goal: 'goal_ai_1',
      cluster: 'cl_independence',
      tags: ['creative-independence', 'design-fixation', 'divergent-thinking', 'studio-pedagogy'],
      resources: [
        { title: 'Generative AI & Collective Homogenization in Idea Generation (Doshi & Hauser, 2024)', url: 'https://www.science.org/doi/10.1126/sciadv.adn5290' },
      ],
      helpful: 7,
      days: 14,
    },
    {
      id: 'post_ai_2',
      author: 'usr_kabir',
      type: 'context',
      title: 'Assistive Co-Creation: Why AI Fluency Can Unlock Creative Independence',
      question: 'How does generative AI expand creative agency for neurodivergent and physically disabled students?',
      content:
        'Discussions about AI weakening independence often assume a baseline student who already moves effortlessly from thought to written or visual form. For students navigating dysgraphia, executive fatigue, or motor impairments, voice-to-concept AI scaffolding removes mechanical bottlenecks so their original conceptual voice actually reaches the critique wall.',
      prompt: 'How do disability-led design frameworks distinguish assistive scaffolding from creative replacement?',
      response: 'Disability justice reframes independence as interdependence: tools that preserve directional intent while reducing physical or linguistic friction increase rather than diminish authorship.',
      goal: 'goal_ai_2',
      cluster: 'cl_accessibility',
      tags: ['accessibility', 'inclusive-design', 'assistive-creativity', 'creative-independence'],
      resources: [
        { title: 'AI as Assistive Creative Scaffold in Inclusive Design Studios (ASSETS Proceedings)', url: 'https://dl.acm.org/conference/assets' },
        { title: 'Design Justice Principles — Sasha Costanza-Chock', url: 'https://designjustice.org/read-the-principles' },
      ],
      helpful: 9,
      days: 12,
    },
    {
      id: 'post_ai_3',
      author: 'usr_zoya',
      type: 'idea',
      title: 'Beyond the Lone Genius: What Handloom Artisan Lineages Teach Us About Originality',
      question: 'How do traditional craft communities define originality through shared lineage rather than solitary invention?',
      content:
        'In Kutch and Banarasi weaving workshops I interviewed, originality is never measured by inventing a motif in isolation. Master artisans iterate inside an inherited grammar of patterns, responding to local seasons, silk tension, and community stories. Comparing this with academic fears about AI reveals how narrowly universities define "individual" creativity.',
      prompt: 'How does living craft lineage contrast with Western Romantic notions of individual artistic originality?',
      response: 'Craft traditions treat innovation as relational stewardship—extending a collective vocabulary with accountable skill—whereas Romantic models treat external influence as contamination.',
      goal: 'goal_ai_2',
      cluster: 'cl_crafts',
      tags: ['traditional-crafts', 'cultural-knowledge', 'collective-authorship', 'originality'],
      resources: [
        { title: 'Craft, Lineage, and Collective Innovation in South Asian Textiles', url: 'https://craftcouncil.example.edu/lineage-and-innovation' },
      ],
      helpful: 11,
      days: 10,
    },
    {
      id: 'post_ai_4',
      author: 'usr_arjun',
      type: 'context',
      title: 'Process Provenance: Documenting Human Intent Across Hybrid AI Workflows',
      question: 'What transparent provenance habits distinguish authored creative work from unexamined AI output?',
      content:
        'Rather than banning generative tools or pretending every prompt is equal, studios need lightweight provenance trails showing which hypotheses, rejections, and revisions came from the student. Authorship lives in editorial judgment—what you push back against and throw away—not just the final render.',
      prompt: 'How can design portfolios make human editorial judgment visible in AI-assisted projects?',
      response: 'Process logs that pair rejected drafts, counter-prompts, and peer critique pivots make intentional authorship auditable without invasive surveillance.',
      goal: 'goal_ai_1',
      cluster: 'cl_authorship',
      tags: ['digital-authorship', 'provenance', 'originality', 'editorial-judgment'],
      resources: [
        { title: 'Content Credentials & Creative Provenance Standards (C2PA)', url: 'https://c2pa.org/specifications/' },
      ],
      helpful: 6,
      days: 9,
    },
    {
      id: 'post_ai_5',
      author: 'usr_rohan',
      type: 'question',
      title: 'If AI Automates the Junior Sketch, Where Do Craft Intuitions Grow?',
      question: 'Does delegating foundational studio exercises to AI erode the tacit labour through which designers develop taste?',
      content:
        'I push back against viewing AI purely as a harmless creative partner. In architecture and illustration apprenticeships, drawing 40 imperfect studies is not wasted friction—it is how your hand and eye learn proportion, failure, and judgment. Skipping foundational labour risks producing graduates who can prompt styles they cannot structurally critique.',
      prompt: 'What tacit skills are lost when novice designers automate early exploratory sketching?',
      response: 'Embodied feedback loops—noticing structural mistakes through manual iteration—build critical taste that passive selection from generated grids rarely develops.',
      goal: 'goal_ai_2',
      cluster: 'cl_authorship',
      tags: ['creative-labour', 'craft-skills', 'digital-authorship', 'creative-independence'],
      resources: [
        { title: 'The Craftsman — Richard Sennett (Tacit Knowledge Excerpt)', url: 'https://yalebooks.yale.edu/book/9780300151190/the-craftsman/' },
      ],
      helpful: 8,
      days: 8,
    },
    {
      id: 'post_ai_6',
      author: 'usr_meera',
      type: 'context',
      title: 'Lost in Tokenization: Why English-Centric Models Flatten Regional Aesthetics',
      question: 'How do multilingual design students preserve regional metaphors when AI defaults to globalized Western tropes?',
      content:
        'When I prompt models in Tamil, Hindi, or regional architectural vocabularies, responses often translate culturally specific concepts like "thinnai" or "jharokha" into generic ornamental clichés. Creative independence is also cultural independence—having tools that respect non-English conceptual worlds.',
      prompt: 'Why do large language and image models flatten non-Western vernacular design concepts?',
      response: 'Training corpora skew heavily toward Anglophone web captions, causing nuanced vernacular spatial terms to collapse into stereotypical visual shorthand.',
      goal: 'goal_ai_2',
      cluster: 'cl_language',
      tags: ['multilingual-ai', 'cultural-representation', 'language-identity', 'traditional-crafts'],
      resources: [
        { title: 'Bender et al. — On the Dangers of Stochastic Parrots (Multilingual Section)', url: 'https://dl.acm.org/doi/10.1145/3442188.3445922' },
      ],
      helpful: 7,
      days: 8,
    },
    {
      id: 'post_ai_7',
      author: 'usr_isha',
      type: 'idea',
      title: 'Auditing Latent Stereotypes in Classroom Concept Generators',
      question: 'How can students systematically detect and counter visual bias inside generative moodboards?',
      content:
        'Across 60 sample prompts for "community public space" and "future scientist", default image generators reproduced narrow demographic and architectural templates. I built a 5-minute bias audit checklist students can run before bringing AI references into group discussions.',
      prompt: 'Design a practical classroom checklist for spotting cultural and demographic bias in AI moodboards.',
      response: 'Compare outputs across neutral vs. localized prompts, inspect repeated silhouettes and lighting defaults, and pair every synthetic reference with at least two grounded real-world precedents.',
      goal: 'goal_ai_2',
      cluster: 'cl_language',
      tags: ['algorithmic-bias', 'representation', 'visual-culture', 'responsible-ai'],
      resources: [
        { title: 'Measuring Representational Harms in Text-to-Image Models', url: 'https://arxiv.org/abs/2305.13873' },
      ],
      helpful: 6,
      days: 7,
    },
    {
      id: 'post_ai_8',
      author: 'usr_nisha',
      type: 'idea',
      title: 'Critique-First Prompts: Turning AI from Answer Engine into Socratic Sparring Partner',
      question: 'What seminar workflows encourage students to use AI for counter-arguments rather than polished answers?',
      content:
        'In our pilot workshop, students who asked AI to "find three blind spots in my thesis" produced far richer seminar essays than those who asked for outlines. Shifting the pedagogical prompt pattern changes the student from consumer back to active critic.',
      prompt: 'Compare Socratic adversarial prompting vs. generative drafting in undergraduate seminars.',
      response: 'Adversarial prompting preserves cognitive ownership because the student must evaluate, accept, or refute specific critiques using course readings.',
      goal: 'goal_ai_3',
      cluster: 'cl_education',
      tags: ['ai-in-education', 'reflective-learning', 'critical-literacy', 'creative-independence'],
      resources: [
        { title: 'Productive Friction in AI-Supported Higher Education (CHI Workshop)', url: 'https://chi2025.acm.org/' },
      ],
      helpful: 8,
      days: 7,
    },
    {
      id: 'post_ai_9',
      author: 'usr_kunal',
      type: 'context',
      title: 'From Private Chat Silos to Collective Reframing in University Seminars',
      question: 'Under what conditions does sharing selected AI explorations with classmates sharpen rather than standardize group thinking?',
      content:
        'Most students use AI behind closed doors, which hides both their breakthroughs and their doubts. When classmates publish curated excerpts—not raw transcripts—alongside contrasting peers, the group reframes shallow initial questions into nuanced, evidence-backed inquiries.',
      prompt: 'How do curated research artifacts differ from raw chat dumps in collaborative university learning?',
      response: 'Curated artifacts require intentional synthesis before sharing, reducing noise while surfacing structural overlap and productive disagreement.',
      goal: 'goal_ai_3',
      cluster: 'cl_education',
      tags: ['collaborative-learning', 'peer-synthesis', 'ai-in-education', 'creative-independence'],
      resources: [
        { title: 'Knowledge Building & Collective Cognitive Responsibility (Scardamalia & Bereiter)', url: 'https://ikit.org/' },
      ],
      helpful: 9,
      days: 6,
    },
    {
      id: 'post_ai_10',
      author: 'usr_tara',
      type: 'context',
      title: 'Why Private Thinking Space Is a Prerequisite for Intellectual Risk-Taking',
      question: 'How does strict privacy separation between private AI exploration and public class sharing foster psychological safety?',
      content:
        'If students suspect instructors or peers can inspect half-formed AI prompts, they self-censor and stop asking naive but essential questions. True academic trust requires an explicit boundary: private exploration stays invisible until the student deliberately publishes an excerpt.',
      prompt: 'What privacy design principles protect exploratory learning in AI-enabled university platforms?',
      response: 'Explicit opt-in sharing, clear private/public visual cues, user-owned model credentials, and non-surveillance analytics allow genuine experimentation.',
      goal: 'goal_ai_3',
      cluster: 'cl_trust',
      tags: ['digital-trust', 'privacy-by-design', 'student-agency', 'responsible-ai'],
      resources: [
        { title: 'Student Privacy & Learning Analytics Ethics Framework', url: 'https://www.jisc.ac.uk/guides/code-of-practice-for-learning-analytics' },
      ],
      helpful: 7,
      days: 6,
    },
    {
      id: 'post_ai_11',
      author: 'usr_farah',
      type: 'idea',
      title: 'Community Consent Protocols for Digitizing Local Visual Archives',
      question: 'How should student design teams partner with communities before referencing local heritage in AI projects?',
      content:
        'Working with Zoya’s craft research got me thinking: even well-meaning students often scrape community imagery into AI style tools without asking. Participatory co-design means treating community members as co-authors with veto power over what enters any dataset.',
      prompt: 'Draft a lightweight student consent protocol for community-based cultural heritage research.',
      response: 'Include transparent purpose statements, local data stewardship agreements, attribution guarantees, and explicit opt-out from third-party model training.',
      goal: 'goal_ai_2',
      cluster: 'cl_crafts',
      tags: ['participatory-design', 'community-knowledge', 'data-sovereignty', 'digital-trust'],
      resources: [
        { title: 'CARE Principles for Indigenous & Community Data Governance', url: 'https://www.gida-global.org/care' },
      ],
      helpful: 8,
      days: 5,
    },
    {
      id: 'post_ai_12',
      author: 'usr_dev',
      type: 'question',
      title: 'Frugal Prompting: Designing Slow, Low-Compute Studio Workflows',
      question: 'Can ecological constraints on AI generation actually improve creative discipline and intentionality?',
      content:
        'Generating 200 image variations in ten minutes carries both a real energy/water footprint and a creative cost: endless scrolling replaces deliberate thought. What if studios adopted a "slow AI" budget—fewer, deeper prompts paired with physical material tests?',
      prompt: 'How do creative constraints and ecological budgets affect ideation quality in design studios?',
      response: 'Scarcity forces sharper framing before generation, turning each query into a hypothesis rather than a slot-machine pull.',
      goal: 'goal_ai_3',
      cluster: 'cl_trust',
      tags: ['sustainable-design', 'frugal-ai', 'slow-making', 'responsible-ai'],
      resources: [
        { title: 'Making AI Less Thirsty: Uncovering Water & Compute Footprints', url: 'https://arxiv.org/abs/2304.03271' },
      ],
      helpful: 6,
      days: 5,
    },
    {
      id: 'post_ai_13',
      author: 'usr_marie',
      type: 'idea',
      title: 'Structured Friction: Conditions Where Generative AI Strengthens Creative Agency',
      question: 'Under what conditions can students use generative AI while retaining creative agency and originality?',
      content:
        'Synthesizing Aanya’s design-fixation observations, Kabir’s accessibility evidence, and Zoya’s craft-lineage lens: the key variable is not whether AI is used, but when and under whose framing. When students define their own problem frame first, use AI to surface contrasting perspectives, and test ideas against real-world peers, creative agency actually deepens.',
      prompt: 'Synthesize three studio conditions under which generative AI supports rather than weakens creative agency.',
      response: '1) Human-first problem framing before generation; 2) Deliberate cross-perspective critique rather than single-prompt consensus; 3) Transparent attribution of human revisions and peer influence.',
      goal: 'goal_ai_3',
      cluster: 'cl_independence',
      tags: ['creative-independence', 'student-agency', 'peer-synthesis', 'studio-pedagogy'],
      resources: [
        { title: 'Creative Agency & Human-AI Co-Creation Conditions (Working Synthesis)', url: 'https://saathi.edu/notes/creative-agency-conditions' },
      ],
      helpful: 10,
      days: 4,
    },
    {
      id: 'post_ai_14',
      author: 'usr_kabir',
      type: 'idea',
      title: 'Multimodal Voice-to-Diagram Ideation for Dyslexic Studio Learners',
      question: 'How can voice-driven AI structuring help neurodivergent students participate equitably in text-heavy seminars?',
      content:
        'In rapid seminar discussions, students who process ideas spatially or verbally often fall behind text-first chat channels. Testing audio-to-concept summaries that preserve the speaker’s idioms lets classmates engage directly with their reasoning.',
      prompt: 'What multimodal interaction patterns preserve spoken nuance when structuring ideas for visually oriented learners?',
      response: 'Keep verbatim anchor quotes alongside structured themes so summarization assists navigation without overwriting the student’s voice.',
      goal: 'goal_ai_2',
      cluster: 'cl_accessibility',
      tags: ['accessibility', 'inclusive-design', 'ai-in-education', 'language-identity'],
      resources: [],
      helpful: 5,
      days: 4,
    },
    {
      id: 'post_ai_15',
      author: 'usr_meera',
      type: 'question',
      title: 'Code-Switching in Academic Inquiry: Designing Bilingual Prompt Libraries',
      question: 'How does allowing code-switching in research prompts surface nuances lost in formal English queries?',
      content:
        'Many of us think across two or three languages, yet academic tools silently push us into sanitized English. Sharing bilingual prompt templates in My Box helped classmates keep idiomatic precision when exploring urban design and storytelling.',
      prompt: 'How can bilingual conceptual glossaries prevent semantic drift during AI-assisted research?',
      response: 'Anchor key non-English terms with cultural context definitions before asking the model to synthesize comparisons.',
      goal: 'goal_ai_2',
      cluster: 'cl_language',
      tags: ['multilingual-ai', 'language-identity', 'inclusive-design', 'cultural-knowledge'],
      resources: [],
      helpful: 5,
      days: 3,
    },
    {
      id: 'post_ai_16',
      author: 'usr_nisha',
      type: 'context',
      title: 'Grading the Trajectory, Not Just the Artifact: Process-Based AI Assessment',
      question: 'How can university rubrics reward visible intellectual evolution rather than spotless final deliverables?',
      content:
        'When grades reward only polished final essays, students feel pressured to hide their rough drafts and outsource writing. Shifting 40% of assessment toward documented question evolution, peer feedback, and source verification makes genuine learning visible.',
      prompt: 'Propose rubric criteria that evaluate how a student’s thinking evolved across peer and AI interactions.',
      response: 'Assess initial framing clarity, evidence of productive counter-argument engagement, transparent source traceability, and depth of thesis reframing.',
      goal: 'goal_ai_3',
      cluster: 'cl_education',
      tags: ['ai-in-education', 'assessment-design', 'provenance', 'reflective-learning'],
      resources: [],
      helpful: 6,
      days: 3,
    },
    {
      id: 'post_ai_17',
      author: 'usr_aanya',
      type: 'idea',
      title: 'Divergence Before Convergence: A Two-Phase Studio Protocol',
      question: 'Does a mandatory 20-minute analog sketching sprint before AI prompting measurably increase concept diversity?',
      content:
        'Follow-up to my first post after debating with Kabir and Rohan! We tested a flexible two-phase protocol: start with whichever human modality fits your access needs (sketch, voice memo, collage), lock three personal hypotheses, and only then invite AI to challenge them.',
      prompt: 'How can a human-first creative sprint stay inclusive for students using assistive tools?',
      response: 'Define "human-first" by conceptual intent rather than a single physical medium—allowing voice notes, tactile boards, or assistive drafting as first-phase anchors.',
      goal: 'goal_ai_3',
      cluster: 'cl_independence',
      tags: ['creative-independence', 'studio-pedagogy', 'accessibility', 'slow-making'],
      resources: [],
      helpful: 8,
      days: 2,
    },
    {
      id: 'post_ai_18',
      author: 'usr_tara',
      type: 'question',
      title: 'Model Pluralism: Why Relying on One AI Provider Narrows Classroom Imagination',
      question: 'How does comparing outputs across multiple AI models reveal hidden stylistic and epistemic defaults?',
      content:
        'Every foundation model carries its own rhetorical style and training blind spots. Giving students freedom to switch providers or bring their own API keys—while keeping keys private—turns model differences themselves into a critical learning lens.',
      prompt: 'What educational value emerges when students compare responses from two different AI models on the same research question?',
      response: 'Side-by-side comparison breaks the illusion of a single authoritative oracle, prompting students to verify claims against primary literature.',
      goal: 'goal_ai_3',
      cluster: 'cl_trust',
      tags: ['responsible-ai', 'digital-trust', 'critical-literacy', 'algorithmic-bias'],
      resources: [],
      helpful: 7,
      days: 1,
    },
  ];

  for (const p of postsData) {
    const ts = daysAgo(p.days);
    insertPost.run(
      p.id,
      p.author,
      p.type,
      p.title,
      p.question,
      p.content,
      p.prompt,
      p.response,
      p.goal,
      p.cluster,
      JSON.stringify(p.resources),
      p.helpful,
      ts,
      ts
    );
    p.tags.forEach((tag, idx) => {
      insertTag.run(`pt_${p.id}_${idx}`, 'course_ai_creativity', p.id, tag);
    });
  }

  // =========================================================================
  // 24 SEMANTIC IDEA CONNECTIONS (Shared / Complementary / Contrasting)
  // =========================================================================
  const insertConn = db.prepare(`
    INSERT INTO idea_connections
    (id, course_id, source_post_id, target_post_id, relation_type, strength, summary, difference_note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const connections: Array<{
    id: string;
    course: string;
    src: string;
    tgt: string;
    type: 'shared' | 'complementary' | 'contrasting';
    strength: number;
    summary: string;
    diff: string;
  }> = [
    {
      id: 'conn_1',
      course: 'course_ai_creativity',
      src: 'post_ai_1',
      tgt: 'post_ai_2',
      type: 'contrasting',
      strength: 0.92,
      summary: 'Both investigate how generative AI alters creative independence in studio courses.',
      diff: 'Aanya highlights early-stage design fixation and homogenization, whereas Kabir shows assistive AI can unlock creative independence for disabled and neurodivergent makers.',
    },
    {
      id: 'conn_2',
      course: 'course_ai_creativity',
      src: 'post_ai_1',
      tgt: 'post_ai_3',
      type: 'contrasting',
      strength: 0.88,
      summary: 'Both question what originality means when creators build on external visual or textual patterns.',
      diff: 'Aanya measures originality through individual divergence in studio tasks, while Zoya reframes originality through collective artisan lineages and stewardship.',
    },
    {
      id: 'conn_3',
      course: 'course_ai_creativity',
      src: 'post_ai_1',
      tgt: 'post_ai_4',
      type: 'shared',
      strength: 0.85,
      summary: 'Both seek practical studio methods to safeguard human editorial agency alongside AI outputs.',
      diff: 'Aanya focuses on timing of AI entry during brainstorming; Arjun focuses on documenting rejection and revision trails.',
    },
    {
      id: 'conn_4',
      course: 'course_ai_creativity',
      src: 'post_ai_1',
      tgt: 'post_ai_5',
      type: 'shared',
      strength: 0.87,
      summary: 'Both warn that skipping messy early exploration weakens creative judgment.',
      diff: 'Aanya studies concept convergence across cohorts; Rohan emphasizes embodied manual skill and junior labour pipelines.',
    },
    {
      id: 'conn_5',
      course: 'course_ai_creativity',
      src: 'post_ai_2',
      tgt: 'post_ai_5',
      type: 'contrasting',
      strength: 0.86,
      summary: 'Both examine physical and cognitive friction in creative production.',
      diff: 'Rohan defends manual friction as essential to developing taste, whereas Kabir distinguishes productive conceptual friction from exclusionary physical barriers.',
    },
    {
      id: 'conn_6',
      course: 'course_ai_creativity',
      src: 'post_ai_3',
      tgt: 'post_ai_6',
      type: 'complementary',
      strength: 0.9,
      summary: 'Both expose how cultural heritage and regional vocabularies get compressed by dominant norms.',
      diff: 'Zoya focuses on tactile craft communities and oral lineages; Meera examines multilingual tokenization and South Asian terminology.',
    },
    {
      id: 'conn_7',
      course: 'course_ai_creativity',
      src: 'post_ai_3',
      tgt: 'post_ai_11',
      type: 'complementary',
      strength: 0.91,
      summary: 'Both center traditional and local communities in debates about AI creativity.',
      diff: 'Zoya studies philosophies of craft originality; Farah translates those values into actionable community consent and data governance protocols.',
    },
    {
      id: 'conn_8',
      course: 'course_ai_creativity',
      src: 'post_ai_4',
      tgt: 'post_ai_16',
      type: 'complementary',
      strength: 0.89,
      summary: 'Both shift evaluation from polished final products to visible human creative process.',
      diff: 'Arjun designs creator-side provenance logs; Nisha builds university grading rubrics that reward iterative trajectory.',
    },
    {
      id: 'conn_9',
      course: 'course_ai_creativity',
      src: 'post_ai_6',
      tgt: 'post_ai_7',
      type: 'shared',
      strength: 0.86,
      summary: 'Both audit how training data imbalances narrow cultural representation in student work.',
      diff: 'Meera analyzes linguistic flattening in prompts; Isha audits visual stereotypes in generated moodboards.',
    },
    {
      id: 'conn_10',
      course: 'course_ai_creativity',
      src: 'post_ai_8',
      tgt: 'post_ai_9',
      type: 'shared',
      strength: 0.84,
      summary: 'Both redesign university workflows so AI provokes deeper seminar reflection instead of shortcut answers.',
      diff: 'Nisha focuses on Socratic prompting habits; Kunal focuses on moving curated excerpts from private chats into shared peer synthesis.',
    },
    {
      id: 'conn_11',
      course: 'course_ai_creativity',
      src: 'post_ai_9',
      tgt: 'post_ai_10',
      type: 'complementary',
      strength: 0.88,
      summary: 'Both balance collaborative learning visibility with psychological safety.',
      diff: 'Kunal explores how sharing excerpts enriches group inquiry; Tara establishes strict private-by-default boundaries so students feel safe experimenting first.',
    },
    {
      id: 'conn_12',
      course: 'course_ai_creativity',
      src: 'post_ai_10',
      tgt: 'post_ai_11',
      type: 'complementary',
      strength: 0.82,
      summary: 'Both treat consent and data sovereignty as foundational to trustworthy AI.',
      diff: 'Tara addresses individual student privacy in classrooms; Farah addresses collective community consent over cultural archives.',
    },
    {
      id: 'conn_13',
      course: 'course_ai_creativity',
      src: 'post_ai_12',
      tgt: 'post_ai_1',
      type: 'complementary',
      strength: 0.83,
      summary: 'Both argue that slowing down before prompting yields stronger, more original ideas.',
      diff: 'Dev approaches intentional restraint through ecological compute budgets; Aanya approaches it through studio divergence protocols.',
    },
    {
      id: 'conn_14',
      course: 'course_ai_creativity',
      src: 'post_ai_12',
      tgt: 'post_ai_3',
      type: 'complementary',
      strength: 0.78,
      summary: 'Both value slow material engagement and ecological awareness in making.',
      diff: 'Dev focuses on carbon/water footprints of digital inference; Zoya focuses on seasonal rhythms in physical craft traditions.',
    },
    {
      id: 'conn_15',
      course: 'course_ai_creativity',
      src: 'post_ai_13',
      tgt: 'post_ai_1',
      type: 'shared',
      strength: 0.9,
      summary: 'Directly extends Aanya’s creative independence inquiry into actionable studio conditions.',
      diff: 'Aksh reframes the binary "does AI hurt originality?" question into conditional design practices.',
    },
    {
      id: 'conn_16',
      course: 'course_ai_creativity',
      src: 'post_ai_13',
      tgt: 'post_ai_2',
      type: 'complementary',
      strength: 0.87,
      summary: 'Integrates Kabir’s inclusive scaffolding perspective into the framework for creative agency.',
      diff: 'Kabir centers access equity; Aksh synthesizes access equity with peer critique and human-first framing.',
    },
    {
      id: 'conn_17',
      course: 'course_ai_creativity',
      src: 'post_ai_13',
      tgt: 'post_ai_8',
      type: 'complementary',
      strength: 0.84,
      summary: 'Connects creative agency conditions with Nisha’s Socratic critique-first seminar protocol.',
      diff: 'Nisha designs classroom prompts; Aksh connects those prompts to cross-student perspective synthesis.',
    },
    {
      id: 'conn_18',
      course: 'course_ai_creativity',
      src: 'post_ai_13',
      tgt: 'post_ai_9',
      type: 'shared',
      strength: 0.85,
      summary: 'Both demonstrate how collective peer reframing transforms solitary AI chats into stronger theses.',
      diff: 'Kunal analyzes interface mechanics of sharing; Aksh formulates the studio conditions for sustained originality.',
    },
    {
      id: 'conn_19',
      course: 'course_ai_creativity',
      src: 'post_ai_17',
      tgt: 'post_ai_2',
      type: 'complementary',
      strength: 0.89,
      summary: 'Aanya’s revised two-phase protocol explicitly incorporates Kabir’s multimodal accessibility feedback.',
      diff: 'Moves from "analog sketch only" to any human-directed first modality (voice, collage, tactile, or sketch).',
    },
    {
      id: 'conn_20',
      course: 'course_ai_creativity',
      src: 'post_ai_17',
      tgt: 'post_ai_12',
      type: 'shared',
      strength: 0.8,
      summary: 'Both advocate deliberate pre-prompt preparation that lowers wasteful generation loops.',
      diff: 'Aanya measures concept diversity; Dev measures environmental compute restraint.',
    },
    {
      id: 'conn_21',
      course: 'course_ai_creativity',
      src: 'post_ai_14',
      tgt: 'post_ai_15',
      type: 'complementary',
      strength: 0.83,
      summary: 'Both challenge English-centric text-only norms in university seminar tools.',
      diff: 'Kabir focuses on voice-to-diagram multimodal access; Meera focuses on bilingual code-switching and cultural idioms.',
    },
    {
      id: 'conn_22',
      course: 'course_ai_creativity',
      src: 'post_ai_18',
      tgt: 'post_ai_7',
      type: 'complementary',
      strength: 0.84,
      summary: 'Both help students spot hidden model assumptions rather than treating AI as neutral.',
      diff: 'Isha audits visual stereotypes inside a single model; Tara compares multiple providers side-by-side.',
    },
    {
      id: 'conn_23',
      course: 'course_ai_creativity',
      src: 'post_ai_4',
      tgt: 'post_ai_5',
      type: 'contrasting',
      strength: 0.82,
      summary: 'Both examine authorship and creative work in AI-augmented design.',
      diff: 'Arjun sees provenance tracking as a constructive bridge for hybrid authorship, while Rohan questions whether hybrid pipelines hollow out craft apprenticeships.',
    },
    {
      id: 'conn_24',
      course: 'course_ai_creativity',
      src: 'post_ai_18',
      tgt: 'post_ai_10',
      type: 'shared',
      strength: 0.81,
      summary: 'Both advance student autonomy through transparent AI governance and personal model choice.',
      diff: 'Tara pairs privacy-first boundaries with multi-provider pluralism.',
    },
    // Connections for Narrative Environments course
    {
      id: 'conn_ne_1',
      course: 'course_narrative',
      src: 'post_alex_1',
      tgt: 'post_alan_1',
      type: 'complementary',
      strength: 0.88,
      summary: 'Both investigate sensory thresholds that slow visitor pacing inside exhibitions.',
      diff: 'Alex uses acoustic dampening and room tone; Alan orchestrates luminance transitions and gallery lighting arcs.',
    },
    {
      id: 'conn_ne_2',
      course: 'course_narrative',
      src: 'post_alex_1',
      tgt: 'post_maya_1',
      type: 'complementary',
      strength: 0.84,
      summary: 'Both seek intimate, non-didactic ways to trigger visitor memory in public spaces.',
      diff: 'Alex focuses on ambient non-verbal soundscapes; Maya foregrounds multilingual spoken community voices.',
    },
    {
      id: 'conn_ne_3',
      course: 'course_narrative',
      src: 'post_maya_1',
      tgt: 'post_alan_1',
      type: 'contrasting',
      strength: 0.76,
      summary: 'Both design spatial narratives for community and museum audiences.',
      diff: 'Alan crafts tightly choreographed theatrical sequences, whereas Maya advocates open-ended co-curated urban archives.',
    },
  ];

  for (const c of connections) {
    insertConn.run(c.id, c.course, c.src, c.tgt, c.type, c.strength, c.summary, c.diff, daysAgo(1));
  }

  // =========================================================================
  // ACTIVE DISCUSSION THREADS WITH @MENTIONS & RESOURCES
  // =========================================================================
  const insertComment = db.prepare(`
    INSERT INTO comments (id, post_id, parent_id, author_id, content, mentions_json, resources_json, helpful_count, is_hidden, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);

  insertComment.run(
    'cmt_ai_1',
    'post_ai_1',
    null,
    'usr_kabir',
    '@aanya.m This design-fixation observation resonates strongly, though I want to offer a contrasting case from our accessibility lab. For students with dysgraphia or motor fatigue, getting an early visual scaffold from AI actually unlocks the first draft so they can push back and make it truly theirs.',
    JSON.stringify(['aanya.m']),
    JSON.stringify([
      { title: 'Assistive Co-Creation & Neurodivergent Agency (ASSETS Study)', url: 'https://dl.acm.org/conference/assets' },
    ]),
    6,
    daysAgo(12),
    daysAgo(12)
  );
  insertComment.run(
    'cmt_ai_2',
    'post_ai_1',
    'cmt_ai_1',
    'usr_zoya',
    '@aanya.m @kabir.r Building on both of you — in the weaving guilds I spoke with, nobody starts from an empty white page either. Originality grows out of how thoughtfully you respond to an inherited pattern, not whether you avoided every external cue.',
    JSON.stringify(['aanya.m', 'kabir.r']),
    JSON.stringify([
      { title: 'Collective Lineage in Contemporary Craft Practice', url: 'https://craftcouncil.example.edu/lineage-and-innovation' },
    ]),
    8,
    daysAgo(10),
    daysAgo(10)
  );
  insertComment.run(
    'cmt_ai_3',
    'post_ai_1',
    null,
    'usr_rohan',
    '@aanya.m @arjun.s My worry is slightly different: even if the final piece looks original, what happens when first-year students skip the awkward manual sketching phase? That friction is where structural taste gets built.',
    JSON.stringify(['aanya.m', 'arjun.s']),
    '[]',
    5,
    daysAgo(8),
    daysAgo(8)
  );
  insertComment.run(
    'cmt_ai_4',
    'post_ai_1',
    'cmt_ai_3',
    'usr_aanya',
    'Thank you all — reading @kabir.r, @zoya.k, and @rohan.d together completely reframed my thesis. I am moving away from asking whether AI reduces originality in general, and instead studying the studio conditions where human agency stays intact.',
    JSON.stringify(['kabir.r', 'zoya.k', 'rohan.d']),
    '[]',
    7,
    daysAgo(6),
    daysAgo(6)
  );
  insertComment.run(
    'cmt_ai_5',
    'post_ai_13',
    null,
    'usr_kunal',
    '@aksh Love how you synthesized all three threads here! Linking this directly into our Idea Evolution Stage 05 milestone so the whole seminar can trace how the original question transformed.',
    JSON.stringify(['aksh']),
    '[]',
    4,
    daysAgo(3),
    daysAgo(3)
  );
  insertComment.run(
    'cmt_ai_6',
    'post_ai_13',
    null,
    'usr_nisha',
    '@aksh Adding a practical classroom angle: pairing your Condition #2 (cross-perspective critique) with a short reflection rubric makes it easy for facilitators to reward questioning rather than polished outputs.',
    JSON.stringify(['aksh']),
    JSON.stringify([
      { title: 'Process-Based Reflective Assessment Guide', url: 'https://chi2025.acm.org/' },
    ]),
    5,
    daysAgo(2),
    daysAgo(2)
  );
  insertComment.run(
    'cmt_ai_7',
    'post_ai_3',
    null,
    'usr_farah',
    '@zoya.k @meera.i Could we co-write a short studio consent guide for students referencing artisan motifs? Happy to bring our participatory governance template into a Shared Box.',
    JSON.stringify(['zoya.k', 'meera.i']),
    JSON.stringify([
      { title: 'CARE Principles for Community Data Governance', url: 'https://www.gida-global.org/care' },
    ]),
    6,
    daysAgo(5),
    daysAgo(5)
  );

  // =========================================================================
  // SMART SUGGESTIONS FOR AKSH (Shared + Complementary + Contrasting)
  // =========================================================================
  const insertSug = db.prepare(`
    INSERT OR IGNORE INTO matching_suggestions
    (id, user_id, course_id, source_post_id, matched_post_id, matched_user_id, score, shared_tags_json, explanation, relation_type, difference_note, status, created_at)
    VALUES (?, 'usr_marie', 'course_ai_creativity', 'post_ai_13', ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `);

  insertSug.run(
    'sug_ai_1',
    'post_ai_2',
    'usr_kabir',
    0.87,
    JSON.stringify(['creative-independence', 'accessibility']),
    'Kabir Rao brings a complementary accessibility perspective showing how assistive AI lowers expression barriers while preserving student intent.',
    'complementary',
    'Your synthesis centers studio framing conditions, while Kabir grounds creative agency in inclusive multimodal access.',
    hoursAgo(14)
  );
  insertSug.run(
    'sug_ai_2',
    'post_ai_5',
    'usr_rohan',
    0.82,
    JSON.stringify(['creative-independence', 'craft-skills']),
    'Rohan Das offers a contrasting lens arguing that delegating early sketching to AI risks eroding tacit craft intuition and apprenticeship learning.',
    'contrasting',
    'A productive challenge to test against your conditions for maintaining creative agency.',
    hoursAgo(10)
  );
  insertSug.run(
    'sug_ai_3',
    'post_ai_3',
    'usr_zoya',
    0.85,
    JSON.stringify(['originality', 'cultural-knowledge']),
    'Zoya Khan expands originality beyond solo invention through South Asian handloom lineages and relational stewardship.',
    'complementary',
    'Broadens your academic framing with non-Western collective craft traditions.',
    hoursAgo(6)
  );

  // =========================================================================
  // PRIVATE MY SPACE + MY BOX ADDITIONS FOR AKSH (STRICTLY PRIVATE!)
  // =========================================================================
  db.prepare(`
    INSERT OR IGNORE INTO private_conversations
    (id, user_id, course_id, title, provider, model, is_pinned, is_archived, created_at, updated_at)
    VALUES ('conv_aksh_ai_1', 'usr_marie', 'course_ai_creativity', 'Testing creative agency conditions in AI studios', 'builtin_gemini', 'gemini-4-hydrogen', 1, 0, ?, ?)
  `).run(daysAgo(4), hoursAgo(5));

  db.prepare(`
    INSERT OR IGNORE INTO chat_messages (id, conversation_id, role, content, provider, model, is_flagged, created_at)
    VALUES (?, 'conv_aksh_ai_1', ?, ?, 'builtin_gemini', 'gemini-4-hydrogen', 0, ?)
  `).run(
    'msg_aksh_ai_1',
    'user',
    'I noticed my classmates disagree sharply on whether AI helps or weakens creative originality. How can I frame a research question that holds both design-fixation risks and accessibility benefits without flattening the debate?',
    daysAgo(4)
  );
  db.prepare(`
    INSERT OR IGNORE INTO chat_messages (id, conversation_id, role, content, provider, model, is_flagged, created_at)
    VALUES (?, 'conv_aksh_ai_1', ?, ?, 'builtin_gemini', 'gemini-4-hydrogen', 0, ?)
  `).run(
    'msg_aksh_ai_2',
    'assistant',
    `Instead of asking a binary yes/no question ("Does AI weaken originality?"), try shifting to a **conditional inquiry**:

> *"Under what studio conditions can students use generative AI while retaining creative agency and originality?"*

That framing lets you examine three concrete variables side by side:
1. **Sequencing of human intent** — defining personal hypotheses before inviting synthetic options.
2. **Access vs. homogenization** — distinguishing assistive scaffolding from unexamined aesthetic defaults.
3. **Peer critique & provenance** — making revisions and contrasting viewpoints visible in class discussions.`,
    daysAgo(4)
  );

  db.prepare(`
    INSERT OR IGNORE INTO my_box_items
    (id, user_id, course_id, type, title, content, source_conversation_id, tags_json, url, is_favourite, created_at, updated_at)
    VALUES (?, 'usr_marie', 'course_ai_creativity', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'boxitem_aksh_ai_1',
    'question',
    'Reframed Conditional Research Question (AI & Agency)',
    'Under what conditions can students use generative AI while retaining creative agency and originality? Hold space for both assistive access and design-fixation risks.',
    'conv_aksh_ai_1',
    JSON.stringify(['creative-independence', 'student-agency', 'studio-pedagogy']),
    '',
    1,
    daysAgo(4),
    daysAgo(4)
  );
  db.prepare(`
    INSERT OR IGNORE INTO my_box_items
    (id, user_id, course_id, type, title, content, source_conversation_id, tags_json, url, is_favourite, created_at, updated_at)
    VALUES (?, 'usr_marie', 'course_ai_creativity', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'boxitem_aksh_ai_2',
    'reference',
    'Doshi & Hauser (2024) — Individual Boost vs. Collective Homogenization',
    'Key finding to cite in seminar: generative AI can raise individual novelty scores on isolated prompts while simultaneously reducing collective diversity across a whole cohort.',
    null,
    JSON.stringify(['design-fixation', 'divergent-thinking', 'originality']),
    'https://www.science.org/doi/10.1126/sciadv.adn5290',
    1,
    daysAgo(3),
    daysAgo(3)
  );

  // =========================================================================
  // 2 POPULATED SHARED BOXES FOR DES-415 (WITH LIVE WHITEBOARDS)
  // =========================================================================
  db.prepare(`
    INSERT INTO shared_boxes (id, course_id, source_post_id, name, purpose, created_by, created_at, updated_at)
    VALUES (?, 'course_ai_creativity', 'post_ai_1', ?, ?, 'usr_aanya', ?, ?)
  `).run(
    'sbox_ai_agency',
    'Creative Agency & Generative AI Inquiry Lab',
    'Co-developing a studio framework on how university students can use generative AI while sustaining creative independence, inclusive access, and cultural depth.',
    daysAgo(9),
    hoursAgo(3)
  );

  const insertBoxMember = db.prepare(
    'INSERT OR IGNORE INTO shared_box_members (box_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)'
  );
  insertBoxMember.run('sbox_ai_agency', 'usr_aanya', 'owner', 'active', daysAgo(9));
  insertBoxMember.run('sbox_ai_agency', 'usr_marie', 'member', 'active', daysAgo(8));
  insertBoxMember.run('sbox_ai_agency', 'usr_kabir', 'member', 'active', daysAgo(8));
  insertBoxMember.run('sbox_ai_agency', 'usr_zoya', 'member', 'active', daysAgo(7));
  insertBoxMember.run('sbox_ai_agency', 'usr_arjun', 'member', 'active', daysAgo(6));
  insertBoxMember.run('sbox_ai_agency', 'usr_kunal', 'member', 'active', daysAgo(5));

  const insertSMsg = db.prepare(`
    INSERT INTO shared_messages (id, box_id, sender_id, kind, content, provider, model, triggered_by_user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSMsg.run(
    'smsg_ai_1',
    'sbox_ai_agency',
    'usr_aanya',
    'human',
    'Welcome everyone! Let’s map our four viewpoints on the whiteboard — design fixation, assistive access, artisan lineages, and process provenance — so we can draft our reframed studio charter together.',
    null,
    null,
    null,
    daysAgo(7)
  );
  insertSMsg.run(
    'smsg_ai_2',
    'sbox_ai_agency',
    'usr_kabir',
    'human',
    'Added the Disability Justice principle note to the canvas. Let’s make sure our "human-first phase" allows voice and tactile ideation, not just traditional pencil sketching.',
    null,
    null,
    null,
    daysAgo(6)
  );
  insertSMsg.run(
    'smsg_ai_3',
    'sbox_ai_agency',
    'usr_zoya',
    'ai_prompt',
    'Compare how solo originality, assistive interdependence, and craft lineage each define creative agency in 3 concise bullet points for our studio charter.',
    'builtin_gemini',
    'gemini-4-hydrogen',
    'usr_zoya',
    daysAgo(5)
  );
  insertSMsg.run(
    'smsg_ai_4',
    'sbox_ai_agency',
    null,
    'ai_response',
    `**Three Lenses on Creative Agency:**
- **Divergent Framing (Aanya):** Agency means anchoring your own conceptual problem space before synthetic fluency narrows options.
- **Assistive Interdependence (Kabir):** Agency means owning directional intent even when tools scaffold physical or linguistic translation.
- **Relational Lineage (Zoya):** Agency means stewarding and extending shared cultural vocabularies with visible accountability rather than claiming isolated genius.`,
    'builtin_gemini',
    'gemini-4-hydrogen',
    'usr_zoya',
    daysAgo(5)
  );

  const insertSRes = db.prepare(`
    INSERT INTO shared_resources (id, box_id, added_by, title, url, summary, resource_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSRes.run(
    'sres_ai_1',
    'sbox_ai_agency',
    'usr_aanya',
    'Generative AI Enhances Individual Creativity but Reduces Collective Diversity (Science Advances, 2024)',
    'https://www.science.org/doi/10.1126/sciadv.adn5290',
    'Controlled experiment revealing cohort-level homogenization risk when creators rely on identical prompts.',
    'paper',
    daysAgo(7)
  );
  insertSRes.run(
    'sres_ai_2',
    'sbox_ai_agency',
    'usr_kabir',
    'Design Justice Principles — Accessibility & Co-Creation',
    'https://designjustice.org/read-the-principles',
    'Foundational framework centering marginalized makers as active co-authors rather than passive users.',
    'article',
    daysAgo(6)
  );
  insertSRes.run(
    'sres_ai_3',
    'sbox_ai_agency',
    'usr_arjun',
    'C2PA Open Content Provenance Specification',
    'https://c2pa.org/specifications/',
    'Technical standard for documenting creative edits and human-AI authorship lineage.',
    'reference',
    daysAgo(5)
  );

  db.prepare(`
    INSERT INTO shared_pinned_notes (id, box_id, author_id, title, content, source_message_id, created_at)
    VALUES (?, 'sbox_ai_agency', ?, ?, ?, ?, ?)
  `).run(
    'spn_ai_1',
    'usr_marie',
    'Reframed Group Thesis (Stage 05)',
    'Under what conditions can students use generative AI while retaining creative agency and originality? Key conditions: human-first framing across accessible modalities, contrasting peer critique, and transparent provenance.',
    'smsg_ai_4',
    daysAgo(4)
  );

  // Whiteboard nodes for Creative Agency Lab
  const insertWb = db.prepare(`
    INSERT INTO whiteboard_elements (id, box_id, kind, x, y, width, height, title, text, color, meta_json, points_json, author_id, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertWb.run(
    'wb_ai_1',
    'sbox_ai_agency',
    'card',
    60,
    60,
    255,
    145,
    'Aanya · Fixation Risk',
    'Early synthetic outputs pull studio cohorts toward identical metaphors unless human divergence comes first.',
    '#FFF1EB',
    JSON.stringify({ authorName: 'Aanya Mehta', tag: 'Independence' }),
    '[]',
    'usr_aanya',
    'usr_aanya',
    daysAgo(6)
  );
  insertWb.run(
    'wb_ai_2',
    'sbox_ai_agency',
    'card',
    380,
    60,
    255,
    145,
    'Kabir · Assistive Access',
    'For neurodivergent & disabled makers, AI scaffolding lowers expression barriers so original voice reaches critique.',
    '#E8F7F4',
    JSON.stringify({ authorName: 'Kabir Rao', tag: 'Accessibility' }),
    '[]',
    'usr_kabir',
    'usr_kabir',
    daysAgo(6)
  );
  insertWb.run(
    'wb_ai_3',
    'sbox_ai_agency',
    'card',
    700,
    60,
    255,
    145,
    'Zoya · Craft Lineage',
    'Artisan traditions show originality is relational stewardship inside a living community grammar—not solitary invention.',
    '#FEF6E4',
    JSON.stringify({ authorName: 'Zoya Khan', tag: 'Cultural Craft' }),
    '[]',
    'usr_zoya',
    'usr_zoya',
    daysAgo(5)
  );
  insertWb.run(
    'wb_ai_4',
    'sbox_ai_agency',
    'ai_snippet',
    210,
    275,
    360,
    150,
    'Reframed Group Question (Stage 05)',
    'Under what conditions can students use generative AI while retaining creative agency and originality?',
    '#F1EEFF',
    JSON.stringify({ authorName: 'Group Synthesis', tag: 'Evolution Pivot' }),
    '[]',
    'usr_marie',
    'usr_marie',
    daysAgo(4)
  );
  insertWb.run(
    'wb_ai_5',
    'sbox_ai_agency',
    'sticky',
    635,
    285,
    220,
    130,
    'Next Studio Test',
    'Pilot the inclusive two-phase sprint + provenance reflection cards next Thursday.',
    '#FFFBEB',
    JSON.stringify({ authorName: 'Nisha & Aksh' }),
    '[]',
    'usr_kunal',
    'usr_kunal',
    daysAgo(3)
  );

  // 2nd Shared Box in DES-415: Multilingual & Inclusive AI Critique Studio
  db.prepare(`
    INSERT INTO shared_boxes (id, course_id, source_post_id, name, purpose, created_by, created_at, updated_at)
    VALUES (?, 'course_ai_creativity', 'post_ai_6', ?, ?, 'usr_meera', ?, ?)
  `).run(
    'sbox_multilingual_audit',
    'Multilingual & Community Consent Studio',
    'Co-designing bilingual prompt libraries, bias audit checklists, and community heritage consent protocols.',
    daysAgo(6),
    hoursAgo(8)
  );
  insertBoxMember.run('sbox_multilingual_audit', 'usr_meera', 'owner', 'active', daysAgo(6));
  insertBoxMember.run('sbox_multilingual_audit', 'usr_isha', 'member', 'active', daysAgo(6));
  insertBoxMember.run('sbox_multilingual_audit', 'usr_farah', 'member', 'active', daysAgo(5));
  insertBoxMember.run('sbox_multilingual_audit', 'usr_tara', 'member', 'active', daysAgo(5));
  insertBoxMember.run('sbox_multilingual_audit', 'usr_marie', 'member', 'active', daysAgo(4));

  insertSMsg.run(
    'smsg_ml_1',
    'sbox_multilingual_audit',
    'usr_meera',
    'human',
    'Collected 14 regional architectural terms (thinnai, jharokha, aangan, chawk) to test across multiple AI models alongside Isha’s bias checklist.',
    null,
    null,
    null,
    daysAgo(4)
  );
  insertSRes.run(
    'sres_ml_1',
    'sbox_multilingual_audit',
    'usr_farah',
    'CARE Principles for Community Data Governance',
    'https://www.gida-global.org/care',
    'Framework for ethical co-curation and local stewardship.',
    'article',
    daysAgo(4)
  );
  insertWb.run(
    'wb_ml_1',
    'sbox_multilingual_audit',
    'card',
    90,
    80,
    270,
    140,
    'Meera · Vernacular Glossary',
    'Preserve non-English spatial idioms by anchoring cultural definitions before synthesis.',
    '#FDF2F8',
    JSON.stringify({ authorName: 'Meera Iyer', tag: 'Language' }),
    '[]',
    'usr_meera',
    'usr_meera',
    daysAgo(4)
  );
  insertWb.run(
    'wb_ml_2',
    'sbox_multilingual_audit',
    'card',
    420,
    80,
    270,
    140,
    'Isha · 5-Min Bias Audit',
    'Compare localized vs. generic prompts and pair synthetic imagery with real-world precedents.',
    '#F5F3FF',
    JSON.stringify({ authorName: 'Isha Kapoor', tag: 'Audit' }),
    '[]',
    'usr_isha',
    'usr_isha',
    daysAgo(4)
  );

  // =========================================================================
  // IDEA EVOLUTION PROJECTS & MILESTONES (6-STAGE LIVING TIMELINE!)
  // =========================================================================
  db.prepare(`
    INSERT INTO evolution_projects
    (id, course_id, shared_box_id, title, subtitle, original_question, current_question, original_summary, current_summary, remaining_questions_json, next_steps_json, ai_synthesis, is_sample, created_by, created_at, updated_at)
    VALUES (?, 'course_ai_creativity', 'sbox_ai_agency', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'usr_aanya', ?, ?)
  `).run(
    'evol_ai_creativity',
    'Can generative AI support creativity without weakening creative independence?',
    'A living intellectual history tracing how six classmates reframed a binary question about AI originality into an inclusive, culturally grounded studio framework.',
    'Does using generative AI reduce creative originality among university students?',
    'Under what conditions can students use generative AI while retaining creative agency and originality?',
    'Initially framed as a straightforward concern that early AI prompting causes student ideas to converge and lose personal originality.',
    'The seminar now understands creative agency as conditional and relational: generative AI supports originality when human framing leads across accessible modalities, cultural lineages are respected with consent, and peer critique surfaces productive disagreement.',
    JSON.stringify([
      'How do we evaluate process provenance fairly without turning studio reflection into surveillance?',
      'Which foundational manual craft habits must remain non-automated in first-year studio curricula?',
      'How can multilingual glossaries prevent cultural flattening when students prompt across non-English design traditions?',
    ]),
    JSON.stringify([
      'Pilot the inclusive two-phase studio protocol (human-first framing across sketch/voice/tactile media, followed by Socratic AI critique) in Week 8.',
      'Co-publish the 1-page Creative Provenance & Community Consent Card with Farah Ali and Arjun Sen.',
      'Compare concept diversity across two cohorts using multi-provider model comparisons led by Tara Bose.',
    ]),
    'Across six documented turning points, the group moved from Aanya Mehta’s initial hypothesis about early-stage design fixation [Stage 01] toward a richer conditional framework. Kabir Rao introduced disability-centered assistive evidence showing AI can expand agency [Stage 02], Zoya Khan broadened originality beyond Western solo authorship through artisan lineages [Stage 03], and an open debate with Arjun Sen and Rohan Das surfaced real tension around tacit craft labour [Stage 04]. Synthesizing these threads, Kunal Shah and Aksh reframed the central question around concrete studio conditions [Stage 05], now being piloted with Nisha Thomas and Farah Ali’s assessment and consent protocols [Stage 06].',
    daysAgo(14),
    daysAgo(1)
  );

  const insertMilestone = db.prepare(`
    INSERT INTO evolution_milestones
    (id, project_id, stage_number, stage_label, title, event_date, contributor_id, what_happened, perspective_introduced, how_it_changed, viewpoints_json, linked_post_id, linked_resource_title, linked_resource_url, diagram_kind, is_sample, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  insertMilestone.run(
    'ms_ai_1',
    'evol_ai_creativity',
    1,
    'Stage 01',
    'Initial exploration',
    daysAgo(14),
    'usr_aanya',
    'Aanya Mehta published her first studio observation after noticing students who prompted AI before sketching converged on nearly identical visual concepts.',
    'Original question: "Does using generative AI reduce creative originality among university students?" Assumed originality is primarily threatened by premature synthetic fluency.',
    'Established the anchor inquiry for the seminar and surfaced empirical literature on cohort-level homogenization.',
    '[]',
    'post_ai_1',
    'Doshi & Hauser (2024) — Generative AI & Collective Homogenization',
    'https://www.science.org/doi/10.1126/sciadv.adn5290',
    'spark',
    daysAgo(14)
  );

  insertMilestone.run(
    'ms_ai_2',
    'evol_ai_creativity',
    2,
    'Stage 02',
    'A new perspective',
    daysAgo(12),
    'usr_kabir',
    'Kabir Rao responded on Class Canvas with research from assistive technology and inclusive design studios.',
    'Demonstrated that for neurodivergent and physically disabled students, generative AI scaffolding lowers mechanical expression barriers so their original ideas can enter studio critique.',
    'Challenged the unspoken assumption that "unaided solo sketching" is a neutral baseline for every learner, reframing creative independence as supported agency.',
    '[]',
    'post_ai_2',
    'Design Justice Principles — Assistive Co-Creation',
    'https://designjustice.org/read-the-principles',
    'orbit',
    daysAgo(12)
  );

  insertMilestone.run(
    'ms_ai_3',
    'evol_ai_creativity',
    3,
    'Stage 03',
    'A different interpretation',
    daysAgo(10),
    'usr_zoya',
    'Zoya Khan shared field reflections from Kutch and Banarasi handloom weaving communities.',
    'Introduced traditional artisan philosophy where originality is relational stewardship within an inherited cultural grammar—not isolated individual invention.',
    'Expanded the group’s lens beyond conventional Western academic creativity and prompted Farah Ali and Meera Iyer to connect cultural consent and multilingual fidelity.',
    '[]',
    'post_ai_3',
    'Craft, Lineage, and Collective Innovation in South Asian Textiles',
    'https://craftcouncil.example.edu/lineage-and-innovation',
    'weave',
    daysAgo(10)
  );

  insertMilestone.run(
    'ms_ai_4',
    'evol_ai_creativity',
    4,
    'Stage 04',
    'Discussion and disagreement',
    daysAgo(8),
    'usr_arjun',
    'An intense seminar thread unfolded debating whether generative AI acts as a creative collaborator, an assistive tool, or a constraint that erodes junior craft intuition.',
    'Instead of forcing premature consensus, classmates articulated three sharply distinct positions on authorship, creative labour, and studio friction.',
    'Revealed that the real disagreement was not "pro-AI vs. anti-AI", but which types of friction build judgment and which create exclusion.',
    JSON.stringify([
      {
        author: 'Rohan Das',
        stance: 'Constraint on Tacit Craft',
        summary: 'Automating early imperfect iterations risks eroding the embodied manual feedback loops through which novice designers build critical taste.',
      },
      {
        author: 'Arjun Sen',
        stance: 'Auditable Hybrid Tool',
        summary: 'Authorship rests in editorial judgment and rejection; lightweight provenance trails let students own hybrid workflows transparently.',
      },
      {
        author: 'Kabir Rao',
        stance: 'Inclusive Creative Scaffold',
        summary: 'Distinguishing conceptual friction from physical or linguistic barriers lets assistive tools amplify rather than diminish student originality.',
      },
    ]),
    'post_ai_5',
    'The Craftsman — Richard Sennett (Tacit Knowledge)',
    'https://yalebooks.yale.edu/book/9780300151190/the-craftsman/',
    'vectors',
    daysAgo(8)
  );

  insertMilestone.run(
    'ms_ai_5',
    'evol_ai_creativity',
    5,
    'Stage 05',
    'Reframing the original question',
    daysAgo(4),
    'usr_marie',
    'In Shared Box and Class Canvas, Aksh and Kunal Shah synthesized the four threads and proposed moving beyond a binary yes/no framing.',
    'Evolved question: "Under what conditions can students use generative AI while retaining creative agency and originality?"',
    'Unified the cohort around testable studio conditions—human-first framing across accessible modalities, Socratic cross-perspective critique, and visible provenance.',
    '[]',
    'post_ai_13',
    'Creative Agency & Human-AI Co-Creation Conditions',
    'https://saathi.edu/notes/creative-agency-conditions',
    'lens',
    daysAgo(4)
  );

  insertMilestone.run(
    'ms_ai_6',
    'evol_ai_creativity',
    6,
    'Stage 06',
    'Current understanding',
    daysAgo(2),
    'usr_nisha',
    'Aanya Mehta updated her two-phase studio protocol for inclusive modalities while Nisha Thomas and Farah Ali integrated process rubrics and community consent checks.',
    'Current direction: Creativity with AI thrives under deliberate structure—private safe exploration, inclusive human-first framing, multi-model critique, and transparent attribution.',
    'Produced an actionable Week 8 studio pilot shared across the cohort, with open questions tracked for evaluation.',
    '[]',
    'post_ai_17',
    'Productive Friction in AI-Supported Higher Education (CHI Workshop)',
    'https://chi2025.acm.org/',
    'constellation',
    daysAgo(2)
  );

  // Secondary Evolution Project for Narrative Environments
  db.prepare(`
    INSERT INTO evolution_projects
    (id, course_id, shared_box_id, title, subtitle, original_question, current_question, original_summary, current_summary, remaining_questions_json, next_steps_json, ai_synthesis, is_sample, created_by, created_at, updated_at)
    VALUES (?, 'course_narrative', 'sbox_sensory', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'usr_alex', ?, ?)
  `).run(
    'evol_narrative_thresholds',
    'How can quiet architectural thresholds shape visitor memory?',
    'Tracking how Aksh, Alex, Maya, and Alan combined acoustic dampening, lighting pacing, and community oral history.',
    'Can museum exhibitions evoke memory without wall text?',
    'How do calibrated acoustic, material, and luminous thresholds prime visitors for reflective personal and community memory?',
    'Started as a question about stripping didactic labels from gallery walls.',
    'Evolved into a multisensory threshold grammar pairing felt/timber acoustic decompression with low-glare luminance shifts and optional multilingual voice alcoves.',
    JSON.stringify(['How long should an entry decompression corridor be in a small neighborhood gallery?']),
    JSON.stringify(['Build a 1:20 sensory threshold study model in Shared Box.']),
    'Tracing the Narrative Environments cohort shows how Alex Chen’s acoustic findings [Stage 01] combined with Alan Brooks’s lighting choreography [Stage 02] and Maya Patel’s community voice perspective [Stage 03] to form a balanced multisensory threshold hypothesis.',
    daysAgo(6),
    daysAgo(1)
  );

  insertMilestone.run(
    'ms_ne_1',
    'evol_narrative_thresholds',
    1,
    'Stage 01',
    'Acoustic threshold inquiry',
    daysAgo(6),
    'usr_alex',
    'Alex Chen published research on low-volume soundscapes and acoustic dampening at gallery thresholds.',
    'Subtle changes in room tone prime emotional recall more effectively than spoken narration.',
    'Established sound and floor texture as primary non-visual memory triggers.',
    '[]',
    'post_alex_1',
    'Acoustic Territories & Sonic Memory in Exhibitions',
    'https://journals.example.edu/acoustic-territories-exhibitions',
    'spark',
    daysAgo(6)
  );
  insertMilestone.run(
    'ms_ne_2',
    'evol_narrative_thresholds',
    2,
    'Stage 02',
    'Lighting & spatial pacing',
    daysAgo(4),
    'usr_alan',
    'Alan Brooks connected luminance choreography to emotional decompression between bright foyers and reflective rooms.',
    'Lighting transitions pace visitor breathing and attention alongside acoustic shifts.',
    'Broadened the prototype from purely acoustic cues to synchronized light-and-sound thresholds.',
    '[]',
    'post_alan_1',
    '',
    '',
    'orbit',
    daysAgo(4)
  );
  insertMilestone.run(
    'ms_ne_3',
    'evol_narrative_thresholds',
    3,
    'Stage 03',
    'Multilingual community voice',
    daysAgo(2),
    'usr_maya',
    'Maya Patel introduced co-curated neighborhood oral histories to ensure atmospheric spaces stay grounded in lived voices.',
    'Atmospheric restraint works best when paired with opt-in, multilingual neighborhood recordings.',
    'Reframed the group brief to combine quiet thresholds with community-authored listening alcoves.',
    '[]',
    'post_maya_1',
    '',
    '',
    'constellation',
    daysAgo(2)
  );

  // Sample Recognition Badges for DES-415 students
  const insertBadge = db.prepare(`
    INSERT OR IGNORE INTO badges (id, user_id, course_id, badge_type, title, reason, awarded_at)
    VALUES (?, ?, 'course_ai_creativity', ?, ?, ?, ?)
  `);
  insertBadge.run('bdg_aanya_cur', 'usr_aanya', 'curious', 'Curious', 'Sparked the class inquiry on creative independence and iterated her protocol through peer critique.', daysAgo(9));
  insertBadge.run('bdg_kabir_hlp', 'usr_kabir', 'helpful', 'Helpful', 'Broadened studio discussions with inclusive design evidence and assistive co-creation references.', daysAgo(8));
  insertBadge.run('bdg_zoya_cur', 'usr_zoya', 'curious', 'Curious', 'Connected traditional artisan lineages to contemporary questions of originality.', daysAgo(7));
  insertBadge.run('bdg_aksh_cur', 'usr_marie', 'curious', 'Curious', 'Synthesized contrasting classroom viewpoints to reframe the cohort research question.', daysAgo(3));

  // Helpful notification for Aksh about the new populated Idea Landscape & Evolution
  db.prepare(`
    INSERT OR IGNORE INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
    VALUES (?, 'usr_marie', ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    'notif_ai_1',
    'match',
    'Complementary & contrasting perspectives found in AI & Creativity',
    'Kabir Rao (accessibility), Zoya Khan (traditional crafts), and Rohan Das (creative labour) connect directly with your thesis.',
    '/app/landscape',
    'usr_kabir',
    'sug_ai_1',
    hoursAgo(4)
  );
}
