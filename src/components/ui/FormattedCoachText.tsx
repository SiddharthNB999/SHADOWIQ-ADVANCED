import { Fragment, type ReactNode } from 'react'

/** Replaces common inline LaTeX math snippets with clean Unicode symbols */
function normalizeLatexSymbols(input: string): string {
  return input
    .replace(/\$([^$]+)\$/g, (_, expr: string) =>
      expr
        .replace(/\\le\b|\\leq\b/g, '≤')
        .replace(/\\ge\b|\\geq\b/g, '≥')
        .replace(/\\neq\b|\\ne\b/g, '≠')
        .replace(/\\approx\b/g, '≈')
        .replace(/\\times\b/g, '×')
        .replace(/\\div\b/g, '÷')
        .replace(/\\pm\b/g, '±')
        .replace(/\\rightarrow\b|\\to\b/g, '→')
        .replace(/\\leftarrow\b/g, '←')
        .replace(/\\\%/g, '%')
        .replace(/\\text\{([^}]*)\}/g, '$1')
        .trim(),
    )
    .replace(/\\le\b|\\leq\b/g, '≤')
    .replace(/\\ge\b|\\geq\b/g, '≥')
    .replace(/\\neq\b|\\ne\b/g, '≠')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\times\b/g, '×')
    .replace(/\\div\b/g, '÷')
    .replace(/\\pm\b/g, '±')
    .replace(/\\rightarrow\b/g, '→')
    .replace(/\\\%/g, '%')
}

/** Renders inline bold, italic, and code spans safely as React elements (no HTML injection) */
function renderInline(text: string): ReactNode[] {
  const cleaned = normalizeLatexSymbols(text)
  const nodes: ReactNode[] = []
  // Match **bold**, __bold__, `code`, *italic*, or _italic_
  const tokenRegex = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|(?<!\w)_[^_\n]+_(?!\w))/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={`t_${keyIdx++}`}>{cleaned.slice(lastIndex, match.index)}</Fragment>)
    }
    const token = match[0]
    if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      nodes.push(
        <strong key={`b_${keyIdx++}`} className="font-semibold text-ink">
          {renderInline(token.slice(2, -2))}
        </strong>,
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`c_${keyIdx++}`}
          className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.92em] text-cyan-600 dark:text-cyan-300"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if ((token.startsWith('*') && token.endsWith('*')) || (token.startsWith('_') && token.endsWith('_'))) {
      nodes.push(
        <em key={`i_${keyIdx++}`} className="italic">
          {renderInline(token.slice(1, -1))}
        </em>,
      )
    }
    lastIndex = match.index + token.length
  }

  if (lastIndex < cleaned.length) {
    nodes.push(<Fragment key={`t_${keyIdx++}`}>{cleaned.slice(lastIndex)}</Fragment>)
  }

  return nodes
}

type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'hr' }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'paragraph'; text: string }

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (!trimmed) continue

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' })
      continue
    }

    // Heading (# .. ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
    if (headingMatch) {
      // Strip optional wrapping ** ** inside headings so they render clean
      const headingText = headingMatch[2].replace(/^\*\*(.+)\*\*$/, '$1').trim()
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingText })
      continue
    }

    // Unordered list item (* / - / •)
    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/)
    if (ulMatch) {
      const prev = blocks[blocks.length - 1]
      if (prev && prev.type === 'ul') {
        prev.items.push(ulMatch[1].trim())
      } else {
        blocks.push({ type: 'ul', items: [ulMatch[1].trim()] })
      }
      continue
    }

    // Ordered list item (1. / 2) )
    const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/)
    if (olMatch) {
      const prev = blocks[blocks.length - 1]
      if (prev && prev.type === 'ol') {
        prev.items.push(olMatch[1].trim())
      } else {
        blocks.push({ type: 'ol', items: [olMatch[1].trim()] })
      }
      continue
    }

    // Regular paragraph (merge consecutive plain lines into one paragraph)
    const prev = blocks[blocks.length - 1]
    if (prev && prev.type === 'paragraph' && i > 0 && lines[i - 1].trim() !== '') {
      prev.text += ` ${trimmed}`
    } else {
      blocks.push({ type: 'paragraph', text: trimmed })
    }
  }

  return blocks
}

export function FormattedCoachText({ text }: { text: string }) {
  const blocks = parseBlocks(text)

  return (
    <div className="space-y-2.5 text-xs sm:text-sm leading-relaxed text-ink">
      {blocks.map((block, idx) => {
        if (block.type === 'hr') {
          return <hr key={idx} className="border-border-subtle my-2" />
        }
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className={
                block.level <= 2
                  ? 'text-sm sm:text-[15px] font-bold text-ink pt-1'
                  : 'text-xs sm:text-sm font-semibold text-cyan-700 dark:text-cyan-300 pt-1'
              }
            >
              {renderInline(block.text)}
            </h4>
          )
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1.5 marker:text-cyan-500">
              {block.items.map((item, i) => (
                <li key={i} className="leading-relaxed">
                  {renderInline(item)}
                </li>
              ))}
            </ul>
          )
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="list-decimal pl-5 space-y-1.5 marker:text-violet-400 marker:font-semibold">
              {block.items.map((item, i) => (
                <li key={i} className="leading-relaxed">
                  {renderInline(item)}
                </li>
              ))}
            </ol>
          )
        }
        return <p key={idx}>{renderInline(block.text)}</p>
      })}
    </div>
  )
}
