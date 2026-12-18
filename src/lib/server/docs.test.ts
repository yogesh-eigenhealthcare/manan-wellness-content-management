import { describe, expect, it } from "vitest";
import { resolveDocLink, sortDocs, type DocMeta } from "@/lib/docs/types";
import { isValidDocSlug, listDocs, parseDoc, readDoc } from "./docs";

describe("isValidDocSlug", () => {
  it("accepts plain and nested slugs", () => {
    expect(isValidDocSlug("welcome")).toBe(true);
    expect(isValidDocSlug("brand/voice-guide")).toBe(true);
  });
  it("rejects traversal and hidden files", () => {
    for (const bad of ["", "../secret", "a/../../b", ".env", "_draft", "a//b", "/etc/passwd", "a/.git"]) {
      expect(isValidDocSlug(bad)).toBe(false);
    }
  });
});

describe("parseDoc", () => {
  it("reads frontmatter", () => {
    const d = parseDoc(
      "brand/voice",
      "---\ntitle: Voice\ndescription: How we write\ndate: 2026-12-01\ntags: [a, b]\n---\n\nBody"
    );
    expect(d).toMatchObject({
      title: "Voice",
      description: "How we write",
      category: "Brand",
      date: "2026-12-01",
      tags: ["a", "b"],
      draft: false,
    });
    expect(d.content.trim()).toBe("Body");
  });
  it("falls back to the first heading, then the file name", () => {
    expect(parseDoc("x", "# Hello there\n\ntext").title).toBe("Hello there");
    expect(parseDoc("posting-rules", "text").title).toBe("Posting rules");
    expect(parseDoc("posting-rules", "text").category).toBe("General");
  });
  it("marks drafts", () => {
    expect(parseDoc("x", "---\ndraft: true\n---\nhi").draft).toBe(true);
  });
});

describe("sortDocs", () => {
  const m = (p: Partial<DocMeta>): DocMeta => ({
    slug: "s", title: "T", description: null, category: "General", date: null, tags: [], ...p,
  });
  const list = [
    m({ title: "Undated" }),
    m({ title: "Old", date: "2026-01-01" }),
    m({ title: "New", date: "2026-12-01" }),
  ];
  it("defaults to newest first, undated last", () => {
    expect(sortDocs(list).map((d) => d.title)).toEqual(["New", "Old", "Undated"]);
  });
  it("supports oldest first and title order", () => {
    expect(sortDocs(list, "oldest").map((d) => d.title)).toEqual(["Old", "New", "Undated"]);
    expect(sortDocs(list, "title-asc").map((d) => d.title)).toEqual(["New", "Old", "Undated"]);
    expect(sortDocs(list, "title-desc").map((d) => d.title)).toEqual(["Undated", "Old", "New"]);
  });
});

describe("resolveDocLink", () => {
  it("maps relative .md links to doc URLs", () => {
    expect(resolveDocLink("brand/voice", "tone.md")).toBe("/docs?doc=brand%2Ftone");
    expect(resolveDocLink("brand/voice", "../welcome.md#start")).toBe("/docs?doc=welcome#start");
  });
  it("leaves other links alone", () => {
    expect(resolveDocLink("a", "https://x.com/a.md")).toBeNull();
    expect(resolveDocLink("a", "#top")).toBeNull();
    expect(resolveDocLink("a", "image.png")).toBeNull();
    expect(resolveDocLink("a", "../../x.md")).toBeNull();
  });
});

describe("listDocs / readDoc", () => {
  it("reads the bundled welcome doc", async () => {
    const docs = await listDocs();
    expect(docs.some((d) => d.slug === "welcome")).toBe(true);
    const doc = await readDoc("welcome");
    expect(doc?.title).toBe("Welcome to Docs");
    expect(await readDoc("../package")).toBeNull();
  });
});
