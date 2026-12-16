import type { ReactNode } from 'react';

type MarkdownTone = 'adaptive' | 'espresso';

function renderInlineFormatting(text: string, tone: MarkdownTone): ReactNode[] {
  // Parse **bold**, *italic*, and `code` safely into React nodes (never raw HTML)
  const nodes: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  const strongClass =
    tone === 'espresso'
      ? 'font-semibold text-[#FFF1E3]'
      : 'font-semibold text-[#60351F] dark:text-[#FFF1E3]';
  const emClass =
    tone === 'espresso'
      ? 'italic text-[#FFF1E3]'
      : 'italic text-[#60351F] dark:text-[#FFF1E3]';
  const codeClass =
    tone === 'espresso'
      ? 'font-mono text-[12px] bg-[#21150F] text-[#E9B78F] border border-[#57402F] px-1.5 py-0.5 rounded'
      : 'font-mono text-[12px] bg-[#F0DCC8]/80 dark:bg-[#402B1E] text-[#A95025] dark:text-[#E9B78F] px-1.5 py-0.5 rounded';

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className={strongClass}>
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`i-${keyIdx++}`} className={emClass}>
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={`c-${keyIdx++}`} className={codeClass}>
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      nodes.push(token);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function AiMarkdownText({
  content,
  tone = 'adaptive',
}: {
  content: string;
  tone?: MarkdownTone;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  const headingPrimary =
    tone === 'espresso'
      ? 'font-display text-sm sm:text-base font-bold text-[#FFF1E3] mt-3 first:mt-0'
      : 'font-display text-sm sm:text-base font-bold text-[#60351F] dark:text-[#FFF1E3] mt-3 first:mt-0';
  const headingSecondary =
    tone === 'espresso'
      ? 'font-display text-sm font-semibold text-[#E9B78F] mt-2.5 first:mt-0'
      : 'font-display text-sm font-semibold text-[#60351F] dark:text-[#E9B78F] mt-2.5 first:mt-0';
  const bodyClass =
    tone === 'espresso'
      ? 'text-sm text-[#FFF1E3]/92 leading-relaxed'
      : 'text-sm text-[#60351F]/92 dark:text-[#FFF1E3]/92 leading-relaxed';

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      blocks.push(
        <h4 key={`h-${blockKey++}`} className={level <= 2 ? headingPrimary : headingSecondary}>
          {renderInlineFormatting(headingText, tone)}
        </h4>,
      );
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${blockKey++}`} className={`list-disc pl-5 space-y-1.5 ${bodyClass}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item, tone)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${blockKey++}`} className={`list-decimal pl-5 space-y-1.5 ${bodyClass}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item, tone)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${blockKey++}`} className={bodyClass}>
        {renderInlineFormatting(paraLines.join(' '), tone)}
      </p>,
    );
  }

  return <div className="space-y-2.5">{blocks}</div>;
}
