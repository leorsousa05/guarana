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

// Rendered-markdown typography, applied to the container so the HTML produced by
// marked needs no class names. `!` where unlayered global rules (code, pre code)
// would otherwise win over utilities.
const MARKDOWN_CLASS = [
  'min-w-0 [overflow-wrap:anywhere]',
  '[&_h1]:mt-[0.9rem] [&_h1]:mb-[0.45rem] [&_h1]:font-display [&_h1]:font-bold [&_h1]:leading-[1.3] [&_h1]:text-[1.2rem] [&_h1]:border-b [&_h1]:border-ink [&_h1]:pb-[0.3rem]',
  '[&_h2]:mt-[0.9rem] [&_h2]:mb-[0.45rem] [&_h2]:font-display [&_h2]:font-bold [&_h2]:leading-[1.3] [&_h2]:text-[1.02rem] [&_h2]:border-b [&_h2]:border-[color:var(--hairline)] [&_h2]:pb-[0.25rem]',
  '[&_h3]:mt-[0.9rem] [&_h3]:mb-[0.45rem] [&_h3]:font-display [&_h3]:font-bold [&_h3]:leading-[1.3] [&_h3]:text-[0.92rem]',
  '[&_p]:my-2',
  '[&_ul]:my-2 [&_ul]:pl-[1.4rem] [&_ol]:my-2 [&_ol]:pl-[1.4rem]',
  '[&_li]:my-[0.15rem]',
  '[&_blockquote]:my-2 [&_blockquote]:border-l-[3px] [&_blockquote]:border-l-[color:var(--guarana)] [&_blockquote]:py-[0.15rem] [&_blockquote]:px-3 [&_blockquote]:text-ink [&_blockquote]:opacity-[0.85]',
  '[&_strong]:font-bold [&_em]:italic',
  '[&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:whitespace-pre [&_pre]:border [&_pre]:border-[color:var(--hairline)] [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-[0.8rem]',
  '[&_pre_code]:border-0! [&_pre_code]:bg-transparent! [&_pre_code]:p-0!',
  '[&_a]:text-ink [&_a]:underline [&_a]:[overflow-wrap:anywhere]',
  '[&_table]:my-2 [&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_table]:tabular-nums',
  '[&_thead_th]:border-b [&_thead_th]:border-ink [&_thead_th]:px-[0.6rem] [&_thead_th]:py-[0.35rem] [&_thead_th]:text-left [&_thead_th]:font-display [&_thead_th]:text-[0.75rem] [&_thead_th]:uppercase [&_thead_th]:tracking-[0.06em]',
  '[&_tbody_td]:border-b [&_tbody_td]:border-[color:var(--hairline)] [&_tbody_td]:px-[0.6rem] [&_tbody_td]:py-[0.4rem] [&_tbody_td]:text-left [&_tbody_td]:text-[0.85rem]',
].join(' ');

const MD_LINK_CLASS =
  'border-none bg-transparent p-0 text-ink underline underline-offset-[0.12em] cursor-pointer [font:inherit] [overflow-wrap:anywhere]';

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
  return <div className={MARKDOWN_CLASS} onClick={handleClick} dangerouslySetInnerHTML={{ __html: html }} />;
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
      <button type="button" className={MD_LINK_CLASS} onClick={() => onOpenFile(target)}>
        {label}
      </button>
    );
  }
  return <>{label}</>;
}
