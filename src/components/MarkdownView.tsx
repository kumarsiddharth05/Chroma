import type { ReactNode } from 'react';

/**
 * Renders inline formatting (**bold**, *italic*, `code`) safely using React elements only.
 */
function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-[var(--ink-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const code = token.slice(1, -1);
      const isHex = /^#[0-9a-fA-F]{6}$/.test(code);
      tokens.push(
        <code
          key={key++}
          className="inline-flex items-center gap-1 font-mono-tabular text-[0.875em] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
        >
          {isHex && (
            <span
              className="inline-block w-2.5 h-2.5 rounded-[2px] border border-black/15 shrink-0"
              style={{ backgroundColor: code }}
              aria-hidden="true"
            />
          )}
          {code}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function MarkdownView({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listOrdered = false;
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const Tag = listOrdered ? 'ol' : 'ul';
    blocks.push(
      <Tag
        key={blockKey++}
        className={`my-2.5 space-y-1.5 pl-5 text-[15px] leading-[1.65] text-[var(--ink-secondary)] ${
          listOrdered ? 'list-decimal' : 'list-disc'
        }`}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushList();
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushList();
      blocks.push(
        <h3
          key={blockKey++}
          className="font-display text-base font-medium text-[var(--ink-primary)] mt-4 mb-1.5"
        >
          {renderInline(trimmed.slice(4))}
        </h3>
      );
      continue;
    }

    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      flushList();
      const text = trimmed.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <h2
          key={blockKey++}
          className="font-display text-lg font-medium text-[var(--ink-primary)] mt-4 mb-1.5"
        >
          {renderInline(text)}
        </h2>
      );
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushList();
      blocks.push(
        <blockquote
          key={blockKey++}
          className="my-3 py-2.5 px-4 border border-[var(--border-hairline)] rounded bg-[var(--bg-subtle)] font-display italic text-[15px] text-[var(--ink-primary)]"
        >
          {renderInline(trimmed.slice(2))}
        </blockquote>
      );
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList();
      listOrdered = false;
      listItems.push(bulletMatch[1]);
      continue;
    }

    const numMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (numMatch) {
      if (listItems.length > 0 && !listOrdered) flushList();
      listOrdered = true;
      listItems.push(numMatch[1]);
      continue;
    }

    flushList();
    blocks.push(
      <p
        key={blockKey++}
        className="my-2.5 text-[15px] leading-[1.7] text-[var(--ink-primary)] max-w-[68ch]"
      >
        {renderInline(trimmed)}
      </p>
    );
  }

  flushList();
  return <div>{blocks}</div>;
}
