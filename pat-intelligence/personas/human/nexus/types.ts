export type ModelPersonaId =
  | 'gemini-core'
  | 'nexus-homie'
  | 'raidshield-ai'
  | 'deep-researcher'
  | 'creative-synthesizer'
  | 'code-architect'
  | 'socratic-mentor'
  | 'discord-sentinel'
  | 'roast-master'
  | 'crashout-bot'
  | 'chill-mod'
  | 'custom';

export type ReasoningMode = 'fast' | 'thorough' | 'deep-cot';

export interface ModelPersona {
  id: ModelPersonaId;
  name: string;
  tagline: string;
  description: string;
  avatarIcon: string;
  systemPrompt: string;
  defaultTemperature: number;
  defaultTopP: number;
  reasoningMode: ReasoningMode;
  toneSettings: {
    warmth: number; // 0 (clinical) - 100 (warm/friendly)
    technicality: number; // 0 (simple) - 100 (deeply technical)
    verbosity: number; // 0 (concise) - 100 (detailed)
    creativity: number; // 0 (strict factual) - 100 (poetic/creative)
    humor: number; // 0 (serious) - 100 (playful/witty)
  };
}

export interface AISettings {
  activePersonaId: ModelPersonaId;
  customPersona: ModelPersona;
  temperature: number; // 0.0 to 1.5
  topP: number; // 0.1 to 1.0
  topK: number; // 10 to 100
  reasoningMode: ReasoningMode;
  attentionHeads: number; // 1 to 8
  contextWindowTokens: number; // 512 to 8192
  streamingSpeed: 'instant' | 'fast' | 'natural' | 'reflective'; // ms delay per token
  userCustomDirectives: string;
  userName: string;
  discordUserId?: string; // e.g. 1394001641899954368
  // Personal memory (src/ai-engine/memory/): the website's "Save my messages" switch (default on), and — filled by the
  // server per request, never by a client — the person's profile summary and last messages for chat and roasts.
  saveMessages?: boolean;
  // the message they replied to (any author) — bot → SDK → server (2026-10-20, "reply threads")
  replyTo?: { name: string; text: string; isNexus?: boolean };
  personal?: { summary: string | null; recent: string[]; facts?: import('./ai-engine/memory/memoryFacts').MemoryFact[]; followUp?: import('./ai-engine/v2/continuity').FollowUp | null; relation?: import('./ai-engine/v2/relationshipEngine').RelationStats | null; tz?: { offsetMin: number; source: 'said' | 'guess'; at: number } | null };
  isSuperChillUser?: boolean;
  strictRuleAdherence?: boolean;
  roastIntensity?: number; // 0 to 100
  swearEngineEnabled?: boolean;
  swearIntensity?: 'light' | 'moderate' | 'heavy' | 'unhinged';
  language?: 'english' | 'polish' | 'spanish' | 'mixed';
  webSearchEnabled?: boolean;
  webSearchMode?: 'auto' | 'always' | 'disabled';
  webSearchEngine?: 'all' | 'google' | 'duckduckgo' | 'wikipedia';
  // Client-only display preference (never read by the server/model) — whether the 3D portal
  // animation plays once on page load. Lives here anyway rather than a separate storage bucket
  // since AISettings already has the load/save/modal plumbing this needs.
  entryAnimationEnabled?: boolean;
  // Whether generation runs the model's native thinking channel (Gemma 4 / nexus2:4b) so the raw
  // thinking can be shown in the website's reasoning-trace panel. Undefined = on (the website's
  // behavior, unchanged). server.ts sets it false for Discord bot requests: thinking is invisible
  // there, and measured live (2026-09-29) it was the root cause of ~11.5% of all real Discord
  // replies falling back to canned template text (thinking ate the whole token budget ->
  // empty_response), of other replies getting cut off mid-sentence, and of the "casual reply"
  // length cap never actually holding (the cap is on thinking+answer combined, so a short think
  // left the answer ~400 tokens of room instead of ~110).
  showThinking?: boolean;
  // 'v2' = the specialist router (src/ai-engine/v2/), 'v1' = the old single-prompt path. Set by server.ts from the
  // request (test bank) or NEXUS_ROUTER.
  routerVersion?: 'v1' | 'v2';
  // Test-bank request (scripts/eval): never changes Nexus's shared mood and is never learned from.
  evalRun?: boolean;
  unprompted?: boolean; // jumping into a conversation on his own (nobody called him)
  openChecked?: boolean; // open mode: the bot already asked /api/v1/nexus/open-check
  strike?: boolean; // the server switched him off and someone talked to him anyway: he's "on strike" (Casseurt didn't pay him)
  openMode?: boolean; // the server's open mode: he reads the chat and joins in like a member (the bot's /nexus-open)
  // Discord server context from the bot (server name, asker's roles/staff permissions, staff role ladder) — for the
  // helper specialist.
  serverContext?: {
    serverName?: string;
    memberCount?: number | null;
    channel?: string | null;
    askerIsOwner?: boolean;
    askerRoles?: string[];
    askerStaffPermissions?: string[];
    staffRoles?: Array<{ name: string; members?: number | null; permissions?: string[] }>;
    // the channel's last messages (bot: nexusAiService.buildServerContext) — self = the person asking; ago in seconds;
    // replyTo / mentions = who it was aimed at (roomEngine, 2026-10-20)
    room?: Array<{ name: string; text: string; id?: string; isNexus?: boolean; self?: boolean; ago?: number; replyTo?: string; mentions?: string[] }>;
  } | null;
}

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  source: 'google' | 'duckduckgo' | 'wikipedia' | 'tavily' | 'web';
  engine?: string;
  domain?: string;
  score?: number;
}

export interface ThoughtStep {
  id: string;
  type: 'intent' | 'retrieval' | 'web_search' | 'attention' | 'reasoning' | 'synthesis' | 'verification';
  title: string;
  description: string;
  data?: Record<string, any>;
  durationMs?: number;
}

export interface AttentionScore {
  token: string;
  score: number; // 0 to 1
  source: 'prompt' | 'memory' | 'knowledge' | 'system' | 'web_search';
}

export interface MessageTelemetry {
  tokensPrompt: number;
  tokensGenerated: number;
  generationTimeMs: number;
  tokensPerSec: number;
  avgAttentionScore: number;
  topKnowledgeHits: string[];
  reasoningStepsCount: number;
  webSearched?: boolean;
  webSearchQuery?: string;
  webSourcesCount?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  imageUrl?: string;
  imageName?: string;
  thoughtProcess?: ThoughtStep[];
  telemetry?: MessageTelemetry;
  attentionMatrix?: AttentionScore[];
  sources?: any[];
  webSources?: WebSearchResult[];
  isStreaming?: boolean;
  // Set on a synthetic assistant message committed when generation fails outright (network error,
  // aborted fetch, server error) — before this existed, a failed generation just made the typing
  // indicator vanish with zero trace in the transcript, so a failed request looked identical to
  // the app silently ignoring you. Rendered with distinct (red-tinted) styling in ChatView.
  isError?: boolean;
  // Wave 8: speaker-aware channel "brain". Before this, a multi-speaker Discord channel's history
  // reached the engine as undifferentiated text — the bot side worked around having no real author
  // field by string-prefixing "Username: " directly into `content`, which the engine could only
  // partially pattern-match back out, not reason about structurally. Both optional and additive —
  // every existing caller/history array that doesn't set these (the website's own single-user
  // session history, older stored conversations) keeps working exactly as before; only the
  // Discord bot's channel-history buffer populates them now.
  authorId?: string;
  username?: string;
  // Set only on the assistant's own recorded reply — which user's question this specific reply
  // was actually answering. Needed because this server processes requests through a shared queue
  // (can take up to 45s per task), so in a busy channel other users' messages routinely land
  // between a user's question and the bot's eventual reply to it — positional adjacency in the
  // raw history can't reliably tell who a reply was actually for, but the bot always knows at the
  // moment it logs its own reply (it just answered that exact question).
  replyToAuthorId?: string;
}

export interface KnowledgeItem {
  id: string;
  title: string;
  category:
    | 'Physics'
    | 'Chemistry'
    | 'Biology'
    | 'Astronomy'
    | 'Mathematics'
    | 'Computer Science'
    | 'History'
    | 'Geography'
    | 'Philosophy'
    | 'Economics'
    | 'Psychology'
    | 'Technology'
    | 'Football'
    | 'Daily Life'
    | 'Discord'
    | 'Nutrition'
    | 'Mental Health'
    | 'Personal Finance'
    | 'Fitness'
    | 'Programming'
    | 'Health & Medicine'
    | 'Environment'
    | 'Cooking'
    | 'World Geography'
    | 'Entertainment'
    | 'core'
    | 'science'
    | 'ai-tech'
    | 'coding'
    | 'philosophy'
    | 'culture'
    | 'gaming'
    | 'tech'
    | 'music'
    | 'automotive'
    | 'everyday-science'
    | 'everyday-mechanics'
    | 'practical-skills'
    | 'earth-science'
    | 'human-biology'
    | 'neuroscience'
    | 'genetics'
    | 'physics'
    | 'chemistry'
    | 'networking'
    | 'hardware'
    | 'security'
    | 'history'
    | 'geography'
    | 'economics'
    | 'custom-user'
    | 'user-memory'
    | string;
  keywords: string[];
  content: string;
  embeddingVector?: number[];
  createdAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  titleIsCustom: boolean; // true once the user manually renames it, so auto-titling never overwrites it again
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface UserMemory {
  id: string;
  key: string;
  fact: string;
  confidence: number;
  timestamp: number;
}
