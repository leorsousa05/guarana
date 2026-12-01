const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { MEMORY, renderDetailedHelp } = require('../command-metadata.js');
const { stdoutLine, stderrLine, writeStdout } = require('../lib/io.js');
const { parseMemoryArgs } = require('./memory-args.js');

// Engine lives at repo-root memory/ in-repo, or at cli/memory/ in the bundle.
function engineDir() {
  const inRepo = path.join(__dirname, '..', '..', 'memory');
  if (fs.existsSync(path.join(inRepo, 'vault.js'))) return inRepo;
  const bundled = path.join(__dirname, '..', 'memory');
  if (fs.existsSync(path.join(bundled, 'vault.js'))) return bundled;
  throw new Error('memory engine not found (looked in repo memory/ and bundled cli/memory/)');
}

let enginePromise = null;
async function engine() {
  if (!enginePromise) {
    const dir = engineDir();
    enginePromise = Promise.all([
      import(pathToFileURL(path.join(dir, 'vault.js')).href),
      import(pathToFileURL(path.join(dir, 'graph.js')).href),
      import(pathToFileURL(path.join(dir, 'search.js')).href),
      import(pathToFileURL(path.join(dir, 'tools.js')).href),
      import(pathToFileURL(path.join(dir, 'compact.js')).href),
    ]).then(([vault, graph, search, tools, compact]) => ({ vault, graph, search, tools, compact }));
  }
  return enginePromise;
}

const MEMORY_HELP = renderDetailedHelp(MEMORY);

function fail(msg) {
  throw new Error(msg);
}

function requireVault(vaultDir) {
  if (!fs.existsSync(path.join(vaultDir, 'nodes.jsonl'))) {
    fail(`memory vault not initialized at ${vaultDir} — run \`guarana memory init\` first`);
  }
}

async function searchMemory(parsed, vaultDir, searchVault, context = {}) {
  if (Array.isArray(parsed)) parsed = parseMemoryArgs(parsed);
  const results = await searchVault(vaultDir, parsed.options);
  if (!results.length) {
    stdoutLine(context, 'no confirmed matches');
    return;
  }
  for (const n of results) {
    stdoutLine(context, `[${n.type}] ${n.id} (${new Date(n.ts).toISOString()})${n.score ? ` score=${n.score.toFixed(3)}` : ''}`);
    if (n.summary) stdoutLine(context, `  ${n.summary}`);
  }
  stdoutLine(context, `${results.length} confirmed match(es)`);
}

async function memoryIndex(action, vaultDir, graph, context) {
  const [providerModule, storeModule, orchestratorSettings] = await Promise.all([
    import(pathToFileURL(path.join(engineDir(), 'embedding-provider.js')).href),
    import(pathToFileURL(path.join(engineDir(), 'vector-store.js')).href),
    import(pathToFileURL(path.join(__dirname, '..', '..', 'orchestrator', 'workflow-settings.js')).href),
  ]);
  const effective = orchestratorSettings.readWorkflowSettings({ directory: process.cwd() }).effective;
  const memory = effective.memory || {};
  const recall = memory.recall || {};
  const kind = recall.embeddingProvider || 'ollama';
  const model = recall.embeddingModel || 'bge-m3';
  const endpoint = memory.embeddingEndpoint || undefined;
  const authorized = memory.remoteEmbeddingsAuthorized === true;
  const loopback = (value) => {
    try { const host = new URL(value).hostname.toLowerCase(); return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host); }
    catch { return false; }
  };
  const remoteBlocked = (kind === 'openai-compatible' && (!authorized || !endpoint))
    || (kind === 'ollama' && endpoint && !loopback(endpoint) && !authorized);
  const endpointIdentity = endpoint ? require('crypto').createHash('sha256').update(endpoint).digest('hex') : 'default';
  const indexFile = path.join(vaultDir, 'recall-vectors',
    `${kind}-${require('crypto').createHash('sha256').update(`${model}::${endpointIdentity}`).digest('hex').slice(0, 16)}.json`);
  const records = graph.listNodes(vaultDir).filter((node) =>
    node.status === 'confirmed' && (node.scope === undefined || node.scope === 'project')
    && ['decision', 'bug', 'solution', 'refactor'].includes(node.type))
    .map((node) => ({ id: node.id, status: node.status, text: [node.intent, node.summary, ...(node.tags || [])].filter(Boolean).join('\n') }));
  const store = storeModule.createVectorStore({
    filePath: indexFile,
    provider: { provider: kind, model, embed: async () => { throw new Error('provider unavailable'); } },
  });
  const counts = store.inspect(records);
  stdoutLine(context, `index: indexed ${counts.indexed}, pending ${counts.pending}, stale ${counts.stale}, integrity ${counts.integrity}, bytes ${counts.bytes}`);
  if (action === 'status') return;
  if (action === 'check' || action === 'diagnose' || action === 'rebuild') {
    let health = { available: false };
    let latency = null;
    let provider = null;
    if (remoteBlocked) {
      stdoutLine(context, `provider: unavailable (${kind === 'openai-compatible' ? 'remote_not_authorized' : 'remote_ollama_not_authorized'})`);
    } else {
      try {
        provider = providerModule.createEmbeddingProvider({
          kind, model, baseUrl: endpoint, authorized: kind !== 'openai-compatible' || authorized,
          apiKey: kind === 'openai-compatible' ? process.env.GUARANA_EMBEDDING_API_KEY : undefined,
          timeoutMs: recall.timeoutMs,
        });
        const started = Date.now();
        health = await provider.health();
        latency = Date.now() - started;
        stdoutLine(context, `provider: ${health.available ? 'available' : 'unavailable'} (${kind}/${model}${health.identity?.dimension ? `/dimension ${health.identity.dimension}` : ''}${latency !== null ? `, ${latency}ms` : ''})`);
      } catch {
        stdoutLine(context, `provider: unavailable (${kind}/${model})`);
      }
    }
    if (action === 'rebuild') {
      if (!health.available || !provider) {
        stdoutLine(context, 'rebuild: skipped; provider unavailable');
        return;
      }
      const realStore = storeModule.createVectorStore({ filePath: indexFile, provider, concurrency: recall.concurrency });
      const result = await realStore.rebuild(records);
      stdoutLine(context, `rebuild: indexed ${result.indexed}, skipped ${result.skipped}`);
    } else if (action === 'diagnose') {
      stdoutLine(context, `fallback: ${recall.strategy === 'lexical' || !recall.strategy ? 'lexical (configured)' : 'lexical fallback available'}`);
      if (counts.pending) stdoutLine(context, `action: run \`guarana memory index rebuild\` to index pending eligible memories`);
      if (counts.stale) stdoutLine(context, 'action: rebuild to remove stale derived entries');
      if (counts.integrity === 'identity-mismatch') stdoutLine(context, 'action: rebuild because the stored provider/model differs from configuration');
      if (!health.available) stdoutLine(context, 'action: check provider availability and global authorization/endpoint settings');
    }
  }
}

async function run(args, context = {}) {
  const { vault, graph, search, tools, compact } = await engine();
  const vaultDir = vault.projectVaultDir(process.cwd());
  const parsed = parseMemoryArgs(args);

  switch (parsed.command) {
    case 'help':
      writeStdout(context, MEMORY_HELP);
      break;
    case 'init': {
      const existed = fs.existsSync(path.join(vaultDir, 'nodes.jsonl'));
      vault.initVault(process.cwd());
      stdoutLine(context, `${existed ? 'memory vault already initialized' : 'initialized memory vault'} at ${vaultDir}`);
      break;
    }
    case 'status': {
      requireVault(vaultDir);
      const nodes = graph.listNodes(vaultDir);
      const edges = graph.listEdges(vaultDir);
      const drafts = nodes.filter((n) => n.status === 'draft').length;
      const cfg = vault.loadConfig(vaultDir);
      stdoutLine(context, `vault: ${vaultDir}`);
      stdoutLine(context, `nodes: ${nodes.length} (${drafts} draft, ${nodes.length - drafts} confirmed)`);
      stdoutLine(context, `edges: ${edges.length}`);
      if (cfg.maxNodes != null && nodes.length > cfg.maxNodes) {
        stdoutLine(context, `WARNING: node count (${nodes.length}) exceeds maxNodes (${cfg.maxNodes}). Run \`guarana memory compact\` or \`guarana memory prune\`.`);
      }
      break;
    }
    case 'index': {
      requireVault(vaultDir);
      try { await memoryIndex(parsed.action, vaultDir, graph, context); }
      catch (error) { stdoutLine(context, `index operation unavailable: ${error.message}`); }
      break;
    }
    case 'search': {
      requireVault(vaultDir);
      await searchMemory(parsed, vaultDir, search.searchVault, context);
      break;
    }
    case 'export': {
      requireVault(vaultDir);
      const { file } = parsed;
      const data = vault.exportVault(vaultDir, file);
      stdoutLine(context, `exported ${data.nodes.length} nodes, ${data.edges.length} edges -> ${file}`);
      break;
    }
    case 'import': {
      const { file } = parsed;
      if (!fs.existsSync(file)) fail(`file not found: ${file}`);
      const { nodes, edges } = vault.importVault(vaultDir, file);
      vault.initVault(process.cwd());
      stdoutLine(context, `imported ${nodes} nodes, ${edges} edges from ${file}`);
      break;
    }
    case 'compact': {
      requireVault(vaultDir);
      const r = compact.compactVault(vaultDir, parsed.options);
      stdoutLine(context, `legacy memory preserved; no atoms or supernodes changed (${r.remaining} atom node(s))`);
      break;
    }
    case 'prune': {
      requireVault(vaultDir);
      const { keep } = parsed;
      const nodes = graph.listNodes(vaultDir);
      const draftAtoms = nodes
        .filter((n) => n.type === 'atom' && n.status === 'draft');
      stdoutLine(context, `legacy draft atoms preserved; nothing pruned (${draftAtoms.length} draft atom node(s), keep ${keep})`);
      break;
    }
    case 'review': {
      requireVault(vaultDir);
      if (parsed.mode === 'list') {
        const drafts = graph.listNodes(vaultDir)
          .filter((n) => n.status === 'draft')
          .sort((a, b) => b.ts - a.ts); // most recent first
        if (!drafts.length) {
          stdoutLine(context, 'no draft nodes');
          break;
        }
        for (const n of drafts) {
          stdoutLine(context, `[${n.type}] ${n.id} (${new Date(n.ts).toISOString()})${n.intent ? `\n  ${n.intent}` : ''}`);
        }
        stdoutLine(context, `${drafts.length} draft node(s)`);
        break;
      }
      const { id, action, edits } = parsed;
      const opts = { id, action };
      if (edits) opts.edits = edits;
      let result;
      try {
        result = await tools.memoryReviewDraft(vaultDir, opts);
      } catch (err) {
        fail(err.message);
      }
      if (action === 'discard') {
        stdoutLine(context, `discarded draft node ${id}`);
      } else {
        stdoutLine(context, `confirmed draft node ${id} (${result.node.type})`);
      }
      break;
    }
    case 'proposals': {
      const queuePath = path.join(__dirname, '..', 'memory', 'learning-review-queue.js');
      const queue = await import(pathToFileURL(queuePath).href);
      if (parsed.action === 'list') {
        const entries = queue.listLearningReviewProposals(process.cwd());
        if (!entries.length) stdoutLine(context, 'no learning-review proposals');
        for (const entry of entries) {
          stdoutLine(context, `${entry.id} [${entry.status}] ${entry.proposal.action}: ${entry.proposal.reason}`);
        }
      } else {
        const entry = parsed.action === 'approve'
          ? await queue.acceptLearningReviewProposal(process.cwd(), parsed.id)
          : queue.rejectLearningReviewProposal(process.cwd(), parsed.id);
        stdoutLine(context, `${parsed.action === 'approve' ? 'applied' : 'rejected'} learning-review proposal ${parsed.id}${entry.status ? ` (${entry.status})` : ''}`);
      }
      break;
    }
    case 'delete': {
      const scopedVault = parsed.scope === 'global'
        ? vault.userVaultDir()
        : vault.projectVaultDir(process.cwd());
      requireVault(scopedVault);
      try {
        await tools.memoryDeleteNode(scopedVault, parsed);
      } catch (err) {
        fail(err.message);
      }
      stdoutLine(context, `deleted confirmed memory node ${parsed.id}`);
      break;
    }
    default:
      stderrLine(context, `unknown memory command: ${parsed.command}`);
      writeStdout(context, MEMORY_HELP);
      return 1;
  }
  return 0;
}

module.exports = { run, searchMemory };
