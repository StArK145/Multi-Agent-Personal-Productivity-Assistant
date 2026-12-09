"use client";

import { ExternalLink } from "lucide-react";

const TOKEN_RE =
  /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+|\*\*[^*]+\*\*|`[^`]+`)/g;

function renderInline(text) {
  const parts = text.split(TOKEN_RE);
  return parts.map((part, idx) => {
    if (!part) return null;

    // Markdown link [label](url)
    const mdLink = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (mdLink) {
      return (
        <a
          key={idx}
          href={mdLink[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 break-all font-medium text-[#E85D3F] underline decoration-[#E85D3F]/50 underline-offset-2 hover:text-[#c94529]"
        >
          {mdLink[1]}
          <ExternalLink className="inline h-3 w-3 shrink-0" />
        </a>
      );
    }

    // Bare URL
    if (/^https?:\/\//.test(part)) {
      const cleanedUrl = part.replace(/[.,;!?)]+$/, "");
      const trailing = part.slice(cleanedUrl.length);
      const isGcal = cleanedUrl.includes("google.com/calendar");
      return (
        <span key={idx}>
          <a
            href={cleanedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 break-all font-medium text-[#E85D3F] underline decoration-[#E85D3F]/50 underline-offset-2 hover:text-[#c94529]"
          >
            {isGcal ? "Open in Google Calendar" : cleanedUrl}
            <ExternalLink className="inline h-3 w-3 shrink-0" />
          </a>
          {trailing}
        </span>
      );
    }

    // Bold **text**
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-neutral-900">
          {part.slice(2, -2)}
        </strong>
      );
    }

    // Inline code `text`
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-neutral-100 px-1.5 py-0.5 text-[12px] font-mono text-neutral-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <span key={idx}>{part}</span>;
  });
}

export default function FormattedMessage({ content }) {
  if (!content) return null;

  // Normalize inline bullet separators like " • " onto separate lines
  const normalized = content.replace(/\s+•\s+/g, "\n- ");
  const lines = normalized.split(/\r?\n/);

  const blocks = [];
  let currentList = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (currentList) {
        blocks.push(currentList);
        currentList = null;
      }
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    const numMatch = line.match(/^(\d+[.)])\s+(.*)$/);

    if (bulletMatch) {
      if (!currentList || currentList.type !== "ul") {
        if (currentList) blocks.push(currentList);
        currentList = { type: "ul", items: [] };
      }
      currentList.items.push(bulletMatch[1]);
    } else if (numMatch) {
      if (!currentList || currentList.type !== "ol") {
        if (currentList) blocks.push(currentList);
        currentList = { type: "ol", items: [] };
      }
      currentList.items.push(numMatch[2]);
    } else {
      if (currentList) {
        blocks.push(currentList);
        currentList = null;
      }
      const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
      if (headingMatch) {
        blocks.push({ type: "h", text: headingMatch[1] });
      } else {
        blocks.push({ type: "p", text: line });
      }
    }
  }
  if (currentList) blocks.push(currentList);

  return (
    <div className="space-y-1.5 break-words [overflow-wrap:anywhere] leading-relaxed">
      {blocks.map((block, bIdx) => {
        if (block.type === "h") {
          return (
            <p key={bIdx} className="font-semibold text-neutral-900">
              {renderInline(block.text)}
            </p>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={bIdx} className="list-disc space-y-1 pl-4">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={bIdx} className="list-decimal space-y-1 pl-4">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        return <p key={bIdx}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
