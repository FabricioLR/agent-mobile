import { describe, expect, test } from "bun:test";

import { artifactType, findArtifacts, formatBytes, formatSeconds, withoutArtifactLinks } from "./artifacts";

const AUDIO = "72f1d68d-b4dd-490a-b26a-3d052ae637bf";
const CHAT = "b22bad57-3e04-4c77-b45c-7724938c5ad8";
const tool = (output: string) => ({ id: "t", name: "text_to_audio", status: "completed", output });

describe("files in a reply", () => {
  test("a recording made by a step is found once, with what the step said about it", () => {
    const output = JSON.stringify({
      artifact_id: AUDIO,
      filename: "voice.wav",
      local_path: `artifacts/${CHAT}/${AUDIO}.wav`,
      mime_type: "audio/wav",
      duration_seconds: 2.97,
      url: `/api/artifacts/${AUDIO}`,
    });
    const content = `Pronto!\n\n[🎵 Ouvir áudio](/api/artifacts/${AUDIO}/download)`;
    expect(findArtifacts(content, [tool(output)])).toEqual([
      { id: AUDIO, mime: "audio/wav", filename: "voice.wav", seconds: 2.97, prompt: undefined, sizeBytes: undefined },
    ]);
  });

  test("a stored path written in the reply points at the file, not at its chat", () => {
    expect(findArtifacts(`Saved to artifacts/${CHAT}/${AUDIO}.wav`, [])).toEqual([{ id: AUDIO }]);
  });

  test("a reply without files has none", () => {
    expect(findArtifacts("Hello", [tool('{"count": 3}')])).toEqual([]);
  });

  test("links to files leave the text; other links stay", () => {
    const content = `Pronto!\n\n[🎵 Ouvir áudio](/api/artifacts/${AUDIO}/download)\n\nSee [docs](https://example.com).`;
    expect(withoutArtifactLinks(content)).toBe("Pronto!\n\nSee [docs](https://example.com).");
    expect(withoutArtifactLinks(`![chart](artifacts/${CHAT}/${AUDIO}.png)`)).toBe("");
  });

  test("a link inside a sentence keeps its words, and a stored path reads as the file's name", () => {
    expect(withoutArtifactLinks(`Saved as a [PDF](/api/artifacts/${AUDIO}/download) for you.`)).toBe("Saved as a PDF for you.");
    expect(withoutArtifactLinks(`Saved at artifacts/${CHAT}/${AUDIO}.wav.`, { [AUDIO]: "voice.wav" })).toBe("Saved at voice.wav.");
  });
});

describe("how a file is shown", () => {
  test("by what it is", () => {
    expect(artifactType("image/png", "a.png")).toBe("image");
    expect(artifactType("audio/wav", "a.wav")).toBe("audio");
    expect(artifactType("text/markdown", "notes.md")).toBe("text");
    expect(artifactType("application/json", "data.json")).toBe("text");
    expect(artifactType("application/pdf", "report.pdf")).toBe("file");
    expect(artifactType(undefined, "report.txt")).toBe("text");
  });
  test("sizes and lengths read plainly", () => {
    expect(formatBytes(142650)).toBe("139 KB");
    expect(formatBytes(900)).toBe("900 B");
    expect(formatSeconds(2.97)).toBe("0:02");
    expect(formatSeconds(125)).toBe("2:05");
  });
});
