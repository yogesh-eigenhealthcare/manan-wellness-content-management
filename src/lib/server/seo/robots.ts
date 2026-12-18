/** Minimal robots.txt parser (RFC 9309): groups, longest-match Allow/Disallow, * and $ wildcards. */

export interface RobotsGroup {
  agents: string[];
  rules: { allow: boolean; path: string }[];
}

export interface RobotsFile {
  groups: RobotsGroup[];
  sitemaps: string[];
}

export function parseRobots(text: string): RobotsFile {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") {
      if (value) sitemaps.push(value);
    } else if ((key === "allow" || key === "disallow") && current) {
      // "Disallow:" with no path means allow everything.
      if (value || key === "allow") current.rules.push({ allow: key === "allow", path: value });
    }
  }
  return { groups, sitemaps };
}

function ruleMatches(pattern: string, path: string): boolean {
  if (!pattern) return false;
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = body
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${regex}${anchored ? "$" : ""}`).test(path);
}

/** The group that applies to a crawler: its own (by product token) or else "*". */
function groupsFor(robots: RobotsFile, userAgent: string): RobotsGroup[] {
  const ua = userAgent.toLowerCase();
  const specific = robots.groups.filter((g) => g.agents.some((a) => a !== "*" && ua.includes(a)));
  if (specific.length) return specific;
  return robots.groups.filter((g) => g.agents.includes("*"));
}

export function isAllowed(robots: RobotsFile, userAgent: string, path: string): boolean {
  const rules = groupsFor(robots, userAgent).flatMap((g) => g.rules);
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of rules) {
    if (!ruleMatches(rule.path, path)) continue;
    const length = rule.path.length;
    // Longest match wins; on a tie, Allow wins.
    if (!best || length > best.length || (length === best.length && rule.allow)) {
      best = { allow: rule.allow, length };
    }
  }
  return best ? best.allow : true;
}

export interface AiBot {
  token: string;
  owner: string;
  purpose: "search" | "training";
  /** Full user-agent string used for the live fetch test (null = robots check only). */
  userAgent: string | null;
}

/** AI crawlers that matter for being found and cited by AI assistants. */
export const AI_BOTS: AiBot[] = [
  {
    token: "OAI-SearchBot",
    owner: "ChatGPT search",
    purpose: "search",
    userAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  },
  { token: "ChatGPT-User", owner: "ChatGPT (browsing)", purpose: "search", userAgent: null },
  {
    token: "GPTBot",
    owner: "OpenAI (training)",
    purpose: "training",
    userAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.1; +https://openai.com/gptbot",
  },
  {
    token: "PerplexityBot",
    owner: "Perplexity",
    purpose: "search",
    userAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  },
  { token: "Perplexity-User", owner: "Perplexity (browsing)", purpose: "search", userAgent: null },
  {
    token: "Claude-SearchBot",
    owner: "Claude search",
    purpose: "search",
    userAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +Claude-SearchBot@anthropic.com)",
  },
  { token: "Claude-User", owner: "Claude (browsing)", purpose: "search", userAgent: null },
  {
    token: "ClaudeBot",
    owner: "Anthropic (training)",
    purpose: "training",
    userAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  },
  { token: "Google-Extended", owner: "Gemini (training & grounding)", purpose: "training", userAgent: null },
  { token: "Applebot-Extended", owner: "Apple Intelligence", purpose: "training", userAgent: null },
  { token: "Bingbot", owner: "Bing & Copilot", purpose: "search", userAgent: null },
];
