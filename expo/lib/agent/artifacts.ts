import type { ArtifactOut, ToolCallTrace } from "./types";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// The two ways a reply points at a file: its address on the agent, or where the agent stored it.
const BY_ADDRESS = new RegExp(`/api/artifacts/(${UUID})`, "gi");
const BY_PATH = new RegExp(`artifacts/${UUID}/(${UUID})\\.[a-z0-9]+`, "gi");
// A written link or picture whose target is one of those; its label is the first group.
const LINK = new RegExp(`(!?)\\[([^\\]\\n]*)\\]\\([^)\\s]*(?:/api/artifacts/${UUID}|artifacts/${UUID}/${UUID}\\.[a-z0-9]+)[^)\\s]*\\)`, "gi");

/** A file a reply made, as far as the reply itself describes it. */
export interface ArtifactRef {
  id: string;
  mime?: string;
  filename?: string;
  /** Length of a recording, when the step that made it said so. */
  seconds?: number;
  /** What the file was made from, such as the words that were spoken. */
  prompt?: string;
  sizeBytes?: number;
}

export type ArtifactType = "image" | "audio" | "text" | "file";

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|ya?ml|xml|html?|log|py|js|ts|tsx|css|sql|sh|ini|toml|rst|tex)$/i;
const TEXT_MIME = /^(text\/|application\/(json|xml|x-yaml|yaml|x-sh|sql|javascript|x-ndjson|csv|markdown))/i;

/** How a file is shown: as a picture, a player, a page of text, or a file to open elsewhere. */
export function artifactType(mime: string | undefined, filename: string | undefined, kind?: string): ArtifactType {
  const m = (mime ?? "").toLowerCase();
  const name = filename ?? "";
  if (m.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif|bmp|heic)$/i.test(name)) return "image";
  if (m.startsWith("audio/") || /\.(wav|mp3|m4a|aac|ogg|oga|opus|flac)$/i.test(name)) return "audio";
  if (TEXT_MIME.test(m) || TEXT_EXT.test(name)) return "text";
  if (kind === "image" || kind === "audio") return kind;
  if (kind === "text" || kind === "document") return m && !TEXT_MIME.test(m) ? "file" : "text";
  return "file";
}

function fromObject(value: unknown, found: Map<string, ArtifactRef>) {
  if (Array.isArray(value)) return value.forEach((entry) => fromObject(entry, found));
  if (!value || typeof value !== "object") return;
  const o = value as Record<string, unknown>;
  const address = typeof o.url === "string" ? new RegExp(`/api/artifacts/(${UUID})`, "i").exec(o.url)?.[1] : undefined;
  const id = typeof o.artifact_id === "string" ? o.artifact_id : address;
  if (id && new RegExp(`^${UUID}$`, "i").test(id)) {
    found.set(id.toLowerCase(), {
      id: id.toLowerCase(),
      mime: typeof o.mime_type === "string" ? o.mime_type : undefined,
      filename: typeof o.filename === "string" ? o.filename : undefined,
      seconds: typeof o.duration_seconds === "number" ? o.duration_seconds : undefined,
      prompt: typeof o.text === "string" ? o.text : typeof o.prompt === "string" ? o.prompt : undefined,
      sizeBytes: typeof o.size_bytes === "number" ? o.size_bytes : undefined,
    });
  }
  Object.values(o).forEach((entry) => fromObject(entry, found));
}

function fromText(text: string, found: Map<string, ArtifactRef>) {
  for (const pattern of [BY_ADDRESS, BY_PATH]) {
    for (const match of text.matchAll(pattern)) {
      const id = match[1].toLowerCase();
      if (!found.has(id)) found.set(id, { id });
    }
  }
}

/** Every file one reply made or points at, each once, in the order the reply produced them. */
export function findArtifacts(content: string, tools: readonly ToolCallTrace[]): ArtifactRef[] {
  const found = new Map<string, ArtifactRef>();
  for (const tool of tools) {
    if (!tool.output) continue;
    try {
      fromObject(JSON.parse(tool.output), found);
    } catch {
      // Not JSON, or cut short: the addresses in it still count.
    }
    fromText(tool.output, found);
  }
  fromText(content, found);
  return [...found.values()];
}

/**
 * The reply without the written links to its files, which are shown as the files themselves: a picture or a link on
 * a line of its own leaves, a link inside a sentence keeps its words, and a stored path reads as the file's name.
 */
export function withoutArtifactLinks(content: string, names: Record<string, string | undefined> = {}): string {
  return content
    .split("\n")
    .map((line) => {
      const rest = line.replace(LINK, "").trim();
      // Only list marks or punctuation are left: the line was just the link.
      if (rest !== line.trim() && !/[\p{L}\p{N}]/u.test(rest)) return "";
      return line.replace(LINK, (_all, picture: string, label: string) => (picture ? "" : label));
    })
    .join("\n")
    .replace(BY_PATH, (path, id: string) => names[id.toLowerCase()] ?? path)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** What is known about a file: the agent's own record first, then what the reply said. */
export function describeArtifact(ref: ArtifactRef, record: ArtifactOut | undefined): Required<Pick<ArtifactRef, "id">> & ArtifactRef & { type: ArtifactType } {
  const mime = record?.mime_type ?? ref.mime;
  const filename = record?.filename ?? ref.filename;
  return {
    id: ref.id,
    mime,
    filename,
    seconds: ref.seconds,
    prompt: record?.prompt ?? ref.prompt,
    sizeBytes: record?.size_bytes ?? ref.sizeBytes,
    type: artifactType(mime, filename, record?.kind),
  };
}

/** A file size as people read it: "142 KB", "1.4 MB". */
export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A length of time on a player: "0:03", "12:40". */
export function formatSeconds(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
