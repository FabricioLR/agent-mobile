import { describe, expect, test } from "bun:test";

import { createSseParser } from "./sse";
import { normalizeServerUrl } from "./url";

describe("reply stream", () => {
  test("events split across pieces arrive whole and in order", () => {
    const seen: [string, string][] = [];
    const feed = createSseParser((event, data) => seen.push([event, data]));
    feed('event: token\ndata: {"content": "Hel');
    feed('lo! "}\n\n: keep-alive\n\nevent: done\r\ndata: {"message_id": "1"}\r\n\r\n');
    expect(seen).toEqual([
      ["token", '{"content": "Hello! "}'],
      ["done", '{"message_id": "1"}'],
    ]);
  });

  test("an unfinished event waits for its end", () => {
    const seen: string[] = [];
    const feed = createSseParser((event) => seen.push(event));
    feed("event: token\ndata: {}\n");
    expect(seen).toEqual([]);
    feed("\n");
    expect(seen).toEqual(["token"]);
  });
});

describe("agent address", () => {
  test("a public name gets https and loses pasted paths", () => {
    expect(normalizeServerUrl(" agent.example.com/docs ")).toBe("https://agent.example.com");
    expect(normalizeServerUrl("https://agent.example.com/api/health")).toBe("https://agent.example.com");
  });
  test("a home-network address gets http and keeps its port", () => {
    expect(normalizeServerUrl("192.168.1.20:8000/")).toBe("http://192.168.1.20:8000");
    expect(normalizeServerUrl("localhost:8000")).toBe("http://localhost:8000");
  });
  test("nothing typed is no address", () => {
    expect(normalizeServerUrl("   ")).toBeNull();
    expect(normalizeServerUrl("ftp://x")).toBeNull();
  });
});
