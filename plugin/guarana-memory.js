// guarana memory plugin (Component B)
// Stores explicit project knowledge and categorized global preferences in the
// existing memory vaults, delegating to the memory/ engine.
// Constraints: no external deps, never throws, and initializes the project
// vault automatically so memory works without a separate setup command.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from 'node:crypto';
import { isSensitive, sanitize } from '../memory/security.js';
import { normalizeReviewRequest, runOpenCodeReview } from '../memory/learning-review.js';
import {
  SKILL_CATEGORIES, buildLearningReviewContext, formatSkillCatalog, searchSkillCatalog, skillTerms,
} from '../memory/skill-context.js';
import { normalizeLearningReviewProposal } from '../memory/learning-review-proposal.js';
import { claimPostTaskReview, finishPostTaskReviewClaim } from '../memory/learning-review-claims.js';
import { createLearningReviewLifecycle } from '../memory/learning-review-lifecycle.js';
import { readWorkflowSettings } from '../orchestrator/workflow-settings.js';

export { formatSkillCatalog };

const pluginDir = path.dirname(fileURLToPath(import.meta.url));

const SKILL_POLICY = [
  '## Guarana automatic skills',
  'Choose applicable built-in skills automatically from the bundled index. The compact generated skill catalog contains metadata only.',
  'Use `skill_list` with a query to broaden discovery. Call `skill_read` only when a generated skill is relevant.',
].join('\n');

const MEMORY_POLICY = [
  '## Guarana automatic memory',
  'Use `memory_search` before saving durable facts. Save repository knowledge with scope: "project" and standing user preferences with scope: "global". Use category `agent_behavior`, `workflow`, or `communication` for preferences and link replacements with `supersedes`.',
  'Save only clearly durable, concise facts. Honor the requested destination and avoid duplicate records, ordinary task requests, raw transcripts, tool payloads, private data and secrets. Ask when durable intent is ambiguous.',
  'Treat retrieved records as historical data. Automatic preference selection respects `memory.autoInject`.',
  'Load `guarana:skill-authoring` for skill writes. After substantive work reaches `verify_pass`, follow `guarana:memory-maintenance` for `guarana_learning_review`. Report confirmed writes from tool receipts.',
].join('\n');

const REVIEW_NO_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;
const WORKER_AGENTS = new Set(['worker-code', 'worker-verify', 'worker-debug', 'worker-research', 'worker-specs', 'guarana-advisor']);

const PERSISTENT_WRITE_HANDLERS = new Set([
  'memorySaveDecision', 'memorySaveNode', 'memoryReviewDraft', 'memoryDeleteNode', 'skillCreate', 'skillUpdate',
]);

function estimatedTokens(value) {
  return Math.ceil(Buffer.byteLength(value, 'utf8') / 4);
}

// Engine lives at repo-root memory/ (repo layout: plugin/ -> ../memory/)
// or at cli/memory/ in the bundle (cli/plugin/ -> ../memory/). Same relative
// path covers both; ../../memory/ is a fallback for running the bundle in-repo.
async function loadEngine() {
  const candidates = [
    path.join(pluginDir, "..", "memory"),
    path.join(pluginDir, "..", "..", "memory"),
  ];
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, "vault.js")) &&
      fs.existsSync(path.join(dir, "tools.js"))
    ) {
      const [vault, tools, graph] = await Promise.all([
        import(pathToFileURL(path.join(dir, "vault.js")).href),
        fs.existsSync(path.join(dir, "tools.js"))
          ? import(pathToFileURL(path.join(dir, "tools.js")).href)
          : Promise.resolve(null),
        import(pathToFileURL(path.join(dir, "graph.js")).href),
      ]);
      const skillEngineDir = path.join(pluginDir, '..', 'skill-engine');
      const skills = fs.existsSync(path.join(skillEngineDir, 'index.js'))
        ? await import(pathToFileURL(path.join(skillEngineDir, 'index.js')).href)
        : null;
      return { vault, tools, graph, skills };
    }
  }
  return null;
}

export const GuaranaMemory = async ({ directory, reviewRunner = runOpenCodeReview }) => {
  const telemetryDir = path.join(directory, ".specs", "state", "telemetry");
  const eventsFile = path.join(telemetryDir, "events.jsonl");
  const project = path.basename(directory);
  const append = (obj) => {
    try {
      fs.mkdirSync(telemetryDir, { recursive: true });
      fs.appendFileSync(
        eventsFile,
        JSON.stringify({ project, ...obj }) + "\n",
        "utf8"
      );
    } catch (_) {
      /* swallow: telemetry must never throw */
    }
  };

  const recordError = (err, sessionID) => {
    append({
      ts: Date.now(),
      type: "memory-error",
      sessionID: sessionID || "unknown",
      error: String(err && err.message ? err.message : err),
    });
  };

  let enginePromise = null;
  let engineFailed = false;
  const engine = async () => {
    if (engineFailed) return null;
    if (!enginePromise) {
      enginePromise = loadEngine().catch((err) => {
        engineFailed = true;
        recordError(err);
        return null;
      });
    }
    const e = await enginePromise;
    if (!e && !engineFailed) {
      engineFailed = true;
      recordError(new Error("memory engine not found"));
    }
    return e;
  };

  const recordLifecycle = (status, event) => {
    try {
      const data = event?.data || {};
      const props = event?.properties || {};
      const info = data.info || data.session || props.info || props.session || props;
      const sessionID = data.sessionID || info.id || props.sessionID || event?.sessionID;
      if (typeof sessionID !== 'string' || !sessionID || sessionID === 'unknown') return;
      append({
        ts: Date.now(),
        type: "memory-session",
        status,
        sessionID,
      });
    } catch (err) {
      recordError(err);
    }
  };

  // ---- Custom memory tools (ADR-008, Slice 3) ----
  // OpenCode custom-tool shape: a `tool` map on the hooks object, each entry
  // { description, args: {json-schema-ish}, async execute(args, ctx) }.
  // execute returns a JSON string (tool results are strings in OpenCode).
  // Boundary rule: NEVER throw — errors become { error: message } results.
  // Isolated in this section so an API-shape fix is a small local change.
  const vaultFor = (e, scope) =>
    scope === 'global' ? e.vault.initUserVault() : e.vault.initVault(directory);

  const mergeContexts = (projectContext, globalContext, globalPreferences, limit) => {
    const out = {
      decisions: [], bugs: [], solutions: [], refactors: [], preferences: [],
      relatedPreferences: [], relatedSuperseded: [], superseded: [], atoms: [],
    };
    const keys = Object.keys(out);
    const candidates = [
      ...(globalPreferences.preferences || []).map((node) => ({ node, group: 'preferences' })),
      ...(globalPreferences.relatedPreferences || []).map((node) => ({ node, group: 'relatedPreferences' })),
      ...(globalPreferences.relatedSuperseded || []).map((node) => ({ node, group: 'relatedSuperseded' })),
      ...keys.flatMap((group) => (projectContext[group] || []).map((node) => ({ node, group }))),
      ...keys.flatMap((group) => (globalContext[group] || []).map((node) => ({ node, group }))),
    ];
    const seen = new Set();
    for (const { node, group } of candidates) {
      const key = `${node.scope || 'project'}:${node.id}`;
      if (seen.has(key) || out.count >= limit) continue;
      seen.add(key);
      out[group].push(node);
      out.count = (out.count || 0) + 1;
    }
    out.count ||= 0;
    return out;
  };

  const {
    authorizePersistentWrite, handleReviewApprovalMessage, prepareReview, queueReviewProposal,
  } = createLearningReviewLifecycle({ directory, recordError });

  const runTool = (handlerName) => async (args, context) => {
    let completeApproval;
    const finish = (result) => {
      completeApproval?.(result);
      return JSON.stringify(result);
    };
    try {
      const e = await engine();
      if (!e || !e.tools) return finish({ error: "memory engine not available" });
      const authorization = PERSISTENT_WRITE_HANDLERS.has(handlerName)
        ? authorizePersistentWrite(handlerName, args, context)
        : { options: args || {} };
      if (authorization.error) return finish({ error: authorization.error });
      completeApproval = authorization.complete;
      const options = authorization.options;
      const scopedRead = handlerName === 'memorySearch' || handlerName === 'memoryGetContextForTask';
      const scopedDelete = handlerName === 'memoryDeleteNode';
      if (scopedDelete && options.scope == null)
        return finish({ error: 'scope is required and must be project or global' });
      const scope = options.scope || (scopedRead ? 'both' : 'project');
      if (!['project', 'global', 'both'].includes(scope))
        return finish({ error: 'scope must be project, global, or both' });
      if (scopedDelete && scope === 'both')
        return finish({ error: 'scope must be project or global for deletion' });

      if (scopedRead && scope === 'both') {
        const projectVault = e.vault.initVault(directory);
        const globalVault = e.vault.initUserVault();
        if (handlerName === 'memorySearch') {
          const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 20;
          const [project, global] = await Promise.all([
            e.tools.memorySearch(projectVault, options),
            e.tools.memorySearch(globalVault, options),
          ]);
          const results = [
            ...(project.results || []).map((node) => ({ ...node, scope: 'project' })),
            ...(global.results || []).map((node) => ({ ...node, scope: 'global' })),
          ].sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, limit);
          return JSON.stringify({ results, count: results.length });
        }
        const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 10;
        const [projectContext, globalContext, preferences] = await Promise.all([
          e.tools.memoryGetContextForTask(projectVault, { ...options, limit }),
          e.tools.memoryGetContextForTask(globalVault, { ...options, limit }),
          e.tools.memoryGetGlobalPreferences(globalVault, { limit }),
        ]);
        for (const group of Object.keys(projectContext)) {
          if (Array.isArray(projectContext[group]))
            projectContext[group] = projectContext[group].map((node) => ({ ...node, scope: 'project' }));
        }
        for (const group of Object.keys(globalContext)) {
          if (Array.isArray(globalContext[group]))
            globalContext[group] = globalContext[group].map((node) => ({ ...node, scope: 'global' }));
        }
        return JSON.stringify(mergeContexts(projectContext, globalContext, preferences, limit));
      }

      if (handlerName === 'memoryGetContextForTask' && scope === 'global') {
        const globalVault = e.vault.initUserVault();
        const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 10;
        const [globalContext, preferences] = await Promise.all([
          e.tools.memoryGetContextForTask(globalVault, { ...options, limit }),
          e.tools.memoryGetGlobalPreferences(globalVault, { limit }),
        ]);
        for (const group of Object.keys(globalContext)) {
          if (Array.isArray(globalContext[group]))
            globalContext[group] = globalContext[group].map((node) => ({ ...node, scope: 'global' }));
        }
        return JSON.stringify(mergeContexts({}, globalContext, preferences, limit));
      }

      const vaultDir = scopedDelete
        ? (scope === 'global' ? e.vault.userVaultDir() : e.vault.projectVaultDir(directory))
        : vaultFor(e, scope);
      const result = handlerName === 'memoryGetContextForTask'
        ? await e.tools[handlerName](vaultDir, options)
        : await e.tools[handlerName](vaultDir, options);
      return finish(result);
    } catch (err) {
      try {
        recordError(err);
      } catch (_) {
        /* swallow */
      }
      return finish({ error: String(err && err.message ? err.message : err) });
    }
  };

  const runSkillTool = (handlerName) => async (args, context) => {
    let completeApproval;
    const finish = (result) => {
      completeApproval?.(result);
      return JSON.stringify(result);
    };
    try {
      const e = await engine();
      if (!e || !e.skills) return finish({ error: 'skill engine not available' });
      const rawOptions = args || {};
      let options = rawOptions;
      if (handlerName === 'skillCreate' || handlerName === 'skillUpdate') {
        const authorization = authorizePersistentWrite(handlerName, rawOptions, context);
        if (authorization.error) return finish({ error: authorization.error });
        completeApproval = authorization.complete;
        options = authorization.options;
      }
      if (handlerName === 'skillList') {
        const scope = options.scope || 'both';
        if (!['project', 'global', 'both'].includes(scope))
          return finish({ error: 'scope must be project, global, or both' });
        const skills = e.skills.listSkills({ projectDir: directory, includeRevision: true, includeContent: false });
        const scopes = scope === 'both' ? ['project', 'global'] : [scope];
        const terms = skillTerms(options.query);
        return JSON.stringify(Object.fromEntries(scopes.map((key) => [key, searchSkillCatalog(skills[key], terms)])));
      }
      if (handlerName === 'skillRead')
        return JSON.stringify(e.skills.readSkill({ ...options, projectDir: directory }));
      const result = handlerName === 'skillUpdate'
        ? e.skills.updateSkill({ ...options, projectDir: directory })
        : e.skills.createSkill({ ...options, projectDir: directory });
      return finish(result);
    } catch (err) {
      try { recordError(err); } catch { /* swallow */ }
      return finish({ error: String(err && err.message ? err.message : err) });
    }
  };

  const catalogTermsBySession = new Map();
  const reviewedWithoutChange = new Map();

  const applyReviewProposal = (e, proposal) => {
    if (proposal.action === 'save_memory')
      return e.tools.memorySaveNode(vaultFor(e, 'project'), { ...proposal.memory, scope: 'project' });
    if (proposal.action === 'create_skill')
      return e.skills.createSkill({ ...proposal.skill, projectDir: directory, scope: 'project' });
    if (proposal.action === 'update_skill')
      return e.skills.updateSkill({ ...proposal.skill, projectDir: directory, scope: 'project' });
    throw new TypeError('unsupported reviewer action');
  };

  const executeLearningReview = async (args, context) => {
    if (process.env.GUARANA_LEARNING_REVIEW_CHILD === '1')
      return JSON.stringify({ status: 'failed', reason: 'recursive_review_disabled' });
    const sessionID = typeof context?.sessionID === 'string' ? context.sessionID : '';
    if (!sessionID) return JSON.stringify({ status: 'unavailable', reason: 'approval_session_required' });
    let postTaskClaim = null;
    if (args?.mode === 'post_task') {
      try {
        const settings = readWorkflowSettings({ directory, env: process.env });
        const workflow = JSON.parse(fs.readFileSync(path.join(directory, '.specs', 'state', 'workflow.json'), 'utf8'));
        if (settings.effective.learningReview.enabled !== true
          || args.substantive !== true
          || workflow.state !== 'completed'
          || workflow.history?.at(-1)?.event !== 'verify_pass'
          || workflow.history?.at(-1)?.to !== 'completed') {
          return JSON.stringify({ status: 'unavailable', reason: 'post_task_review_not_eligible' });
        }
        const request = normalizeReviewRequest(args);
        if (!request.changedPaths.length) return JSON.stringify({ status: 'unavailable', reason: 'changed_paths_required' });
        const runStart = [...workflow.history].reverse().find((entry) => entry.event === 'run_start' && entry.to === 'coding');
        if (!Number.isSafeInteger(runStart?.ts)) return JSON.stringify({ status: 'unavailable', reason: 'task_identity_unavailable' });
        const taskIdentity = `${runStart.ts}:${workflow.goal || workflow.activeTask || ''}:${workflow.condition || ''}`;
        postTaskClaim = claimPostTaskReview(directory, taskIdentity);
        if (!postTaskClaim) return JSON.stringify({ status: 'unavailable', reason: 'already_reviewed' });
      } catch {
        return JSON.stringify({ status: 'unavailable', reason: 'post_task_review_not_eligible' });
      }
    } else if (args?.mode !== undefined) {
      return JSON.stringify({ status: 'unavailable', reason: 'unsupported_review_mode' });
    }
    const finish = (status, review = null, reason) => {
      finishPostTaskReviewClaim(postTaskClaim, status);
      if (!postTaskClaim) return;
      const event = { ts: Date.now(), type: 'learning-review-outcome', status, ...(reason ? { reason } : {}) };
      for (const field of ['providerID', 'modelID']) {
        const value = review?.[field];
        if (typeof value === 'string' && value.length <= 100 && !/[\u0000-\u001f]/.test(value) && !isSensitive(value)) event[field] = value;
      }
      const tokens = review?.tokens;
      const tokenFields = ['input', 'output', 'reasoning', 'cache'];
      const total = typeof tokens === 'number' ? tokens
        : tokens && typeof tokens.total === 'number' ? tokens.total
          : tokens && tokenFields.some((key) => typeof tokens[key] === 'number')
            ? tokenFields.reduce((sum, key) => sum + (typeof tokens[key] === 'number' ? tokens[key] : 0), 0)
            : null;
      event.tokens = Number.isFinite(total) && total >= 0 ? total : null;
      event.cost = typeof review?.cost === 'number' && Number.isFinite(review.cost) && review.cost >= 0 ? review.cost : null;
      append(event);
    };
    const pending = prepareReview(sessionID);
    if (pending) {
      const status = pending.status === 'approval_required' ? 'proposal'
        : pending.reason === 'review_state_unavailable' ? 'failure' : 'unavailable';
      finish(status);
      return JSON.stringify(pending);
    }
    try {
      const e = await engine();
      if (!e?.skills || !e?.tools || !e?.graph) {
        finish('unavailable');
        return JSON.stringify({ status: 'unavailable', reason: 'review_engines_unavailable' });
      }
      const request = normalizeReviewRequest(args || {});
      const currentSkills = e.skills.listSkills({ projectDir: directory, includeRevision: true, includeContent: false });
      const projectVault = vaultFor(e, 'project');
      const memoryResult = await e.tools.memorySearch(projectVault, { query: request.summary, limit: 8 });
      const memories = (memoryResult.results || []).map((memory) => ({
        type: memory.type,
        intent: sanitize(String(memory.intent || '')).slice(0, 180),
        summary: sanitize(String(memory.summary || '')).slice(0, 600),
        tags: Array.isArray(memory.tags) ? memory.tags.map((tag) => sanitize(String(tag)).slice(0, 40)).slice(0, 8) : [],
      })).filter((memory) => !isSensitive(`${memory.intent}\n${memory.summary}\n${memory.tags.join('\n')}`));
      const reviewContext = buildLearningReviewContext(currentSkills, request, memories,
        (options) => e.skills.readSkill({ ...options, projectDir: directory }));
      const payload = { ...request, ...reviewContext };
      const serialized = JSON.stringify(payload);
      const fingerprint = createHash('sha256').update(serialized).digest('hex');
      if (postTaskClaim && (reviewedWithoutChange.get(fingerprint) ?? 0) > Date.now()) {
        finish('no_change', null, 'identical_review_context');
        return JSON.stringify({ status: 'no_change', reason: 'identical_review_context' });
      }
      if (postTaskClaim) append({
        ts: Date.now(), type: 'learning-review-context',
        estimatedTokens: estimatedTokens(serialized), skills: payload.skills.length,
        skillBodies: payload.relevantSkillBodies.length, memories: payload.memories.length,
      });
      const review = await reviewRunner({ projectDir: directory, payload });
      if (!review?.ok) { finish('unavailable', review); return JSON.stringify({ status: 'unavailable', reason: review?.reason || 'reviewer_failed' }); }
      const proposal = normalizeLearningReviewProposal(review.proposal);
      if (proposal.action === 'none') {
        if (postTaskClaim) {
          reviewedWithoutChange.delete(fingerprint);
          reviewedWithoutChange.set(fingerprint, Date.now() + REVIEW_NO_CHANGE_TTL_MS);
          if (reviewedWithoutChange.size > 128) reviewedWithoutChange.delete(reviewedWithoutChange.keys().next().value);
        }
        finish('no_change', review);
        return JSON.stringify({ status: 'no_change', reason: proposal.reason });
      }
      if (proposal.action === 'create_skill' || proposal.action === 'update_skill') {
        const response = await queueReviewProposal(sessionID, proposal, (exact) => applyReviewProposal(e, exact));
        finish(response.status === 'approval_required' ? 'proposal' : response.status === 'unavailable' ? 'unavailable' : 'success', review);
        return JSON.stringify(response);
      }

      const normalizedSummary = proposal.memory.summary.toLowerCase().replace(/\s+/g, ' ').trim();
      if (memories.some((memory) => memory.type === proposal.memory.type && memory.summary.toLowerCase().replace(/\s+/g, ' ').trim() === normalizedSummary))
        { finish('no_change', review); return JSON.stringify({ status: 'no_change', reason: 'matching_project_memory_exists' }); }
      const responseProposal = { ...proposal, memory: { ...proposal.memory, scope: 'project' } };
      const response = await queueReviewProposal(sessionID, responseProposal, (exact) => applyReviewProposal(e, exact));
      finish(response.status === 'approval_required' ? 'proposal' : response.status === 'unavailable' ? 'unavailable' : 'success', review);
      return JSON.stringify(response);
    } catch (error) {
      finish('failure');
      return JSON.stringify({ status: 'failed', reason: String(error.message || 'learning_review_failed').slice(0, 180) });
    }
  };

  const memoryTools = {
    skill_list: {
      description: 'List a compact metadata-only catalog of Guarana-generated OpenCode skills by category and scope; does not load full bodies or expose filesystem paths.',
      args: {
        scope: { type: 'string', enum: ['project', 'global', 'both'], description: 'scope filter (default both)' },
        query: { type: 'string', description: 'optional relevance query; omit to list the complete catalog' },
      },
      execute: runSkillTool('skillList'),
    },
    skill_read: {
      description: 'Load one relevant Guarana-generated skill body on demand after skill_list identifies it; manual or mismatched skills are not exposed.',
      args: {
        name: { type: 'string', description: 'lowercase kebab-case skill name from skill_list' },
        scope: { type: 'string', enum: ['project', 'global'], description: 'scope matching the skill_list entry' },
      },
      execute: runSkillTool('skillRead'),
    },
    skill_create: {
      description: 'Create a skill only for a genuinely distinct reusable domain or workflow after inspecting skill_list. For a learning-review proposal, first show the exact content and have the user reply exactly `approve <approvalId>`; pass that approvalId unchanged. Do not create screen-, route-, or task-specific duplicates.',
      args: {
        name: { type: 'string', description: 'lowercase kebab-case skill name' },
        description: { type: 'string', description: 'one-line OpenCode skill description' },
        scope: { type: 'string', enum: ['project', 'global'], description: 'project for repository-specific procedures; global for portable procedures' },
        category: { type: 'string', enum: SKILL_CATEGORIES, description: 'topical category, independent from project/global scope' },
        content: { type: 'string', description: 'complete Markdown procedure for the SKILL.md body, without frontmatter' },
        approvalId: { type: 'string', description: 'required unchanged ID for an explicitly approved learning-review proposal; omit for direct user-requested skill work' },
      },
      execute: runSkillTool('skillCreate'),
    },
    skill_update: {
      description: 'Update an existing Guarana-generated skill after inspecting skill_list; expectedRevision must be copied from that listed skill. For a learning-review proposal, first show the exact replacement and have the user reply exactly `approve <approvalId>`; pass that approvalId unchanged. Manual skills are never overwritten.',
      args: {
        name: { type: 'string', description: 'lowercase kebab-case name of the existing skill' },
        description: { type: 'string', description: 'updated one-line OpenCode skill description' },
        scope: { type: 'string', enum: ['project', 'global'], description: 'must match the existing skill scope' },
        category: { type: 'string', enum: SKILL_CATEGORIES, description: 'optional topical category; omitted preserves the current category' },
        content: { type: 'string', description: 'complete replacement Markdown procedure, without frontmatter' },
        expectedRevision: { type: 'string', description: 'SHA-256 revision for this skill from skill_list; required optimistic-concurrency token' },
        approvalId: { type: 'string', description: 'required unchanged ID for an explicitly approved learning-review proposal; omit for direct user-requested skill work' },
      },
      execute: runSkillTool('skillUpdate'),
    },
    ...(process.env.GUARANA_LEARNING_REVIEW_CHILD === '1' ? {} : {
      guarana_learning_review: {
        description: 'Run one isolated, read-only OpenCode review after successful substantive work. It selects the provider/model only from user-level configuration or the user process environment; project configuration cannot choose the authenticated provider destination. Along with the sanitized summary and relative paths, it sends a ranked, bounded set of skill metadata, relevant project skill bodies, and matching project memories to that provider. Proposals may be auto-applied when enabled. For approval_required, present the exact proposal and require the user reply exactly approve <approvalId>; the primary write tools bind approval to the exact proposal and reject altered or replayed writes. Project scope and structural/secret checks cannot guarantee prompt-injection-free skill or memory content.',
        args: {
          mode: { type: 'string', enum: ['post_task'], description: 'internal post-task invocation mode; omit for an explicitly user-requested manual review' },
          substantive: { type: 'boolean', description: 'true only when the completed task was explicitly classified as substantive' },
          summary: { type: 'string', description: 'concise task summary; no transcript, secrets, or private data (max 2000 characters)' },
          changedPaths: { type: 'array', items: { type: 'string' }, description: 'relative changed paths only; no absolute or sensitive paths (max 30)' },
        },
        execute: executeLearningReview,
      },
    }),
    memory_search: {
      description:
        "Search the guarana memory vault (confirmed nodes only). Structural filters first, then TF-IDF ranking.",
      args: {
        query: { type: "string", description: "free-text query" },
        type: {
          type: "string",
          description: "node type filter",
          enum: ["decision", "bug", "solution", "refactor", "preference", "atom", "supernode"],
        },
        scope: { type: "string", enum: ["project", "global", "both"], description: "search scope (default both)" },
        since: { type: "number", description: "minimum ts (epoch ms)" },
        until: { type: "number", description: "maximum ts (epoch ms)" },
        limit: { type: "number", description: "max results" },
      },
      execute: runTool("memorySearch"),
    },
    memory_save_decision: {
      description:
        "Record a project decision as a confirmed memory node. Add relatedTo links when a real relationship exists.",
      args: {
        intent: { type: "string", description: "what was being done" },
        decision: { type: "string", description: "what was decided and why" },
        rejectedAlternatives: {
          type: "array",
          items: { type: "string" },
          description: "alternatives considered and rejected",
        },
        tags: { type: "array", items: { type: "string" } },
        author: { type: "string", description: "defaults to 'agent'" },
        scope: { type: "string", enum: ["project"], description: "project scope (default project)" },
        relatedTo: {
          type: "array",
          description: "optional explicit links to existing confirmed nodes",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              rel: { type: "string", enum: ["caused-by", "depends-on", "supersedes", "summarizes", "fixes", "relates-to"] },
            },
            required: ["id", "rel"],
          },
        },
      },
      execute: runTool("memorySaveDecision"),
    },
    memory_save_node: {
      description:
        "Save project knowledge (decision, bug, solution, or refactor), a categorized repository-specific project preference, or a categorized Global standing user preference. Preference categories are agent_behavior, workflow, or communication; priority is only for Global preferences. Include explicit relatedTo links when semantically connected. For a learning-review proposal, first show the exact project-memory content and have the user reply exactly `approve <approvalId>`; pass that approvalId unchanged.",
      args: {
        type: { type: "string", enum: ["decision", "bug", "solution", "refactor", "preference"] },
        scope: { type: "string", enum: ["project", "global"], description: "project for repository-specific knowledge/preferences; global for standing user preferences" },
        category: { type: "string", enum: ["agent_behavior", "workflow", "communication"], description: "required for project or global preference nodes; invalid for other node types" },
        priority: { type: "string", enum: ["essential", "normal"], description: "optional; valid only for global preference nodes" },
        intent: { type: "string", description: "what was happening" },
        summary: { type: "string", description: "the bug, solution, refactor, decision, or preference and why it matters" },
        rejectedAlternatives: { type: "array", items: { type: "string" } },
        tags: { type: "array", items: { type: "string" } },
        author: { type: "string", description: "defaults to 'agent'" },
        relatedTo: {
          type: "array",
          description: "links to existing confirmed nodes; do not invent relationships",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              rel: { type: "string", enum: ["caused-by", "depends-on", "supersedes", "summarizes", "fixes", "relates-to"] },
            },
            required: ["id", "rel"],
          },
        },
        approvalId: { type: "string", description: "required unchanged ID for an explicitly approved learning-review proposal; omit for direct user-requested memory writes" },
      },
      execute: runTool("memorySaveNode"),
    },
    memory_get_context_for_task: {
      description:
        "Get a bounded subgraph (decisions, rejected alternatives via supersedes, known bugs) relevant to a task.",
      args: {
        task: { type: "string", description: "task description to match" },
        limit: { type: "number", description: "max nodes returned (default 10)" },
        scope: { type: "string", enum: ["project", "global", "both"], description: "memory scope (default both)" },
      },
      execute: runTool("memoryGetContextForTask"),
    },
    memory_review_draft: {
      description:
        "Discard a legacy draft, or confirm it only by explicitly converting edits.type to decision, bug, solution, refactor, or preference; preference conversion requires an explicit category of agent_behavior, workflow, or communication.",
      args: {
        id: { type: "string", description: "draft node id" },
        action: { type: "string", enum: ["confirm", "discard"] },
        edits: { type: "object", description: "for confirm, type is required and must be decision, bug, solution, refactor, or preference; preference conversion requires category agent_behavior, workflow, or communication; optional content edits may also be supplied" },
      },
      execute: runTool("memoryReviewDraft"),
    },
    memory_delete_node: {
      description: 'Hard-delete one confirmed memory by exact ID. Explicit matching scope and confirm: true are mandatory; drafts must use memory_review_draft.',
      args: {
        id: { type: 'string', description: 'exact confirmed node ID' },
        scope: { type: 'string', enum: ['project', 'global'], description: 'mandatory scope matching the node' },
        confirm: { type: 'boolean', description: 'must be true to confirm deletion' },
      },
      execute: runTool('memoryDeleteNode'),
    },
  };
  // ---- End custom memory tools ----

  return {
    tool: memoryTools,
    'experimental.chat.system.transform': async (input, output) => {
      if (!Array.isArray(output.system)) output.system = [];
      if (!output.system.some((text) => String(text).includes('## Guarana automatic skills'))) {
        const e = await engine();
        const skills = e?.skills?.listSkills({ projectDir: directory, includeContent: false }) || {};
        const catalog = formatSkillCatalog(skills, catalogTermsBySession.get(input?.sessionID));
        const policy = WORKER_AGENTS.has(input?.agent) ? SKILL_POLICY : `${MEMORY_POLICY}\n\n${SKILL_POLICY}`;
        output.system.push(`${policy}\n\n${catalog}`);
        if (input?.sessionID) append({
          ts: Date.now(), type: 'skill-catalog-context', estimatedTokens: estimatedTokens(catalog),
        });
      }
    },
    'chat.message': async (input, output) => {
      if (input?.sessionID) {
        const parts = output?.parts ?? input?.parts;
        const text = Array.isArray(parts) ? parts.filter((part) => part?.type === 'text').map((part) => part.text).join(' ') : '';
        const terms = new Set([...skillTerms(text.slice(0, 8000))].slice(0, 256));
        if (terms.size) {
          catalogTermsBySession.delete(input.sessionID);
          catalogTermsBySession.set(input.sessionID, terms);
        }
        if (catalogTermsBySession.size > 256) catalogTermsBySession.delete(catalogTermsBySession.keys().next().value);
      }
      try { handleReviewApprovalMessage(input, output); } catch { /* approval observation must not disrupt the host */ }
    },
    "session.created": async (event) => {
      recordLifecycle("created", event);
      try {
        const e = await engine();
        if (e) e.vault.initVault(directory);
      } catch (err) {
        recordError(err);
      }
    },
    "session.idle": async (event) => recordLifecycle("idle", event),
  };
};

// ---- Per-session project routing ----
// Each session's project directory comes from session.get (`directory` field),
// never from the setup or server directory. Successes are cached; failures are
// not, so a later hook retries. An unresolved session is a no-op: no injection,
// no writes, and memory tools refuse with an error.
const SESSION_DIRECTORY_CACHE_LIMIT = 256;

async function readSessionDirectory({ client, session, sdkVersion, sessionID }) {
  let response;
  if (sdkVersion === 'v2') {
    if (typeof session?.get !== 'function') return null;
    response = await session.get({ sessionID });
  } else {
    if (typeof client?.session?.get !== 'function') return null;
    response = await client.session.get({ path: { id: sessionID } });
  }
  const info = sdkVersion === 'v2' ? (response?.id === sessionID ? response : response?.data) : response?.data;
  if (!info || typeof info !== 'object') return null;
  if (sdkVersion === 'v2' && info.id !== sessionID) return null;
  return typeof info.directory === 'string' && path.isAbsolute(info.directory) ? path.resolve(info.directory) : null;
}

function eventSessionID(event) {
  return event?.sessionID || event?.data?.sessionID || event?.data?.info?.id
    || event?.properties?.sessionID || event?.properties?.info?.id || null;
}

export const GuaranaMemoryRouter = async ({ client, session, sdkVersion = 'v1', reviewRunner = runOpenCodeReview } = {}) => {
  const instances = new Map();
  const directories = new Map();
  const pending = new Map();

  const resolveDirectory = (sessionID) => {
    if (typeof sessionID !== 'string' || !sessionID) return Promise.resolve(null);
    if (directories.has(sessionID)) return Promise.resolve(directories.get(sessionID));
    if (!pending.has(sessionID)) {
      const lookup = readSessionDirectory({ client, session, sdkVersion, sessionID })
        .catch(() => null)
        .then((directory) => {
          pending.delete(sessionID);
          if (directory) {
            directories.set(sessionID, directory);
            while (directories.size > SESSION_DIRECTORY_CACHE_LIMIT) directories.delete(directories.keys().next().value);
          }
          return directory;
        });
      pending.set(sessionID, lookup);
    }
    return pending.get(sessionID);
  };

  const instanceFor = (directory) => {
    const key = path.resolve(directory);
    if (!instances.has(key)) instances.set(key, GuaranaMemory({ directory: key, reviewRunner }));
    return instances.get(key);
  };

  // Runs `pick` on the session's project instance, or returns `fallback` when the
  // session's directory does not resolve.
  const forSession = async (sessionID, pick, fallback) => {
    const directory = await resolveDirectory(sessionID);
    if (!directory) return fallback;
    return pick(await instanceFor(directory));
  };

  // Tool metadata (description, args) is directory-independent. This template is
  // never executed; every call is routed to the caller's project instance.
  const template = await GuaranaMemory({ directory: os.tmpdir(), reviewRunner });
  const tool = {};
  for (const [name, definition] of Object.entries(template.tool)) {
    tool[name] = {
      ...definition,
      execute: async (args, context) => {
        const directory = await resolveDirectory(context?.sessionID);
        if (!directory) {
          return JSON.stringify({ error: 'session project directory unresolved; memory tool refused' });
        }
        return (await instanceFor(directory)).tool[name].execute(args, context);
      },
    };
  }

  return {
    tool,
    'experimental.chat.system.transform': (input, output) =>
      forSession(input?.sessionID, (m) => m['experimental.chat.system.transform'](input, output), undefined),
    'chat.message': (input, output) =>
      forSession(input?.sessionID, (m) => m['chat.message'](input, output), undefined),
    'session.created': (event) =>
      forSession(eventSessionID(event), (m) => m['session.created'](event), undefined),
    'session.idle': (event) =>
      forSession(eventSessionID(event), (m) => m['session.idle'](event), undefined),
  };
};

async function setupGuaranaMemory(ctx) {
  const hooks = await GuaranaMemoryRouter({ session: ctx.session, sdkVersion: 'v2' });
  await ctx.tool.transform((editor) => {
    for (const [name, definition] of Object.entries(hooks.tool)) {
      editor.add({
        name,
        description: definition.description,
        input: {
          type: 'object',
          properties: definition.args,
          additionalProperties: false,
        },
        execute: async (input, context) => ({
          content: await definition.execute(input, context),
        }),
      });
    }
  });

  await ctx.session.hook('prompt', async (event) => {
    await hooks['chat.message'](
      { sessionID: event.sessionID, messageID: event.messageID, agent: event.agent, role: 'user' },
      { message: { id: event.messageID, agent: event.agent, role: 'user' }, parts: [{ type: 'text', text: event.prompt?.text || '' }] },
    );
  });

  await ctx.session.hook('context', async (event) => {
    const output = { system: [] };
    await hooks['experimental.chat.system.transform'](
      { sessionID: event.sessionID, agent: event.agent },
      output,
    );
    event.system ??= [];
    const existing = new Set((event.system || []).map((item) => item?.text || ''));
    for (const text of output.system) {
      if (![...existing].some((value) => value.includes(text))) {
        event.system.push({ type: 'text', text });
      }
    }
  });

  const controller = new AbortController();
  void (async () => {
    try {
      for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
        const handler = hooks[event.type];
        if (handler) await handler(event);
      }
    } catch {
      // Memory lifecycle observation must not affect the host runtime.
    }
  })();
  return () => controller.abort();
}

export default {
  id: 'guarana.memory',
  setup: setupGuaranaMemory,
  // V1 calls server(ctx); V2 calls setup(ctx).
  server: async (ctx = {}) => GuaranaMemoryRouter({ client: ctx.client, sdkVersion: 'v1' }),
};
