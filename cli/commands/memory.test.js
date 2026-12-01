// CLI command tests for `guarana memory …`. Faithful end-to-end: spawn the
// real bin/guarana.js against a temp project cwd, then assert on exit code and
// stdout. Uses the in-repo engine via the CLI's own engineDir() resolution.
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const { pathToFileURL } = require('node:url');
const { searchMemory } = require('./memory.js');

const BIN = path.join(__dirname, '..', '..', 'bin', 'guarana.js');
const MEMORY_COMMAND = path.join(__dirname, 'memory.js');
const QUEUE_RUNTIME = path.join(__dirname, '..', 'memory', 'learning-review-queue.js');

function runResult(args, cwd, env = {}) {
  return spawnSync(process.execPath, [BIN, 'memory', ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: path.join(tmp, 'home'),
      XDG_CONFIG_HOME: path.join(tmp, 'xdg-config'),
      ...env,
    },
  });
}

function run(args, cwd, env) {
  const res = runResult(args, cwd, env);
  assert.equal(res.status, 0, `exit != 0 for: memory ${args.join(' ')}\nstdout: ${res.stdout}\nstderr: ${res.stderr}`);
  return res.stdout;
}

async function runInProcess(args, project, env) {
  const previousCwd = process.cwd();
  const previousHome = process.env.HOME;
  const previousXdg = process.env.XDG_CONFIG_HOME;
  const stdout = new PassThrough();
  let output = '';
  stdout.on('data', (chunk) => { output += chunk; });
  try {
    process.chdir(project);
    if (env.HOME) process.env.HOME = env.HOME;
    if (env.XDG_CONFIG_HOME) process.env.XDG_CONFIG_HOME = env.XDG_CONFIG_HOME;
    const { run: execute } = require('./memory.js');
    await execute(args, { stdout, stderr: new PassThrough() });
    return output;
  } finally {
    process.chdir(previousCwd);
    if (previousHome === undefined) delete process.env.HOME; else process.env.HOME = previousHome;
    if (previousXdg === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = previousXdg;
  }
}

function listNodes(cwd) {
  const file = path.join(cwd, '.guarana', 'memory', 'nodes.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function writeNode(cwd, node) {
  fs.appendFileSync(
    path.join(cwd, '.guarana', 'memory', 'nodes.jsonl'),
    JSON.stringify(node) + '\n',
    'utf8'
  );
}

let tmp;
function cwd() {
  return path.join(tmp, 'proj');
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-cli-mem-'));
  fs.mkdirSync(cwd(), { recursive: true });
  run(['init'], cwd());
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('guarana memory init', () => {
  it('creates the vault idempotently and records .gitignore entry once', () => {
    const gi = fs.readFileSync(path.join(cwd(), '.gitignore'), 'utf8');
    assert.ok(gi.split('\n').includes('.guarana/memory/'));
    const out = run(['init'], cwd()); // second call
    assert.ok(/already initialized/.test(out));
    const gi2 = fs.readFileSync(path.join(cwd(), '.gitignore'), 'utf8');
    assert.equal(gi2.split('.guarana/memory/').length - 1, 1);
  });
});

describe('guarana memory status', () => {
  it('reports node/edge counts with draft vs confirmed breakdown', () => {
    writeNode(cwd(), { id: 'mem-a', type: 'decision', status: 'confirmed', ts: 1, intent: 'x' });
    writeNode(cwd(), { id: 'mem-b', type: 'atom', status: 'draft', ts: 2, intent: 'y' });
    const out = run(['status'], cwd());
    assert.ok(/nodes: 2 \(1 draft, 1 confirmed\)/.test(out));
    assert.ok(/edges: 0/.test(out));
  });

  it('warns when node count exceeds maxNodes', () => {
    fs.writeFileSync(
      path.join(cwd(), '.guarana', 'memory', 'config.json'),
      JSON.stringify({ maxNodes: 1 }) + '\n'
    );
    writeNode(cwd(), { id: 'mem-a', type: 'decision', status: 'confirmed', ts: 1, intent: 'x' });
    writeNode(cwd(), { id: 'mem-b', type: 'atom', status: 'confirmed', ts: 2, intent: 'y' });
    const out = run(['status'], cwd());
    assert.ok(/WARNING: node count/.test(out));
    assert.ok(/maxNodes/.test(out));
  });
});

describe('guarana memory index operations', () => {
  it('reports an offline index without contacting the configured provider', () => {
    const home = path.join(tmp, 'offline-home');
    const globalConfig = path.join(home, '.config', 'guarana');
    fs.mkdirSync(globalConfig, { recursive: true });
    fs.writeFileSync(path.join(globalConfig, 'workflow.json'), JSON.stringify({
      memory: { embeddingEndpoint: 'http://127.0.0.1:1', remoteEmbeddingsAuthorized: true },
    }));
    writeNode(cwd(), { id: 'indexable', type: 'decision', scope: 'project', status: 'confirmed', intent: 'Index this', summary: 'Summary', tags: ['safe'] });
    const out = run(['index', 'status'], cwd(), { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') });
    assert.match(out, /indexed 0, pending 1/);
    assert.match(out, /integrity new, bytes 0/);
    assert.doesNotMatch(out, /provider:/);
  });

  it('checks and explicitly rebuilds with the provider, using eligible project fields only', async () => {
    const requests = [];
    const server = http.createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      requests.push(JSON.parse(body));
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ embeddings: [[0.2, 0.8]] }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const endpoint = `http://127.0.0.1:${server.address().port}`;
      const home = path.join(tmp, 'rebuild-home');
      const globalConfig = path.join(home, '.config', 'guarana');
      fs.mkdirSync(globalConfig, { recursive: true });
      fs.writeFileSync(path.join(globalConfig, 'workflow.json'), JSON.stringify({
        memory: { embeddingEndpoint: endpoint, remoteEmbeddingsAuthorized: true },
      }));
      writeNode(cwd(), { id: 'eligible', type: 'solution', scope: 'project', status: 'confirmed', intent: 'Intent only', summary: 'Summary only', tags: ['tag-only'] });
      writeNode(cwd(), { id: 'draft', type: 'solution', scope: 'project', status: 'draft', intent: 'must not embed' });
      const env = { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') };
      assert.match(await runInProcess(['index', 'check'], cwd(), env), /provider: available \(ollama\/bge-m3\/dimension 2/);
      assert.match(await runInProcess(['index', 'rebuild'], cwd(), env), /rebuild: indexed 1/);
      const indexFile = fs.readdirSync(path.join(cwd(), '.guarana', 'memory', 'recall-vectors'))[0];
      const persisted = fs.readFileSync(path.join(cwd(), '.guarana', 'memory', 'recall-vectors', indexFile), 'utf8');
      assert.doesNotMatch(persisted, /Intent only|Summary only|tag-only/);
      assert.ok(requests.some((request) => request.input?.[0] === 'Intent only\nSummary only\ntag-only'));
      assert.ok(!requests.some((request) => request.input?.[0].includes('must not embed')));
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('blocks a remote-compatible provider without global authorization', () => {
    const home = path.join(tmp, 'remote-home');
    const globalConfig = path.join(home, '.config', 'guarana');
    fs.mkdirSync(globalConfig, { recursive: true });
    fs.writeFileSync(path.join(globalConfig, 'workflow.json'), JSON.stringify({
      memory: { embeddingEndpoint: 'https://embedding.invalid', recall: { embeddingProvider: 'openai-compatible' } },
    }));
    const out = run(['index', 'check'], cwd(), { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') });
    assert.match(out, /provider: unavailable \(remote_not_authorized\)/);
  });
});

describe('guarana memory search', () => {
  it('passes the project filter to the search service as opts.project', async () => {
    let receivedOptions;
    const searchVault = async (_vaultDir, opts) => {
      receivedOptions = opts;
      return [];
    };

    await searchMemory(['search', '--project', 'HASH'], '/test-vault', searchVault);

    assert.equal(receivedOptions.project, 'HASH');
  });

  it('returns only confirmed nodes; drafts never appear', () => {
    writeNode(cwd(), { id: 'mem-c', type: 'decision', status: 'confirmed', ts: 5, intent: 'used storage for memory', summary: 'append-friendly', tags: ['storage'] });
    writeNode(cwd(), { id: 'mem-d', type: 'atom', status: 'draft', ts: 6, intent: 'draft must not show', summary: 'hidden', tags: ['storage'] });
    const out = run(['search', 'storage'], cwd());
    assert.ok(out.includes('mem-c'));
    assert.ok(!out.includes('mem-d'));
    assert.ok(/1 confirmed match/.test(out));
  });

  it('matches accented content by folded query (multilingual PT/EN)', () => {
    writeNode(cwd(), { id: 'mem-e', type: 'bug', status: 'confirmed', ts: 7, intent: 'entendido sem resolução', summary: 'decidimos sobre resolução e armazenamento', tags: ['pt'] });
    const out = run(['search', 'resolucao'], cwd());
    assert.ok(out.includes('mem-e'));
  });
});

describe('guarana memory review', () => {
  it('requires an explicit project type conversion, then the draft becomes searchable', () => {
    writeNode(cwd(), { id: 'mem-c', type: 'atom', status: 'draft', ts: 10, intent: 'pending thing', tags: ['storage'] });
    const list = run(['review', '--list'], cwd());
    assert.ok(list.includes('mem-c'));
    assert.ok(/1 draft node\(s\)/.test(list));

    const nodesFile = path.join(cwd(), '.guarana', 'memory', 'nodes.jsonl');
    const before = fs.readFileSync(nodesFile);
    const implicit = runResult(['review', 'mem-c', '--confirm', '--intent', 'confirmed intent'], cwd());
    assert.equal(implicit.status, 1);
    assert.match(implicit.stderr, /explicit project type conversion/);
    assert.deepEqual(fs.readFileSync(nodesFile), before);

    run(['review', 'mem-c', '--confirm', '--type', 'decision', '--intent', 'confirmed intent'], cwd());
    const n = listNodes(cwd()).find((x) => x.id === 'mem-c');
    assert.equal(n.status, 'confirmed');
    assert.equal(n.type, 'decision');
    assert.equal(n.scope, 'project');
    assert.equal(n.intent, 'confirmed intent');
    assert.ok(run(['search', 'storage'], cwd()).includes('mem-c'));
    const list2 = run(['review', '--list'], cwd());
    assert.ok(/no draft nodes/.test(list2));
  });

  it('discards a draft node and its edges', () => {
    writeNode(cwd(), { id: 'mem-a', type: 'atom', status: 'draft', ts: 10, intent: 'x' });
    writeNode(cwd(), { id: 'mem-b', type: 'atom', status: 'confirmed', ts: 11, intent: 'y' });
    fs.appendFileSync(
      path.join(cwd(), '.guarana', 'memory', 'edges.jsonl'),
      JSON.stringify({ from: 'mem-a', to: 'mem-b', rel: 'caused-by', ts: 12 }) + '\n'
    );
    run(['review', 'mem-a', '--discard'], cwd());
    const nodes = listNodes(cwd());
    assert.ok(!nodes.some((x) => x.id === 'mem-a'));
    const edges = fs.readFileSync(path.join(cwd(), '.guarana', 'memory', 'edges.jsonl'), 'utf8');
    assert.ok(!edges.includes('mem-a'));
  });
});

describe('guarana memory proposals', () => {
  it('lists proposals, applies/rejects exact IDs, and keeps replayed or stale skill proposals unapplied', async () => {
    const queue = await import(pathToFileURL(QUEUE_RUNTIME).href);
    const { createSkill } = await import(pathToFileURL(path.join(__dirname, '..', 'skill-engine', 'index.js')).href);
    const memoryProposal = queue.enqueueLearningReviewProposal(cwd(), {
      action: 'save_memory',
      reason: 'CLI approval test',
      memory: { type: 'solution', intent: 'CLI approved proposal', summary: 'The exact queued proposal is applied.', tags: ['cli'] },
    });
    const rejectedSkill = queue.enqueueLearningReviewProposal(cwd(), {
      action: 'create_skill',
      reason: 'CLI rejection test',
      skill: { name: 'cli-rejected-proposal', description: 'A rejected skill proposal.', category: 'general', scope: 'project', content: 'Must not be written.' },
    });
    const homeDir = path.join(tmp, 'home');
    fs.mkdirSync(homeDir, { recursive: true });
    const created = createSkill({
      projectDir: cwd(), homeDir, scope: 'project',
      name: 'cli-stale-proposal', description: 'Existing skill for stale update test.', category: 'general',
      content: '# Existing skill\n',
    });
    assert.equal(created.error, undefined);
    const staleSkill = queue.enqueueLearningReviewProposal(cwd(), {
      action: 'update_skill',
      reason: 'CLI stale update test',
      skill: {
        name: 'cli-stale-proposal', description: 'Stale update.', category: 'general', scope: 'project',
        expectedRevision: '0'.repeat(64), content: '# Stale replacement\n',
      },
    });

    const listed = run(['proposals', '--list'], cwd());
    assert.match(listed, new RegExp(memoryProposal.id));
    assert.match(listed, new RegExp(rejectedSkill.id));
    assert.match(listed, new RegExp(staleSkill.id));

    assert.match(run(['proposals', '--approve', memoryProposal.id], cwd()), /applied/);
    assert.equal(listNodes(cwd()).some((node) => node.intent === 'CLI approved proposal'), true);
    assert.match(run(['proposals', '--reject', rejectedSkill.id], cwd()), /rejected/);
    const replay = runResult(['proposals', '--approve', rejectedSkill.id], cwd());
    assert.notEqual(replay.status, 0);
    assert.match(replay.stderr, /expected pending/);
    const stale = runResult(['proposals', '--approve', staleSkill.id], cwd());
    assert.notEqual(stale.status, 0);
    assert.match(stale.stderr, /stale|revision|changed/i);
    assert.equal(queue.listLearningReviewProposals(cwd()).find((entry) => entry.id === staleSkill.id).status, 'pending');
    assert.equal(fs.existsSync(path.join(cwd(), '.opencode', 'skills', 'cli-rejected-proposal')), false);
  });
});

describe('guarana memory delete', () => {
  const projectEdgesFile = () => path.join(cwd(), '.guarana', 'memory', 'edges.jsonl');

  it('requires confirmation, exact ID, and scope; wrong scope, unknown IDs, and drafts stay untouched', () => {
    writeNode(cwd(), { id: 'mem-confirmed-delete', type: 'decision', status: 'confirmed', scope: 'project', ts: 10, intent: 'x' });
    writeNode(cwd(), { id: 'mem-draft-delete', type: 'atom', status: 'draft', scope: 'project', ts: 11, intent: 'y' });

    for (const [args, diagnostic] of [
      [['delete', 'mem-confirmed-delete'], 'requires --scope project|global'],
      [['delete', 'mem-confirmed-delete', '--scope', 'project'], 'requires explicit --confirm'],
    ]) {
      const result = runResult(args, cwd());
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, new RegExp(diagnostic.replace(/[|]/g, '\\|')));
    }

    const isolatedHome = path.join(tmp, 'home');
    const isolatedGlobalVault = path.join(isolatedHome, '.config', 'guarana', 'memory');
    assert.ok(path.resolve(isolatedGlobalVault).startsWith(`${path.resolve(tmp)}${path.sep}`));
    assert.notEqual(path.resolve(isolatedHome), path.resolve(os.homedir()));
    fs.mkdirSync(isolatedGlobalVault, { recursive: true });
    fs.writeFileSync(path.join(isolatedGlobalVault, 'nodes.jsonl'), '');

    for (const id of ['mem-confirmed-delete', 'mem-draft-delete', 'mem-unknown']) {
      const result = runResult(['delete', id, '--scope', 'global', '--confirm'], cwd());
      assert.equal(result.status, 1);
      assert.match(result.stderr, /unknown node id/);
    }
    const draft = runResult(['delete', 'mem-draft-delete', '--scope', 'project', '--confirm'], cwd());
    assert.equal(draft.status, 1);
    assert.match(draft.stderr, /not confirmed/);
    assert.deepEqual(listNodes(cwd()).map((node) => node.id), ['mem-confirmed-delete', 'mem-draft-delete']);
  });

  it('deletes a confirmed project node and all its incident edges', () => {
    writeNode(cwd(), { id: 'mem-delete-target', type: 'decision', status: 'confirmed', scope: 'project', ts: 10, intent: 'target' });
    writeNode(cwd(), { id: 'mem-delete-retained', type: 'bug', status: 'confirmed', scope: 'project', ts: 11, intent: 'retained' });
    fs.writeFileSync(projectEdgesFile(), [
      { from: 'mem-delete-target', to: 'mem-delete-retained', rel: 'fixes', ts: 1 },
      { from: 'mem-delete-retained', to: 'mem-delete-target', rel: 'relates-to', ts: 2 },
      { from: 'mem-delete-retained', to: 'mem-delete-retained', rel: 'depends-on', ts: 3 },
    ].map((edge) => JSON.stringify(edge)).join('\n') + '\n');

    const out = run(['delete', 'mem-delete-target', '--scope', 'project', '--confirm'], cwd());
    assert.match(out, /deleted confirmed memory node mem-delete-target/);
    assert.deepEqual(listNodes(cwd()).map((node) => node.id), ['mem-delete-retained']);
    const edges = fs.readFileSync(projectEdgesFile(), 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(edges.map((edge) => edge.from), ['mem-delete-retained']);
  });

  it('deletes from an explicitly selected temporary global vault without initializing a missing one', () => {
    const home = path.join(tmp, 'delete-home');
    const globalVault = path.join(home, '.config', 'guarana', 'memory');
    fs.mkdirSync(globalVault, { recursive: true });
    fs.writeFileSync(path.join(globalVault, 'nodes.jsonl'), JSON.stringify({
      id: 'mem-global-delete', type: 'preference', status: 'confirmed', scope: 'global', ts: 1, intent: 'private', summary: 'private text',
    }) + '\n');
    fs.writeFileSync(path.join(globalVault, 'edges.jsonl'), '');

    const out = run(['delete', 'mem-global-delete', '--scope', 'global', '--confirm'], cwd(), { HOME: home });
    assert.match(out, /deleted confirmed memory node mem-global-delete/);
    assert.equal(fs.readFileSync(path.join(globalVault, 'nodes.jsonl'), 'utf8'), '');
    assert.equal(fs.existsSync(path.join(home, '.config', 'guarana', 'memory', 'config.json')), false);
  });
});

describe('guarana memory export / import', () => {
  it('exports a JSON file and imports it into a fresh vault identically', () => {
    writeNode(cwd(), { id: 'mem-1', type: 'decision', status: 'confirmed', ts: 1, intent: 'x' });
    writeNode(cwd(), { id: 'mem-2', type: 'bug', status: 'draft', ts: 2, intent: 'y' });
    const outFile = path.join(tmp, 'vault-export.json');
    run(['export', outFile], cwd());
    const parsed = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(parsed.nodes.length, 2);

    const fresh = path.join(tmp, 'fresh');
    fs.mkdirSync(fresh, { recursive: true });
    fs.writeFileSync(path.join(fresh, '.gitignore'), '');
    const out2 = run(['init'], fresh);
    run(['import', outFile], fresh);
    const freshNodes = listNodes(fresh);
    assert.equal(freshNodes.length, 2);
    assert.ok(freshNodes.some((x) => x.id === 'mem-1' && x.status === 'confirmed'));
    assert.ok(out2.includes('initialized'));
  });

  it('rejects an invalid archive without initializing or writing the project vault', () => {
    const uninitialized = path.join(tmp, 'uninitialized-import');
    fs.mkdirSync(uninitialized);
    const archive = path.join(tmp, 'invalid-project-archive.json');
    fs.writeFileSync(archive, JSON.stringify({
      version: 1,
      exportedAt: '2026-10-25T00:00:00.000Z',
      nodes: [{
        id: 'global-preference',
        type: 'preference',
        status: 'confirmed',
        scope: 'global',
        category: 'workflow',
        ts: 1,
      }],
      edges: [],
    }));

    const result = runResult(['import', archive], uninitialized);

    assert.equal(result.status, 1);
    assert.match(result.stderr, /project archive node.scope/);
    assert.equal(fs.existsSync(path.join(uninitialized, '.guarana')), false);
    assert.equal(fs.existsSync(path.join(uninitialized, '.gitignore')), false);
  });
});

describe('guarana memory compact / prune', () => {
  it('compact is a byte-preserving no-op for legacy atoms and supernodes', () => {
    for (let i = 0; i < 5; i++) writeNode(cwd(), { id: `atom-${i}`, type: 'atom', status: 'confirmed', ts: i, intent: `a${i}`, summary: `lesson ${i}` });
    writeNode(cwd(), { id: 'legacy-supernode', type: 'supernode', status: 'confirmed', ts: 6, summary: 'supernode summarizing 1 atom node(s) ts range: 1..1' });
    const edgesFile = path.join(cwd(), '.guarana', 'memory', 'edges.jsonl');
    fs.writeFileSync(edgesFile, JSON.stringify({ from: 'atom-0', to: 'legacy-supernode', rel: 'summarizes', ts: 7 }) + '\n');
    const nodesFile = path.join(cwd(), '.guarana', 'memory', 'nodes.jsonl');
    const beforeNodes = fs.readFileSync(nodesFile);
    const beforeEdges = fs.readFileSync(edgesFile);
    const out = run(['compact', '--threshold', '2'], cwd());
    assert.match(out, /legacy memory preserved; no atoms or supernodes changed/);
    assert.deepEqual(fs.readFileSync(nodesFile), beforeNodes);
    assert.deepEqual(fs.readFileSync(edgesFile), beforeEdges);
    const nodes = listNodes(cwd());
    assert.equal(nodes.filter((x) => x.type === 'atom').length, 5);
    assert.equal(nodes.filter((x) => x.type === 'supernode').length, 1);
  });

  it('prune is a byte-preserving no-op for legacy draft atoms and their edges', () => {
    for (let i = 0; i < 4; i++) {
      writeNode(cwd(), { id: `draft-${i}`, type: 'atom', status: 'draft', ts: i, intent: `d${i}` });
    }
    writeNode(cwd(), { id: 'keep', type: 'atom', status: 'confirmed', ts: 100, intent: 'k' });
    writeNode(cwd(), { id: 'legacy-supernode', type: 'supernode', status: 'confirmed', ts: 101, summary: 'Keep me.' });
    const edgesFile = path.join(cwd(), '.guarana', 'memory', 'edges.jsonl');
    fs.writeFileSync(edgesFile, JSON.stringify({ from: 'draft-0', to: 'legacy-supernode', rel: 'summarizes', ts: 102 }) + '\n');
    const nodesFile = path.join(cwd(), '.guarana', 'memory', 'nodes.jsonl');
    const beforeNodes = fs.readFileSync(nodesFile);
    const beforeEdges = fs.readFileSync(edgesFile);
    const out = run(['prune', '--keep', '1'], cwd());
    assert.match(out, /legacy draft atoms preserved; nothing pruned/);
    assert.deepEqual(fs.readFileSync(nodesFile), beforeNodes);
    assert.deepEqual(fs.readFileSync(edgesFile), beforeEdges);
    const nodes = listNodes(cwd());
    assert.equal(nodes.filter((x) => x.type === 'atom' && x.status === 'draft').length, 4);
    assert.ok(nodes.some((x) => x.id === 'keep'));
    assert.ok(nodes.some((x) => x.id === 'legacy-supernode'));
  });
});

describe('guarana memory command failures', () => {
  it('reports an uninitialized vault once and exits 1', () => {
    const uninitialized = path.join(tmp, 'uninitialized');
    fs.mkdirSync(uninitialized);

    const result = runResult(['status'], uninitialized);

    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, `memory vault not initialized at ${path.join(uninitialized, '.guarana', 'memory')} — run \`guarana memory init\` first\n`);
  });

  it('reports invalid and missing flag values once and exits 1', () => {
    for (const [args, diagnostic] of [
      [['search', '--since', 'not-a-date'], 'invalid --since value: not-a-date'],
      [['search', '--since'], 'missing value for --since'],
    ]) {
      const result = runResult(args, cwd());

      assert.equal(result.status, 1, `unexpected status for: memory ${args.join(' ')}`);
      assert.equal(result.stdout, '');
      assert.equal(result.stderr, `${diagnostic}\n`);
    }
  });

  it('prints the unknown-subcommand diagnostic and detailed help, then exits 1', () => {
    const result = runResult(['not-a-subcommand'], cwd());

    assert.equal(result.status, 1);
    assert.equal(result.stderr, 'unknown memory command: not-a-subcommand\n');
    assert.equal(result.stdout, run(['--help'], cwd()));
  });

  it('does not call process.exit or mutate process.exitCode', () => {
    const source = fs.readFileSync(MEMORY_COMMAND, 'utf8');
    assert.doesNotMatch(source, /\bprocess\.(?:exit|exitCode)\b/);
  });
});
