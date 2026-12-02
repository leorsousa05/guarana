import { isSensitive, sanitize } from './security.js';
import { SKILL_CATEGORIES } from './skill-context.js';

const safeReviewText = (value, label, maxLength) => {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength)
    throw new TypeError(`${label} is invalid`);
  const sanitized = sanitize(value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .trim());
  if (!sanitized || isSensitive(sanitized)) throw new TypeError(`${label} contains unsafe content`);
  const text = sanitized.replace(/\s+/g, ' ');
  return text;
};

export function normalizeLearningReviewProposal(proposal) {
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal))
    throw new TypeError('invalid reviewer proposal');
  const reason = typeof proposal.reason === 'string'
    ? safeReviewText(proposal.reason, 'reason', 300)
    : 'No durable reusable knowledge found.';
  if (proposal.action === 'none') return { action: 'none', reason };

  if (proposal.action === 'create_skill' || proposal.action === 'update_skill') {
    const skill = proposal.skill;
    if (!skill || typeof skill !== 'object' || Array.isArray(skill)) throw new TypeError('invalid skill proposal');
    const expectedKeys = proposal.action === 'update_skill'
      ? ['name', 'description', 'category', 'scope', 'expectedRevision', 'content']
      : ['name', 'description', 'category', 'scope', 'content'];
    if (Object.keys(skill).length !== expectedKeys.length || expectedKeys.some((key) => !(key in skill)))
      throw new TypeError('invalid skill proposal fields');
    if (typeof skill.name !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.name) || skill.name.length > 64)
      throw new TypeError('invalid skill name');
    if (!SKILL_CATEGORIES.includes(skill.category) || skill.scope !== 'project')
      throw new TypeError('automatic learning review skills must use project scope and a supported category');
    const description = safeReviewText(skill.description, 'skill description', 1024);
    const content = safeReviewText(skill.content, 'skill content', 32 * 1024);
    if (Buffer.byteLength(content, 'utf8') > 32 * 1024) throw new TypeError('skill content exceeds the supported size');
    if (proposal.action === 'update_skill' && (typeof skill.expectedRevision !== 'string' || !/^[a-f0-9]{64}$/.test(skill.expectedRevision)))
      throw new TypeError('invalid expected skill revision');
    return {
      action: proposal.action,
      reason,
      skill: {
        name: skill.name,
        description,
        category: skill.category,
        scope: skill.scope,
        content,
        ...(proposal.action === 'update_skill' ? { expectedRevision: skill.expectedRevision } : {}),
      },
    };
  }

  if (proposal.action === 'save_memory') {
    const memory = proposal.memory;
    if (!memory || typeof memory !== 'object' || Array.isArray(memory) || Object.keys(memory).some((key) => !['type', 'intent', 'summary', 'tags'].includes(key)))
      throw new TypeError('invalid project-memory proposal');
    if (!['decision', 'bug', 'solution', 'refactor'].includes(memory.type))
      throw new TypeError('invalid project-memory type');
    const intent = safeReviewText(memory.intent, 'memory intent', 180);
    const summary = safeReviewText(memory.summary, 'memory summary', 600);
    if (memory.tags !== undefined && (!Array.isArray(memory.tags) || memory.tags.length > 8))
      throw new TypeError('invalid memory tags');
    const tags = (memory.tags || []).map((tag) => safeReviewText(tag, 'memory tag', 40));
    return { action: 'save_memory', reason, memory: { type: memory.type, intent, summary, tags } };
  }
  throw new TypeError('unsupported reviewer action');
}
