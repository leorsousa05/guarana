import { useMemo } from 'react';
import type { MouseEvent } from 'react';
import { Marked } from 'marked';
import type { Token } from 'marked';

export const escapeHtml = (s: unknown): string =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Internal spec-relative link target (e.g. features/guarana/plan.md, features/cli/cli.md).
export const isSpecPath = (href: unknown): boolean =>
  /\.md$/i.test(String(href)) && !/^(?:[a-z][a-z\d+.-]*:|#|\/)/i.test(String(href).replace(/[\u0000- ]/g, ''));

const isSafeLink = (href: unknown): boolean => {
  const normalized = String(href || '').replace(/[\u0000- ]/g, '');
  const scheme = normalized.match(/^([a-z][a-z\d+.-]*):/i)?.[1]?.toLowerCase();
  return !scheme || ['http', 'https', 'mailto'].includes(scheme);
};

const md = new Marked();
md.use({
  renderer: {
    // Escape raw HTML in the markdown source so it renders literally (no injection).
    html({ text }: { text: string }) {
      return escapeHtml(text);
    },
    image({ text }: { text: string }) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }: { href: string; title?: string | null; tokens: Token[] }) {
      const label = this.parser.parseInline(tokens);
      const safe = isSafeLink(href);
      const spec = safe && isSpecPath(href);
      const attrs = spec
        ? ` href="#" data-specfile="${escapeHtml(href)}"`
        : ` href="${escapeHtml(safe ? href : '#')}"${title ? ` title="${escapeHtml(title)}"` : ''}`;
      return `<a${attrs}>${label}</a>`;
    },
  },
});

// Older automatic specs stored large tasks as one line. Recover heading
// boundaries there while leaving correctly formatted Markdown untouched.
export function normalizeMarkdown(text: unknown): string {
  const source = String(text || '').replace(/\r\n?/g, '\n');
  if (source.includes('\n')) return source;

  const fences: string[] = [];
  let normalized = source.replace(/```[\s\S]*?```/g, (fence) => {
    const marker = `\u0000${fences.length}\u0000`;
    fences.push(fence);
    return marker;
  });
  normalized = normalized
    .replace(/\s+(?=#{1,6}\s)/g, '\n\n')
    .replace(/\s+(?=(?:[-*]|\d+\.)\s+)/g, '\n')
    .replace(/\s+---\s+/g, '\n\n---\n\n')
    .replace(/\\\|/g, '|')
    .replace(/(^|\n\n)(#{1,6}\s+[^|\n]+?)\s+(?=\| )/g, '$1$2\n\n')
    .replace(/\|\s+(?=\|)/g, '|\n');
  return normalized.replace(
    /\u0000(\d+)\u0000/g,
    (_, i: string) => `\n\n${fences[Number(i)].replace(/^```\s*/, '```\n').replace(/\s*```$/, '\n```')}\n\n`,
  );
}

export interface MarkdownProps {
  text: string;
  onOpenFile?: (path: string) => void;
  canOpen?: (path: string) => boolean;
}

export function Markdown({ text, onOpenFile, canOpen }: MarkdownProps) {
  const html = useMemo(() => md.parse(normalizeMarkdown(text)) as string, [text]);
  const handleClick =
    onOpenFile && canOpen
      ? (e: MouseEvent<HTMLDivElement>) => {
          const el = (e.target as HTMLElement).closest<HTMLElement>('[data-specfile]');
          const path = el?.dataset.specfile;
          if (path && canOpen(path)) {
            e.preventDefault();
            onOpenFile(path);
          }
        }
      : undefined;
  return <div className="md" onClick={handleClick} dangerouslySetInnerHTML={{ __html: html }} />;
}

// Render a markdown link "[label](href)" as a clickable spec link when it
// points at a .specs file that the Documents view can open; otherwise render
// the label as plain text.
export function MdLink({
  text,
  onOpenFile,
  canOpen,
}: {
  text?: string | null;
  onOpenFile?: (path: string) => void;
  canOpen?: (path: string) => boolean;
}) {
  const m = String(text || '').match(/\[([^\]]+)\]\(([^)]+)\)/);
  if (!m) return <>{text}</>;
  const [, label, target] = m;
  if (isSpecPath(target) && onOpenFile && canOpen && canOpen(target)) {
    return (
      <button type="button" className="md-link" onClick={() => onOpenFile(target)}>
        {label}
      </button>
    );
  }
  return <>{label}</>;
}
