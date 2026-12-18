// Shapes the agent server sends and accepts, as its API documentation defines them.

export interface ServiceStatus {
  ok: boolean;
  detail: string;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  agent_name: string;
  llm_provider: string;
  llm_model: string;
  embedding_provider: string;
  embedding_model: string;
  timezone: string;
  services: Record<string, ServiceStatus>;
}

export interface ToolCallTrace {
  id: string;
  name: string;
  args?: Record<string, unknown>;
  output?: string | null;
  status: string;
}

export interface MessageOut {
  id: string;
  conversation_id: string;
  role: string;
  content: string;
  tool_calls?: ToolCallTrace[] | null;
  created_at: string;
}

export interface ConversationOut {
  id: string;
  title: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetailOut extends ConversationOut {
  messages: MessageOut[];
}

export interface NotificationOut {
  id: string;
  kind: string;
  title: string;
  body: string;
  conversation_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface ArtifactOut {
  id: string;
  conversation_id: string | null;
  kind: string;
  filename: string;
  relative_path: string;
  mime_type: string;
  size_bytes: number;
  prompt: string | null;
  model: string | null;
  url: string;
  download_url: string;
  created_at: string;
}

export type MemoryCategory = "profile" | "preference" | "fact" | "project" | "person";

export interface MemoryOut {
  id: string;
  category: string;
  key: string | null;
  content: string;
  importance: number;
  source: string;
  source_conversation_id: string | null;
  has_embedding: boolean;
  created_at: string;
  updated_at: string;
}
export interface MemoryCreate {
  category?: MemoryCategory;
  key?: string | null;
  content: string;
  importance?: number;
}
export type MemoryUpdate = Partial<{
  category: MemoryCategory | null;
  key: string | null;
  content: string | null;
  importance: number | null;
}>;

export interface NoteOut {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  created_at: string;
  updated_at: string;
}
export interface NoteCreate {
  title: string;
  content?: string;
  tags?: string[];
  pinned?: boolean;
}
export type NoteUpdate = Partial<{
  title: string | null;
  content: string | null;
  tags: string[] | null;
  pinned: boolean | null;
}>;

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

export interface TaskOut {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  due_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}
export interface TaskCreate {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  due_at?: string | null;
}
export type TaskUpdate = Partial<{
  title: string | null;
  description: string | null;
  status: TaskStatus | null;
  priority: TaskPriority | null;
  due_at: string | null;
}>;

export type ReminderStatus = "pending" | "fired" | "dismissed" | "cancelled";

export interface ReminderOut {
  id: string;
  title: string;
  message: string;
  remind_at: string;
  status: string;
  task_id: string | null;
  fired_at: string | null;
  created_at: string;
}
export interface ReminderCreate {
  title: string;
  message?: string;
  remind_at: string;
  task_id?: string | null;
}
export type ReminderUpdate = Partial<{
  title: string | null;
  message: string | null;
  remind_at: string | null;
  status: ReminderStatus | null;
  task_id: string | null;
}>;

export interface ScheduleOut {
  id: string;
  name: string;
  prompt: string;
  cron_expr: string;
  timezone: string;
  enabled: boolean;
  next_run_at: string | null;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}
export interface ScheduleCreate {
  name: string;
  prompt: string;
  cron_expr: string;
  timezone?: string | null;
  enabled?: boolean;
}
export type ScheduleUpdate = Partial<{
  name: string | null;
  prompt: string | null;
  cron_expr: string | null;
  timezone: string | null;
  enabled: boolean | null;
}>;

export interface ScheduleRunOut {
  id: string;
  job_id: string;
  conversation_id: string | null;
  status: string;
  summary: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
}
