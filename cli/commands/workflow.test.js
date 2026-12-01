'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const workflow = require('./workflow.js');
const { main } = require('../main.js');

function streams({ stdoutTTY = false, stderrTTY = false } = {}) {
  let stdout = '';
  let stderr = '';
  return {
    stdout: { isTTY: stdoutTTY, write: (chunk) => { stdout += chunk.toString(); } },
    stderr: { isTTY: stderrTTY, write: (chunk) => { stderr += chunk.toString(); } },
    output: () => ({ stdout, stderr }),
  };
}

async function isolated(callback) {
  const originalCwd = process.cwd();
  const originalEnv = { HOME: process.env.HOME, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-workflow-cli-'));
  const project = path.join(root, 'project');
  const xdg = path.join(root, 'xdg');
  fs.mkdirSync(project);
  process.env.HOME = path.join(root, 'home');
  process.env.XDG_CONFIG_HOME = xdg;
  process.chdir(project);
  try {
    await callback({ root, project, xdg });
  } finally {
    process.chdir(originalCwd);
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function invoke(args, streamOptions) {
  const output = streams(streamOptions);
  const status = await main(args, output);
  return { status, ...output.output() };
}

function parsedOutput(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

test('workflow read reports scoped partial settings, enabled defaults, and per-field sources', async () => {
  await isolated(async ({ project, xdg }) => {
    const projectAdvisor = path.join(project, '.guarana', 'advisor.json');
    const globalAdvisor = path.join(xdg, 'guarana', 'advisor.json');
    fs.mkdirSync(path.dirname(projectAdvisor), { recursive: true });
    fs.mkdirSync(path.dirname(globalAdvisor), { recursive: true });
    fs.writeFileSync(projectAdvisor, '{"project":"unchanged"}\n');
    fs.writeFileSync(globalAdvisor, '{"global":"unchanged"}\n');
    const advisorBefore = [fs.readFileSync(projectAdvisor), fs.readFileSync(globalAdvisor)];

    assert.deepEqual(parsedOutput(await invoke(['workflow', 'read'])), {
      scope: 'global',
      settings: {},
      effective: { specs: { enabled: true }, verify: { enabled: true }, memory: { preferenceInjectionBudgetTokens: null, remoteEmbeddingsAuthorized: false, recall: { enabled: true, maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 4000, minRelevance: 0.12, strategy: 'lexical', embeddingProvider: 'ollama', embeddingModel: 'bge-m3', candidateLimit: 20, minSimilarity: 0.65, fusion: 'rrf', timeoutMs: 500, batchSize: 8, concurrency: 1, triggers: { taskStart: true, taskResume: true, fileAccess: true, toolError: true, workflowTransition: true, workerDispatch: true, implementationFailure: true, verificationFailure: true, contextCompaction: true } } }, learningReview: { enabled: false, autoAccept: false }, advisor: { consultationPolicy: 'recommended', maxConsultationsPerTask: 3 } },
      sources: { specs: 'default', verify: 'default', memory: { preferenceInjectionBudgetTokens: 'default', remoteEmbeddingsAuthorized: 'default', recall: { enabled: 'default', maxMemoriesPerEvent: 'default', maxTokensPerInjection: 'default', maxTokensPerTask: 'default', minRelevance: 'default', strategy: 'default', embeddingProvider: 'default', embeddingModel: 'default', candidateLimit: 'default', minSimilarity: 'default', fusion: 'default', timeoutMs: 'default', batchSize: 'default', concurrency: 'default', triggers: { taskStart: 'default', taskResume: 'default', fileAccess: 'default', toolError: 'default', workflowTransition: 'default', workerDispatch: 'default', implementationFailure: 'default', verificationFailure: 'default', contextCompaction: 'default' } } }, learningReview: { enabled: 'default', autoAccept: 'default' }, advisor: { consultationPolicy: 'default', maxConsultationsPerTask: 'default' } },
    });
    const ttyRead = await invoke(['workflow', 'read'], { stdoutTTY: true, stderrTTY: true });
    assert.equal(ttyRead.status, 0);
    assert.equal(ttyRead.stdout, `${JSON.stringify(JSON.parse(ttyRead.stdout), null, 2)}\n`);
    assert.doesNotMatch(ttyRead.stdout, /\u001b\[/);
    assert.equal(ttyRead.stderr, '');

    assert.deepEqual(parsedOutput(await invoke(['workflow', 'read', '--project'])), {
      scope: 'project',
      settings: {},
      effective: { specs: { enabled: true }, verify: { enabled: true }, memory: { preferenceInjectionBudgetTokens: null, remoteEmbeddingsAuthorized: false, recall: { enabled: true, maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 4000, minRelevance: 0.12, strategy: 'lexical', embeddingProvider: 'ollama', embeddingModel: 'bge-m3', candidateLimit: 20, minSimilarity: 0.65, fusion: 'rrf', timeoutMs: 500, batchSize: 8, concurrency: 1, triggers: { taskStart: true, taskResume: true, fileAccess: true, toolError: true, workflowTransition: true, workerDispatch: true, implementationFailure: true, verificationFailure: true, contextCompaction: true } } }, learningReview: { enabled: false, autoAccept: false }, advisor: { consultationPolicy: 'recommended', maxConsultationsPerTask: 3 } },
      sources: { specs: 'default', verify: 'default', memory: { preferenceInjectionBudgetTokens: 'default', remoteEmbeddingsAuthorized: 'default', recall: { enabled: 'default', maxMemoriesPerEvent: 'default', maxTokensPerInjection: 'default', maxTokensPerTask: 'default', minRelevance: 'default', strategy: 'default', embeddingProvider: 'default', embeddingModel: 'default', candidateLimit: 'default', minSimilarity: 'default', fusion: 'default', timeoutMs: 'default', batchSize: 'default', concurrency: 'default', triggers: { taskStart: 'default', taskResume: 'default', fileAccess: 'default', toolError: 'default', workflowTransition: 'default', workerDispatch: 'default', implementationFailure: 'default', verificationFailure: 'default', contextCompaction: 'default' } } }, learningReview: { enabled: 'default', autoAccept: 'default' }, advisor: { consultationPolicy: 'default', maxConsultationsPerTask: 'default' } },
    });
    assert.deepEqual([fs.readFileSync(projectAdvisor), fs.readFileSync(globalAdvisor)], advisorBefore);
    assert.equal(fs.existsSync(path.join(project, '.guarana', 'workflow.json')), false);
  });
});

test('workflow set and clear target only the selected scope and project clear restores inheritance', async () => {
  await isolated(async ({ project, xdg }) => {
    const globalFile = path.join(xdg, 'guarana', 'workflow.json');
    const projectFile = path.join(project, '.guarana', 'workflow.json');
    assert.deepEqual(await invoke(['workflow', 'set', 'specs', 'false']), {
      status: 0, stdout: 'saved workflow preference specs.enabled=false (global)\n', stderr: '',
    });
    assert.deepEqual(await invoke(['workflow', 'set', 'verify', 'false']), {
      status: 0, stdout: 'saved workflow preference verify.enabled=false (global)\n', stderr: '',
    });
    assert.deepEqual(await invoke(['workflow', 'set', 'memory.preferenceInjectionBudgetTokens', '4096']), {
      status: 0, stdout: 'saved workflow preference memory.preferenceInjectionBudgetTokens=4096 (global)\n', stderr: '',
    });
    assert.deepEqual(parsedOutput(await invoke(['workflow', 'read'])), {
      scope: 'global',
       settings: { specs: { enabled: false }, verify: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 4096 } },
         effective: { specs: { enabled: false }, verify: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 4096, remoteEmbeddingsAuthorized: false, recall: { enabled: true, maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 4000, minRelevance: 0.12, strategy: 'lexical', embeddingProvider: 'ollama', embeddingModel: 'bge-m3', candidateLimit: 20, minSimilarity: 0.65, fusion: 'rrf', timeoutMs: 500, batchSize: 8, concurrency: 1, triggers: { taskStart: true, taskResume: true, fileAccess: true, toolError: true, workflowTransition: true, workerDispatch: true, implementationFailure: true, verificationFailure: true, contextCompaction: true } } }, learningReview: { enabled: false, autoAccept: false }, advisor: { consultationPolicy: 'recommended', maxConsultationsPerTask: 3 } },
         sources: { specs: 'global', verify: 'global', memory: { preferenceInjectionBudgetTokens: 'global', remoteEmbeddingsAuthorized: 'default', recall: { enabled: 'default', maxMemoriesPerEvent: 'default', maxTokensPerInjection: 'default', maxTokensPerTask: 'default', minRelevance: 'default', strategy: 'default', embeddingProvider: 'default', embeddingModel: 'default', candidateLimit: 'default', minSimilarity: 'default', fusion: 'default', timeoutMs: 'default', batchSize: 'default', concurrency: 'default', triggers: { taskStart: 'default', taskResume: 'default', fileAccess: 'default', toolError: 'default', workflowTransition: 'default', workerDispatch: 'default', implementationFailure: 'default', verificationFailure: 'default', contextCompaction: 'default' } } }, learningReview: { enabled: 'default', autoAccept: 'default' }, advisor: { consultationPolicy: 'default', maxConsultationsPerTask: 'default' } },
    });
    assert.deepEqual(await invoke(['workflow', 'set', 'verify', 'true', '--project']), {
      status: 0, stdout: 'saved workflow preference verify.enabled=true (project)\n', stderr: '',
    });
    assert.deepEqual(await invoke(['workflow', 'set', 'memory.preferenceInjectionBudgetTokens', '1024', '--project']), {
      status: 0, stdout: 'saved workflow preference memory.preferenceInjectionBudgetTokens=1024 (project)\n', stderr: '',
    });

    assert.deepEqual(parsedOutput(await invoke(['workflow', 'read', '--project'])), {
      scope: 'project',
       settings: { verify: { enabled: true }, memory: { preferenceInjectionBudgetTokens: 1024 } },
         effective: { specs: { enabled: false }, verify: { enabled: true }, memory: { preferenceInjectionBudgetTokens: 1024, remoteEmbeddingsAuthorized: false, recall: { enabled: true, maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 4000, minRelevance: 0.12, strategy: 'lexical', embeddingProvider: 'ollama', embeddingModel: 'bge-m3', candidateLimit: 20, minSimilarity: 0.65, fusion: 'rrf', timeoutMs: 500, batchSize: 8, concurrency: 1, triggers: { taskStart: true, taskResume: true, fileAccess: true, toolError: true, workflowTransition: true, workerDispatch: true, implementationFailure: true, verificationFailure: true, contextCompaction: true } } }, learningReview: { enabled: false, autoAccept: false }, advisor: { consultationPolicy: 'recommended', maxConsultationsPerTask: 3 } },
         sources: { specs: 'global', verify: 'project', memory: { preferenceInjectionBudgetTokens: 'project', remoteEmbeddingsAuthorized: 'default', recall: { enabled: 'default', maxMemoriesPerEvent: 'default', maxTokensPerInjection: 'default', maxTokensPerTask: 'default', minRelevance: 'default', strategy: 'default', embeddingProvider: 'default', embeddingModel: 'default', candidateLimit: 'default', minSimilarity: 'default', fusion: 'default', timeoutMs: 'default', batchSize: 'default', concurrency: 'default', triggers: { taskStart: 'default', taskResume: 'default', fileAccess: 'default', toolError: 'default', workflowTransition: 'default', workerDispatch: 'default', implementationFailure: 'default', verificationFailure: 'default', contextCompaction: 'default' } } }, learningReview: { enabled: 'default', autoAccept: 'default' }, advisor: { consultationPolicy: 'default', maxConsultationsPerTask: 'default' } },
    });

    assert.deepEqual(await invoke(['workflow', 'clear', 'verify', '--project']), {
      status: 0, stdout: 'cleared workflow preference verify.enabled (project)\n', stderr: '',
    });
    assert.deepEqual(await invoke(['workflow', 'clear', 'memory.preferenceInjectionBudgetTokens', '--project']), {
      status: 0, stdout: 'cleared workflow preference memory.preferenceInjectionBudgetTokens (project)\n', stderr: '',
    });
    assert.deepEqual(parsedOutput(await invoke(['workflow', 'read', '--project'])), {
      scope: 'project',
       settings: {},
        effective: { specs: { enabled: false }, verify: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 4096, remoteEmbeddingsAuthorized: false, recall: { enabled: true, maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 4000, minRelevance: 0.12, strategy: 'lexical', embeddingProvider: 'ollama', embeddingModel: 'bge-m3', candidateLimit: 20, minSimilarity: 0.65, fusion: 'rrf', timeoutMs: 500, batchSize: 8, concurrency: 1, triggers: { taskStart: true, taskResume: true, fileAccess: true, toolError: true, workflowTransition: true, workerDispatch: true, implementationFailure: true, verificationFailure: true, contextCompaction: true } } }, learningReview: { enabled: false, autoAccept: false }, advisor: { consultationPolicy: 'recommended', maxConsultationsPerTask: 3 } },
        sources: { specs: 'global', verify: 'global', memory: { preferenceInjectionBudgetTokens: 'global', remoteEmbeddingsAuthorized: 'default', recall: { enabled: 'default', maxMemoriesPerEvent: 'default', maxTokensPerInjection: 'default', maxTokensPerTask: 'default', minRelevance: 'default', strategy: 'default', embeddingProvider: 'default', embeddingModel: 'default', candidateLimit: 'default', minSimilarity: 'default', fusion: 'default', timeoutMs: 'default', batchSize: 'default', concurrency: 'default', triggers: { taskStart: 'default', taskResume: 'default', fileAccess: 'default', toolError: 'default', workflowTransition: 'default', workerDispatch: 'default', implementationFailure: 'default', verificationFailure: 'default', contextCompaction: 'default' } } }, learningReview: { enabled: 'default', autoAccept: 'default' }, advisor: { consultationPolicy: 'default', maxConsultationsPerTask: 'default' } },
    });

    await invoke(['workflow', 'set', 'specs', 'true', '--project']);
    assert.deepEqual(await invoke(['workflow', 'clear', '--project']), {
      status: 0, stdout: 'cleared workflow preferences (project)\n', stderr: '',
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(globalFile, 'utf8')), {
       specs: { enabled: false }, verify: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 4096 },
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(projectFile, 'utf8')), {});
  });
});

test('workflow CLI exposes scoped memory auto-injection controls', async () => {
  await isolated(async () => {
    assert.deepEqual(await invoke(['workflow', 'set', 'memory.autoInject', 'false']), {
      status: 0, stdout: 'saved workflow preference memory.autoInject=false (global)\n', stderr: '',
    });
    assert.deepEqual(parsedOutput(await invoke(['workflow', 'read'])), {
      scope: 'global',
      settings: { memory: { autoInject: false } },
       effective: { specs: { enabled: true }, verify: { enabled: true }, memory: { preferenceInjectionBudgetTokens: null, remoteEmbeddingsAuthorized: false, autoInject: false, recall: { enabled: true, maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 4000, minRelevance: 0.12, strategy: 'lexical', embeddingProvider: 'ollama', embeddingModel: 'bge-m3', candidateLimit: 20, minSimilarity: 0.65, fusion: 'rrf', timeoutMs: 500, batchSize: 8, concurrency: 1, triggers: { taskStart: true, taskResume: true, fileAccess: true, toolError: true, workflowTransition: true, workerDispatch: true, implementationFailure: true, verificationFailure: true, contextCompaction: true } } }, learningReview: { enabled: false, autoAccept: false }, advisor: { consultationPolicy: 'recommended', maxConsultationsPerTask: 3 } },
       sources: { specs: 'default', verify: 'default', memory: { preferenceInjectionBudgetTokens: 'default', remoteEmbeddingsAuthorized: 'default', autoInject: 'global', recall: { enabled: 'default', maxMemoriesPerEvent: 'default', maxTokensPerInjection: 'default', maxTokensPerTask: 'default', minRelevance: 'default', strategy: 'default', embeddingProvider: 'default', embeddingModel: 'default', candidateLimit: 'default', minSimilarity: 'default', fusion: 'default', timeoutMs: 'default', batchSize: 'default', concurrency: 'default', triggers: { taskStart: 'default', taskResume: 'default', fileAccess: 'default', toolError: 'default', workflowTransition: 'default', workerDispatch: 'default', implementationFailure: 'default', verificationFailure: 'default', contextCompaction: 'default' } } }, learningReview: { enabled: 'default', autoAccept: 'default' }, advisor: { consultationPolicy: 'default', maxConsultationsPerTask: 'default' } },
    });

    assert.deepEqual(await invoke(['workflow', 'set', 'memory.autoInject', 'true', '--project']), {
      status: 0, stdout: 'saved workflow preference memory.autoInject=true (project)\n', stderr: '',
    });
    assert.equal(parsedOutput(await invoke(['workflow', 'read', '--project'])).effective.memory.autoInject, true);
    assert.deepEqual(await invoke(['workflow', 'clear', 'memory.autoInject', '--project']), {
      status: 0, stdout: 'cleared workflow preference memory.autoInject (project)\n', stderr: '',
    });
    assert.equal(parsedOutput(await invoke(['workflow', 'read', '--project'])).effective.memory.autoInject, false);
  });
});

test('learning-review auto-accept defaults false and supports project override and inheritance', {
  skip: !fs.readFileSync(path.join(__dirname, '..', 'orchestrator', 'workflow-settings.js'), 'utf8')
    .includes('setLearningReviewAutoAccept'),
}, async () => {
  await isolated(async () => {
    assert.equal(parsedOutput(await invoke(['workflow', 'read'])).effective.learningReview.autoAccept, false);
    await invoke(['workflow', 'set', 'learningReview.autoAccept', 'true']);
    await invoke(['workflow', 'set', 'learningReview.autoAccept', 'false', '--project']);
    let read = parsedOutput(await invoke(['workflow', 'read', '--project']));
    assert.equal(read.effective.learningReview.autoAccept, false);
    assert.equal(read.sources.learningReview.autoAccept, 'project');
    await invoke(['workflow', 'clear', 'learningReview.autoAccept', '--project']);
    read = parsedOutput(await invoke(['workflow', 'read', '--project']));
    assert.equal(read.effective.learningReview.autoAccept, true);
    assert.equal(read.sources.learningReview.autoAccept, 'global');
  });
});

test('learning-review enabled and Advisor policy/limit CLI fields set, read, and clear', async () => {
  await isolated(async () => {
    let read = parsedOutput(await invoke(['workflow', 'read']));
    assert.equal(read.effective.learningReview.enabled, false);
    assert.equal(read.effective.advisor.consultationPolicy, 'recommended');
    assert.equal(read.effective.advisor.maxConsultationsPerTask, 3);
    await invoke(['workflow', 'set', 'learningReview.enabled', 'true']);
    await invoke(['workflow', 'set', 'advisor.consultationPolicy', 'manual']);
    await invoke(['workflow', 'set', 'advisor.maxConsultationsPerTask', '7', '--project']);
    read = parsedOutput(await invoke(['workflow', 'read', '--project']));
    assert.equal(read.effective.learningReview.enabled, true);
    assert.equal(read.sources.learningReview.enabled, 'global');
    assert.equal(read.effective.advisor.consultationPolicy, 'manual');
    assert.equal(read.sources.advisor.consultationPolicy, 'global');
    assert.equal(read.effective.advisor.maxConsultationsPerTask, 7);
    await invoke(['workflow', 'clear', 'advisor.maxConsultationsPerTask', '--project']);
    assert.equal(parsedOutput(await invoke(['workflow', 'read', '--project'])).effective.advisor.maxConsultationsPerTask, 3);
  });
});

test('recall workflow CLI sets, reads, clears and inherits independently of autoInject', async () => {
  await isolated(async () => {
    await invoke(['workflow', 'set', 'memory.recall.maxTokensPerTask', '7000']);
    await invoke(['workflow', 'set', 'memory.recall.triggers.taskStart', 'false']);
    await invoke(['workflow', 'set', 'memory.autoInject', 'false']);
    await invoke(['workflow', 'set', 'memory.recall.maxTokensPerTask', '2000', '--project']);
    let read = parsedOutput(await invoke(['workflow', 'read', '--project']));
    assert.equal(read.effective.memory.recall.maxTokensPerTask, 2000);
    assert.equal(read.sources.memory.recall.maxTokensPerTask, 'project');
    assert.equal(read.effective.memory.recall.triggers.taskStart, false);
    assert.equal(read.sources.memory.recall.triggers.taskStart, 'global');
    assert.equal(read.effective.memory.autoInject, false);
    assert.equal(read.effective.memory.recall.enabled, true);
    await invoke(['workflow', 'clear', 'memory.recall.maxTokensPerTask', '--project']);
    read = parsedOutput(await invoke(['workflow', 'read', '--project']));
    assert.equal(read.effective.memory.recall.maxTokensPerTask, 7000);
    await invoke(['workflow', 'clear', 'memory.recall.triggers.taskStart']);
    assert.equal(parsedOutput(await invoke(['workflow', 'read'])).effective.memory.recall.triggers.taskStart, true);
  });
});

test('workflow CLI configures hybrid recall and global-only remote embedding authorization', async () => {
  await isolated(async () => {
    await invoke(['workflow', 'set', 'memory.recall.strategy', 'hybrid', '--project']);
    await invoke(['workflow', 'set', 'memory.recall.timeoutMs', '60000']);
    await invoke(['workflow', 'set', 'memory.embeddingEndpoint', 'https://example.test']);
    await invoke(['workflow', 'set', 'memory.remoteEmbeddingsAuthorized', 'true']);
    const read = parsedOutput(await invoke(['workflow', 'read', '--project']));
    assert.equal(read.effective.memory.recall.strategy, 'hybrid');
    assert.equal(read.effective.memory.recall.timeoutMs, 60000);
    assert.equal(read.effective.memory.embeddingEndpoint, 'https://example.test');
    assert.equal(read.effective.memory.remoteEmbeddingsAuthorized, true);
    assert.equal((await invoke(['workflow', 'set', 'memory.remoteEmbeddingsAuthorized', 'true', '--project'])).status, 1);
    await invoke(['workflow', 'clear', 'memory.remoteEmbeddingsAuthorized']);
    assert.equal(parsedOutput(await invoke(['workflow', 'read'])).effective.memory.remoteEmbeddingsAuthorized, false);
  });
});

test('workflow rejects malformed and invalid settings without overwriting them', async () => {
  await isolated(async ({ project }) => {
    const projectFile = path.join(project, '.guarana', 'workflow.json');
    fs.mkdirSync(path.dirname(projectFile), { recursive: true });

    for (const [bytes, args, diagnostic] of [
      ['{\n', ['workflow', 'set', 'specs', 'false', '--project'], 'workflow: malformed workflow settings JSON\n'],
      ['{"specs":{"enabled":"false"}}\n', ['workflow', 'clear', '--project'], 'workflow: Workflow setting specs.enabled must be a boolean\n'],
      ['{"advisor":{"enabled":false}}\n', ['workflow', 'read', '--project'], 'workflow: Unknown workflow settings field: advisor.enabled\n'],
      ['{"memory":{"preferenceInjectionBudgetTokens":0}}\n', ['workflow', 'read', '--project'], 'workflow: Workflow setting memory.preferenceInjectionBudgetTokens must be a positive integer token budget\n'],
    ]) {
      fs.writeFileSync(projectFile, bytes);
      const before = fs.readFileSync(projectFile);
      const result = await invoke(args);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.equal(result.stderr, diagnostic);
      assert.deepEqual(fs.readFileSync(projectFile), before);
    }
  });
});

test('workflow argument errors and detailed help have deterministic output and no writes', async () => {
  await isolated(async ({ project }) => {
    const bad = await invoke(['workflow', 'set', 'specs', 'False', '--project']);
    assert.deepEqual(bad, {
      status: 1,
      stdout: '',
      stderr: 'workflow: invalid boolean value for specs: False (expected true or false)\n',
    });
    assert.equal(fs.existsSync(path.join(project, '.guarana')), false);

    const unknown = await invoke(['workflow', 'unknown']);
    assert.equal(unknown.status, 1);
    assert.equal(unknown.stderr, 'workflow: unknown workflow command: unknown\n');
    assert.equal(unknown.stdout, workflow.HELP);

    const help = await invoke(['workflow', '--help']);
    assert.deepEqual(help, { status: 0, stdout: workflow.HELP, stderr: '' });
    assert.match(help.stdout, /guarana workflow clear .*memory\.recall/);
  });
});

test('workflow handler returns numeric status and never mutates process exit state', async () => {
  await isolated(async () => {
    const previousExitCode = process.exitCode;
    process.exitCode = 19;
    try {
      assert.equal(await workflow.run(['read'], { useProject: true, ...streams() }), 0);
      assert.equal(process.exitCode, 19);
    } finally {
      process.exitCode = previousExitCode;
    }
  });
});
