import type { ReactNode } from "react";

/**
 * Safe Markdown for article bodies (Phase 8E, D-081; PHASE_8_PLAN §6).
 *
 * The source is turned into React elements, never into an HTML string, so
 * raw HTML in the text is shown as text and can never run. Supported:
 * headings (# and ## become h2, ### h3, #### h4; the page title is the only
 * h1), paragraphs, bullet and numbered lists, block quotes, fenced code,
 * horizontal rules, **bold**, *italic*, `code` and [links](...).
 *
 * Links: only https addresses and paths on this site ("/..."). Anything else
 * (javascript:, data:, http:, protocol-relative "//") is shown as plain text.
 * External links get rel="nofollow noopener noreferrer". Images are not
 * supported in the body (articles use a media-library featured image);
 * ![alt](...) is shown as its alt text.
 */

type Block =
  | { t: "h"; level: 2 | 3 | 4; text: string }
  | { t: "p"; text: string }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "quote"; text: string }
  | { t: "code"; text: string }
  | { t: "hr" };

export function parseBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const isBlank = (l: string) => l.trim() === "";
  const startsBlock = (l: string) => /^(#{1,6}\s|```|>|\s*[-*+]\s+|\s*\d{1,3}[.)]\s+|\s*(?:-{3,}|\*{3,}|_{3,})\s*$)/.test(l);
  while (i < lines.length) {
    const line = lines[i]!;
    if (isBlank(line)) {
      i++;
      continue;
    }
    const fence = /^```/.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i]!)) body.push(lines[i++]!);
      i++; // closing fence (or end of text)
      blocks.push({ t: "code", text: body.join("\n") });
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      const n = h[1]!.length;
      blocks.push({ t: "h", level: n <= 2 ? 2 : n === 3 ? 3 : 4, text: h[2]! });
      i++;
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ t: "hr" });
      i++;
      continue;
    }
    if (/^>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^>/.test(lines[i]!)) body.push(lines[i++]!.replace(/^>\s?/, ""));
      blocks.push({ t: "quote", text: body.join(" ") });
      continue;
    }
    const listKind = /^\s*[-*+]\s+/.test(line) ? "ul" : /^\s*\d{1,3}[.)]\s+/.test(line) ? "ol" : null;
    if (listKind) {
      const marker = listKind === "ul" ? /^\s*[-*+]\s+/ : /^\s*\d{1,3}[.)]\s+/;
      const items: string[] = [];
      while (i < lines.length && !isBlank(lines[i]!)) {
        const l = lines[i]!;
        if (marker.test(l)) items.push(l.replace(marker, ""));
        else if (startsBlock(l)) break;
        else if (items.length) items[items.length - 1] += ` ${l.trim()}`;
        i++;
      }
      blocks.push({ t: listKind, items });
      continue;
    }
    const body: string[] = [];
    while (i < lines.length && !isBlank(lines[i]!) && !(body.length && startsBlock(lines[i]!))) body.push(lines[i++]!.trim());
    blocks.push({ t: "p", text: body.join(" ") });
  }
  return blocks;
}

/** A link target the body may use, or null (then the link is shown as text). */
export function safeHref(raw: string): { href: string; external: boolean } | null {
  const href = raw.trim();
  if (/^\/(?!\/)[A-Za-z0-9\-._~/?#=&%+]*$/.test(href)) return { href, external: false };
  try {
    const u = new URL(href);
    if (u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".")) return { href: u.toString(), external: true };
  } catch {
    // not a URL
  }
  return null;
}

// Link targets may hold one level of balanced parentheses (e.g. a Wikipedia address), so no ")" is left over.
const INLINE = /(`[^`]+`)|(!?\[[^\]]*\]\((?:[^()\s]|\([^()\s]*\))*\))|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)/;

export function renderInline(text: string, key = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    const tok = m[0];
    const k = `${key}-${n++}`;
    if (m[1]) out.push(<code key={k}>{tok.slice(1, -1)}</code>);
    else if (m[2]) {
      const lm = /^(!?)\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))*)\)$/.exec(tok)!;
      const label = lm[2]!;
      const target = lm[1] ? null : safeHref(lm[3]!);
      if (!target) out.push(label);
      else
        out.push(
          // Vertical padding gives a 24px target without changing the line layout (WCAG 2.5.8).
          <a key={k} href={target.href} className="py-1" {...(target.external ? { rel: "nofollow noopener noreferrer" } : {})}>
            {renderInline(label, k)}
          </a>,
        );
    } else if (m[3]) out.push(<strong key={k}>{renderInline(tok.slice(2, -2), k)}</strong>);
    else out.push(<em key={k}>{renderInline(tok.slice(1, -1), k)}</em>);
    rest = rest.slice(m.index + tok.length);
  }
  return out;
}

export function Markdown({ source }: { source: string }) {
  return (
    <>
      {parseBlocks(source).map((b, i) => {
        const k = `b${i}`;
        switch (b.t) {
          case "h": {
            const H = `h${b.level}` as "h2" | "h3" | "h4";
            return <H key={k}>{renderInline(b.text, k)}</H>;
          }
          case "p":
            return <p key={k}>{renderInline(b.text, k)}</p>;
          case "ul":
          case "ol": {
            const L = b.t;
            return (
              <L key={k}>
                {b.items.map((it, j) => (
                  // Items have no identity beyond their position in the text.
                  // eslint-disable-next-line @eslint-react/no-array-index-key
                  <li key={j}>{renderInline(it, `${k}-${j}`)}</li>
                ))}
              </L>
            );
          }
          case "quote":
            return <blockquote key={k}>{renderInline(b.text, k)}</blockquote>;
          case "code":
            return (
              <pre key={k}>
                <code>{b.text}</code>
              </pre>
            );
          case "hr":
            return <hr key={k} />;
        }
      })}
    </>
  );
}

/** Plain text of a Markdown source (for word counts and fallbacks). */
export function markdownText(src: string): string {
  return parseBlocks(src)
    .map((b) => ("items" in b ? b.items.join(" ") : "text" in b ? b.text : ""))
    .join(" ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
