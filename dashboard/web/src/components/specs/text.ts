export function excerpt(text: string | null | undefined, limit = 190): string {
  const source = String(text || '');
  const paragraphs = source.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  const paragraph = paragraphs.find((part) => !/^#{1,6}\s/.test(part)) || paragraphs[0] || '';
  const plain = paragraph
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > limit ? `${plain.slice(0, limit).trimEnd()}…` : plain || '(empty)';
}
