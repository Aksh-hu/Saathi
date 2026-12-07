export interface User {
  id: string;
  student_id: string;
  display_name: string;
  email: string | null;
  role: 'student' | 'staff';
  university_id: string | null;
  bio: string;
  avatar_color: string;
  interests: string[];
  theme: 'light' | 'dark';
  training_opt_in: boolean;
  onboarding_completed: boolean;
  created_at?: string;
}

export interface University {
  id: string;
  name: string;
  domain: string;
  location: string;
}

export interface Course {
  id: string;
  university_id: string;
  code: string;
  title: string;
  term: string;
  description: string;
  facilitator_id: string;
  facilitator_name?: string;
  facilitator_student_id?: string;
  facilitator_bio?: string;
  membership_role?: 'student' | 'staff';
  member_count?: number;
  post_count?: number;
}

export interface LearningGoal {
  id: string;
  course_id: string;
  title: string;
  description: string;
  week_label: string;
  created_at: string;
}

export interface CourseAnnouncement {
  id: string;
  course_id: string;
  author_id: string;
  author_name: string;
  title: string;
  body: string;
  created_at: string;
}

export interface PrivateConversation {
  id: string;
  user_id: string;
  course_id: string | null;
  title: string;
  provider: string;
  model: string;
  is_pinned: number | boolean;
  is_archived: number | boolean;
  message_count?: number;
  preview?: string;
  last_message?: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
  model?: string;
  is_flagged?: number | boolean;
  flag_reason?: string | null;
  created_at: string;
}

export type MyBoxItemType =
  | 'prompt'
  | 'response'
  | 'note'
  | 'context'
  | 'question'
  | 'resource'
  | 'reference';

export interface MyBoxItem {
  id: string;
  user_id: string;
  course_id: string | null;
  type: MyBoxItemType;
  title: string;
  content: string;
  source_conversation_id: string | null;
  tags: string[];
  url: string;
  is_favourite: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResourceLink {
  title: string;
  url: string;
}

export interface CoursePost {
  id: string;
  course_id: string;
  author_id: string;
  author_name: string;
  author_student_id: string;
  author_avatar_color: string;
  course_title?: string;
  post_type: string;
  title: string;
  research_question?: string;
  cluster_id?: string | null;
  content: string;
  excerpt_prompt: string;
  excerpt_response: string;
  learning_goal_id: string | null;
  learning_goal_title?: string | null;
  resources: ResourceLink[];
  tags: string[];
  visibility: 'course' | 'draft';
  helpful_count: number;
  user_marked_helpful?: boolean;
  comment_count?: number;
  is_sample?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ThreadComment {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_id: string;
  author_name: string;
  author_student_id: string;
  author_avatar_color: string;
  content: string;
  mentions: string[];
  resources: ResourceLink[];
  helpful_count: number;
  user_marked_helpful: boolean;
  created_at: string;
  updated_at: string;
}

export interface MatchingSuggestion {
  id: string;
  user_id: string;
  course_id: string;
  source_post_id: string;
  matched_post_id: string;
  matched_user_id: string;
  score: number;
  shared_tags: string[];
  explanation: string;
  relation_type?: 'shared' | 'complementary' | 'contrasting';
  difference_note?: string;
  status: string;
  created_at: string;
  matched_user_name: string;
  matched_student_id: string;
  matched_avatar_color: string;
  matched_post_title: string;
  course_title: string;
}

export interface SharedBoxSummary {
  id: string;
  course_id: string;
  source_post_id: string | null;
  name: string;
  purpose: string;
  created_by: string;
  course_title: string;
  course_code?: string;
  member_role?: string;
  member_status?: string;
  participant_count?: number;
  board_item_count?: number;
  created_at: string;
  updated_at: string;
}

export interface SharedMessage {
  id: string;
  box_id: string;
  sender_id: string | null;
  sender_name?: string;
  sender_student_id?: string;
  sender_color?: string;
  kind: 'human' | 'ai_prompt' | 'ai_response' | 'system';
  content: string;
  provider?: string | null;
  model?: string | null;
  triggered_by_user_id?: string | null;
  triggered_by_name?: string | null;
  created_at: string;
}

export interface SharedResource {
  id: string;
  box_id: string;
  added_by: string;
  added_by_name: string;
  added_by_student_id: string;
  title: string;
  url: string;
  summary: string;
  resource_type: string;
  created_at: string;
}

export interface PinnedNote {
  id: string;
  box_id: string;
  author_id: string;
  author_name: string;
  title: string;
  content: string;
  source_message_id: string | null;
  created_at: string;
}

export interface WhiteboardElement {
  id: string;
  box_id?: string;
  kind: 'sticky' | 'card' | 'ai_snippet' | 'resource' | 'frame' | 'arrow' | 'path';
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  text: string;
  color: string;
  meta?: Record<string, any>;
  points?: number[];
  updated_by?: string;
  updated_at?: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  type: 'reply' | 'mention' | 'match' | 'shared_box_invite' | 'course_activity' | 'badge' | 'announcement';
  title: string;
  body: string;
  link_url: string;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_color?: string | null;
  related_id?: string;
  is_read: boolean;
  created_at: string;
}

export interface BadgeItem {
  id: string;
  user_id: string;
  course_id: string;
  course_title?: string;
  badge_type: 'curious' | 'helpful';
  title: string;
  reason: string;
  awarded_at: string;
}

export interface ProviderModelItem {
  id: string;
  label: string;
  description: string;
}

export interface ProviderConnection {
  id: string;
  provider: string;
  label: string;
  storage_mode: 'vault' | 'session';
  base_url: string;
  selected_model: string;
  available_models: ProviderModelItem[];
  status: string;
  last_tested_at: string | null;
}

export interface AIModelPreferences {
  favourite_provider: string;
  favourite_model: string;
  default_myspace_provider: string;
  default_myspace_model: string;
  default_sharedbox_provider: string;
  default_sharedbox_model: string;
}

export interface ResearchCluster {
  id: string;
  course_id: string;
  name: string;
  short_label: string;
  description: string;
  color: string;
  order_index: number;
}

export interface LandscapeStudent {
  id: string;
  student_id: string;
  display_name: string;
  bio: string;
  avatar_color: string;
  interests: string[];
  post_count?: number;
  is_sample?: boolean;
}

export interface LandscapeNode {
  id: string;
  course_id: string;
  cluster_id: string;
  post_type: string;
  title: string;
  research_question: string;
  content: string;
  tags: string[];
  learning_goal_title: string | null;
  helpful_count: number;
  comment_count: number;
  connection_count: number;
  is_sample: boolean;
  created_at: string;
  author: LandscapeStudent;
}

export interface LandscapeEdge {
  id: string;
  course_id: string;
  source_post_id: string;
  target_post_id: string;
  relation_type: 'shared' | 'complementary' | 'contrasting';
  strength: number;
  summary: string;
  difference_note: string;
  created_at: string;
}

export interface EvolutionViewpoint {
  author: string;
  stance: string;
  summary: string;
}

export interface EvolutionMilestone {
  id: string;
  project_id: string;
  stage_number: number;
  stage_label: string;
  title: string;
  event_date: string;
  contributor_id: string | null;
  contributor_name: string | null;
  contributor_student_id: string | null;
  contributor_color: string | null;
  what_happened: string;
  perspective_introduced: string;
  how_it_changed: string;
  viewpoints: EvolutionViewpoint[];
  linked_post_id: string | null;
  linked_post_title?: string | null;
  linked_post_course_id?: string | null;
  linked_resource_title: string;
  linked_resource_url: string;
  diagram_kind: 'spark' | 'orbit' | 'weave' | 'vectors' | 'lens' | 'constellation';
  is_sample: boolean;
  created_at: string;
}

export interface EvolutionProject {
  id: string;
  course_id: string;
  course_title: string;
  course_code: string;
  shared_box_id: string | null;
  title: string;
  subtitle: string;
  original_question: string;
  current_question: string;
  original_summary: string;
  current_summary: string;
  remaining_questions: string[];
  next_steps: string[];
  ai_synthesis: string;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
  milestones: EvolutionMilestone[];
  availablePosts: Array<{ id: string; title: string; course_id: string; author_name: string }>;
}
