import { db } from './db.ts';
import { generateId } from './security.ts';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'are', 'was',
  'were', 'will', 'would', 'could', 'should', 'about', 'into', 'over', 'what',
  'when', 'where', 'which', 'how', 'why', 'who', 'their', 'there', 'they',
  'them', 'your', 'our', 'can', 'not', 'but', 'all', 'any', 'some', 'more',
  'most', 'also', 'just', 'like', 'been', 'being', 'using', 'used', 'between',
  'through', 'around', 'ideas', 'project', 'research', 'proposal', 'class',
]);

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const cleaned = raw
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 32);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result.slice(0, 8);
}

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return new Set(words);
}

export interface SuggestionRecord {
  id: string;
  user_id: string;
  course_id: string;
  source_post_id: string;
  matched_post_id: string;
  matched_user_id: string;
  score: number;
  shared_tags: string[];
  explanation: string;
  relation_type: 'shared' | 'complementary' | 'contrasting';
  difference_note: string;
  status: string;
  created_at: string;
  matched_user_name: string;
  matched_student_id: string;
  matched_avatar_color: string;
  matched_post_title: string;
  course_title: string;
}

const CONTRAST_TERMS_A = ['risk', 'reduce', 'erode', 'fixation', 'homogen', 'bias', 'flatten', 'constraint', 'worry', 'limit'];
const CONTRAST_TERMS_B = ['expand', 'unlock', 'assistive', 'empower', 'inclusive', 'scaffold', 'support', 'opportunity', 'agency', 'strengthen'];

/**
 * Class Canvas Matching Algorithm:
 * Operates STRICTLY on eligible published course_posts (visibility = 'course', is_hidden = 0).
 * Never reads private_conversations or unpublished my_box_items.
 * Identifies shared interests, complementary perspectives (across different clusters),
 * and contrasting interpretations so students meet peers outside their immediate bubble.
 */
export function runMatchingForPost(postId: string): SuggestionRecord[] {
  const sourcePost = db
    .prepare(
      `SELECT p.*, c.title as course_title
       FROM course_posts p
       JOIN courses c ON c.id = p.course_id
       WHERE p.id = ? AND p.visibility = 'course' AND p.is_hidden = 0`
    )
    .get(postId) as any;

  if (!sourcePost) return [];

  const sourceTagRows = db.prepare('SELECT tag FROM post_tags WHERE post_id = ?').all(postId) as { tag: string }[];
  const sourceTags = new Set(sourceTagRows.map((r) => r.tag));
  const sourceRaw = `${sourcePost.title} ${sourcePost.research_question || ''} ${sourcePost.content} ${sourcePost.excerpt_prompt || ''}`;
  const sourceLower = sourceRaw.toLowerCase();
  const sourceTokens = tokenize(sourceRaw);

  const sourceHasA = CONTRAST_TERMS_A.some((t) => sourceLower.includes(t));
  const sourceHasB = CONTRAST_TERMS_B.some((t) => sourceLower.includes(t));

  const candidatePosts = db
    .prepare(
      `SELECT p.*, u.display_name as author_name, u.student_id as author_student_id, u.avatar_color as author_avatar_color
       FROM course_posts p
       JOIN users u ON u.id = p.author_id
       WHERE p.course_id = ?
         AND p.author_id != ?
         AND p.visibility = 'course'
         AND p.is_hidden = 0
       ORDER BY p.created_at DESC
       LIMIT 50`
    )
    .all(sourcePost.course_id, sourcePost.author_id) as any[];

  const createdSuggestions: SuggestionRecord[] = [];
  const now = new Date().toISOString();

  for (const cand of candidatePosts) {
    const candTagRows = db.prepare('SELECT tag FROM post_tags WHERE post_id = ?').all(cand.id) as { tag: string }[];
    const candTags = new Set(candTagRows.map((r) => r.tag));
    const sharedTags = [...sourceTags].filter((t) => candTags.has(t));

    const candRaw = `${cand.title} ${cand.research_question || ''} ${cand.content} ${cand.excerpt_prompt || ''}`;
    const candLower = candRaw.toLowerCase();
    const candTokens = tokenize(candRaw);
    const sharedWords = [...sourceTokens].filter((w) => candTokens.has(w));

    const tagUnion = new Set([...sourceTags, ...candTags]).size || 1;
    const tagScore = sharedTags.length / tagUnion;
    const wordScore = Math.min(sharedWords.length / 8, 1);
    const goalBonus = sourcePost.learning_goal_id && sourcePost.learning_goal_id === cand.learning_goal_id ? 0.15 : 0;

    const totalScore = Number((tagScore * 0.52 + wordScore * 0.33 + goalBonus).toFixed(2));

    if (totalScore >= 0.16 || sharedTags.length >= 1 || sharedWords.length >= 3) {
      const exists = db
        .prepare(
          `SELECT id FROM matching_suggestions
           WHERE user_id = ? AND matched_post_id = ? AND status != 'dismissed'`
        )
        .get(sourcePost.author_id, cand.id);
      if (exists) continue;

      const candHasA = CONTRAST_TERMS_A.some((t) => candLower.includes(t));
      const candHasB = CONTRAST_TERMS_B.some((t) => candLower.includes(t));
      const differentCluster =
        Boolean(sourcePost.cluster_id && cand.cluster_id && sourcePost.cluster_id !== cand.cluster_id);

      let relationType: 'shared' | 'complementary' | 'contrasting' = 'shared';
      let differenceNote = '';

      if ((sourceHasA && candHasB && !candHasA) || (sourceHasB && candHasA && !candHasB)) {
        relationType = 'contrasting';
        differenceNote = `${cand.author_name} approaches this theme from an opposing evaluative lens, offering a constructive counterpoint to test your assumptions.`;
      } else if (differentCluster || (sharedTags.length <= 1 && sharedWords.length >= 2)) {
        relationType = 'complementary';
        differenceNote = `${cand.author_name} brings a complementary disciplinary perspective from a different research cluster that could widen your framing.`;
      } else {
        relationType = 'shared';
        differenceNote = `Both posts investigate overlapping questions and share core course themes.`;
      }

      const reasonParts: string[] = [];
      if (sharedTags.length > 0) {
        reasonParts.push(`shared topics (${sharedTags.map((t) => `#${t}`).join(', ')})`);
      }
      if (sharedWords.length > 0) {
        reasonParts.push(`connected inquiry around ${sharedWords.slice(0, 3).join(', ')}`);
      }
      if (goalBonus > 0) {
        reasonParts.push('aligned course learning goal');
      }

      const lensLabel =
        relationType === 'contrasting'
          ? 'a contrasting interpretation'
          : relationType === 'complementary'
            ? 'a complementary perspective'
            : 'a closely related research thread';

      const explanation = `${cand.author_name} offers ${lensLabel} in ${sourcePost.course_title} with ${reasonParts.join(' and ')}.`;
      const sugId = generateId('sug');

      db.prepare(
        `INSERT INTO matching_suggestions
         (id, user_id, course_id, source_post_id, matched_post_id, matched_user_id, score, shared_tags_json, explanation, relation_type, difference_note, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      ).run(
        sugId,
        sourcePost.author_id,
        sourcePost.course_id,
        sourcePost.id,
        cand.id,
        cand.author_id,
        totalScore,
        JSON.stringify(sharedTags),
        explanation,
        relationType,
        differenceNote,
        now
      );

      // Also persist a live connection edge for Idea Landscape (published posts only)
      const connExists = db
        .prepare(
          `SELECT id FROM idea_connections
           WHERE (source_post_id = ? AND target_post_id = ?) OR (source_post_id = ? AND target_post_id = ?)`
        )
        .get(sourcePost.id, cand.id, cand.id, sourcePost.id);
      if (!connExists) {
        db.prepare(
          `INSERT INTO idea_connections
           (id, course_id, source_post_id, target_post_id, relation_type, strength, summary, difference_note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          generateId('conn'),
          sourcePost.course_id,
          sourcePost.id,
          cand.id,
          relationType,
          Math.min(0.95, Math.max(0.55, totalScore + 0.35)),
          explanation,
          differenceNote,
          now
        );
      }

      const notifId = generateId('notif');
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
         VALUES (?, ?, 'match', ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        notifId,
        sourcePost.author_id,
        `${relationType === 'contrasting' ? 'Contrasting' : relationType === 'complementary' ? 'Complementary' : 'Related'} idea: ${cand.author_name}`,
        explanation,
        `/app/courses/${sourcePost.course_id}/posts/${cand.id}`,
        cand.author_id,
        sugId,
        now
      );

      createdSuggestions.push({
        id: sugId,
        user_id: sourcePost.author_id,
        course_id: sourcePost.course_id,
        source_post_id: sourcePost.id,
        matched_post_id: cand.id,
        matched_user_id: cand.author_id,
        score: totalScore,
        shared_tags: sharedTags,
        explanation,
        relation_type: relationType,
        difference_note: differenceNote,
        status: 'pending',
        created_at: now,
        matched_user_name: cand.author_name,
        matched_student_id: cand.author_student_id,
        matched_avatar_color: cand.author_avatar_color,
        matched_post_title: cand.title,
        course_title: sourcePost.course_title,
      });
    }
  }

  return createdSuggestions.sort((a, b) => b.score - a.score).slice(0, 3);
}

/**
 * Extract @mentions matching enrolled course members' student_id or first name
 */
export function extractMentions(courseId: string, content: string): Array<{ id: string; student_id: string; display_name: string }> {
  const members = db
    .prepare(
      `SELECT u.id, u.student_id, u.display_name
       FROM course_memberships cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.course_id = ?`
    )
    .all(courseId) as Array<{ id: string; student_id: string; display_name: string }>;

  const lower = content.toLowerCase();
  const matched: Array<{ id: string; student_id: string; display_name: string }> = [];
  const seen = new Set<string>();

  for (const m of members) {
    const firstName = m.display_name.split(' ')[0].toLowerCase();
    const sid = m.student_id.toLowerCase();
    if (
      (lower.includes(`@${sid}`) || new RegExp(`@${firstName}\\b`, 'i').test(content)) &&
      !seen.has(m.id)
    ) {
      seen.add(m.id);
      matched.push(m);
    }
  }
  return matched;
}

export interface AwardedBadge {
  id: string;
  user_id: string;
  course_id: string;
  badge_type: 'curious' | 'helpful';
  title: string;
  reason: string;
  awarded_at: string;
}

/**
 * Badge Validation & Assignment Engine:
 * Validates real contribution events (no popularity leaderboards).
 * - Curious: Exploring ideas (My Space/My Box) + sharing a tagged post to Class Canvas or initiating peer discussion.
 * - Helpful: Sharing research resources on a classmate's thread, giving substantive peer replies, receiving Helpful recognition, or co-creating a Shared Box.
 */
export function evaluateBadgesForUser(userId: string, courseId: string): AwardedBadge[] {
  const newlyAwarded: AwardedBadge[] = [];
  const now = new Date().toISOString();

  // Check Curious badge
  const hasCurious = db
    .prepare(`SELECT id FROM badges WHERE user_id = ? AND course_id = ? AND badge_type = 'curious'`)
    .get(userId, courseId);

  if (!hasCurious) {
    const publishedPosts = (
      db
        .prepare(`SELECT COUNT(*) as c FROM course_posts WHERE author_id = ? AND course_id = ? AND visibility = 'course'`)
        .get(userId, courseId) as { c: number }
    ).c;

    const myBoxCount = (
      db.prepare(`SELECT COUNT(*) as c FROM my_box_items WHERE user_id = ?`).get(userId) as { c: number }
    ).c;

    const threadActivity = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM comments cm
           JOIN course_posts cp ON cp.id = cm.post_id
           WHERE cm.author_id = ? AND cp.course_id = ?`
        )
        .get(userId, courseId) as { c: number }
    ).c;

    if (publishedPosts >= 1 && (myBoxCount >= 1 || threadActivity >= 1)) {
      const id = generateId('bdg');
      const reason = 'Earned by exploring questions privately, curating research context, and sharing tagged ideas to spark class discovery.';
      db.prepare(
        `INSERT OR IGNORE INTO badges (id, user_id, course_id, badge_type, title, reason, awarded_at)
         VALUES (?, ?, ?, 'curious', 'Curious', ?, ?)`
      ).run(id, userId, courseId, reason, now);

      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
         VALUES (?, ?, 'badge', ?, ?, '/app/profile', ?, ?, 0, ?)`
      ).run(
        generateId('notif'),
        userId,
        'You earned the Curious badge',
        reason,
        userId,
        id,
        now
      );

      newlyAwarded.push({
        id,
        user_id: userId,
        course_id: courseId,
        badge_type: 'curious',
        title: 'Curious',
        reason,
        awarded_at: now,
      });
    }
  }

  // Check Helpful badge
  const hasHelpful = db
    .prepare(`SELECT id FROM badges WHERE user_id = ? AND course_id = ? AND badge_type = 'helpful'`)
    .get(userId, courseId);

  if (!hasHelpful) {
    const peerRepliesWithResources = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM comments cm
           JOIN course_posts cp ON cp.id = cm.post_id
           WHERE cm.author_id = ? AND cp.course_id = ? AND cp.author_id != ?
             AND cm.resources_json != '[]'`
        )
        .get(userId, courseId, userId) as { c: number }
    ).c;

    const helpfulReceived = (
      db
        .prepare(
          `SELECT
             (SELECT COALESCE(SUM(helpful_count), 0) FROM course_posts WHERE author_id = ? AND course_id = ?) +
             (SELECT COALESCE(SUM(cm.helpful_count), 0) FROM comments cm JOIN course_posts cp ON cp.id = cm.post_id WHERE cm.author_id = ? AND cp.course_id = ?) as total`
        )
        .get(userId, courseId, userId, courseId) as { total: number }
    ).total;

    const sharedResourcesAdded = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM shared_resources sr
           JOIN shared_boxes sb ON sb.id = sr.box_id
           WHERE sr.added_by = ? AND sb.course_id = ?`
        )
        .get(userId, courseId) as { c: number }
    ).c;

    if (peerRepliesWithResources >= 1 || helpfulReceived >= 2 || sharedResourcesAdded >= 2) {
      const id = generateId('bdg');
      const reason = 'Earned by supporting classmates with research articles, thoughtful feedback, and collaborative Shared Box resources.';
      db.prepare(
        `INSERT OR IGNORE INTO badges (id, user_id, course_id, badge_type, title, reason, awarded_at)
         VALUES (?, ?, ?, 'helpful', 'Helpful', ?, ?)`
      ).run(id, userId, courseId, reason, now);

      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link_url, actor_id, related_id, is_read, created_at)
         VALUES (?, ?, 'badge', ?, ?, '/app/profile', ?, ?, 0, ?)`
      ).run(
        generateId('notif'),
        userId,
        'You earned the Helpful badge',
        reason,
        userId,
        id,
        now
      );

      newlyAwarded.push({
        id,
        user_id: userId,
        course_id: courseId,
        badge_type: 'helpful',
        title: 'Helpful',
        reason,
        awarded_at: now,
      });
    }
  }

  return newlyAwarded;
}

export function logAudit(
  userId: string | null,
  action: string,
  targetType: string,
  targetId = '',
  meta: Record<string, unknown> = {}
): void {
  db.prepare(
    `INSERT INTO audit_logs (id, user_id, action, target_type, target_id, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(generateId('aud'), userId, action, targetType, targetId, JSON.stringify(meta), new Date().toISOString());
}
