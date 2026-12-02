'use strict';

// Shared presentation for install and update summaries. Every count is derived
// from the constants at render time; nothing here decides what gets installed.

const path = require('path');
const { VERSION, SKILLS, WORKER_AGENTS, PLUGIN_ARTIFACTS, ENGINE_ARTIFACTS } = require('../constants.js');

const ANSI_PATTERN = /\u001b\[[0-9;]*m/g;

function stripAnsi(text) {
  return text.replace(ANSI_PATTERN, '');
}

function noPaint(text) {
  return text;
}

function paintWith(enabled) {
  return (text, code) => (enabled ? `\u001b[${code}m${text}\u001b[0m` : text);
}

// Tree rows for a list of items, wrapped into groups of `size` per line.
function listRows(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks.map((chunk, index) =>
    `|   ${index === chunks.length - 1 ? '\\--' : '|--'} ${chunk.join(', ')}`);
}

function formatInstallSummary({ existed, target, pluginPlan, paint = noPaint }) {
  const label = (text) => paint(text, '1;36');
  const status = (text, color = '32') => paint(`[${text}]`, color);
  const pluginStatus = pluginPlan.plugins.every(({ exists }) => exists)
    ? 'updated'
    : pluginPlan.plugins.every(({ exists }) => !exists) ? 'installed' : 'refreshed';
  const engines = pluginPlan.engines.engines;
  const workers = pluginPlan.profiles.workers;
  const advisor = pluginPlan.profiles.advisor;
  const advisorHasSibling = pluginPlan.profiles.setupOnly;
  const advisorIndent = advisorHasSibling ? '|   ' : '    ';
  const advisorDirectories = new Map();
  for (const { target: profileTarget } of advisor) {
    const directory = path.dirname(profileTarget);
    if (!advisorDirectories.has(directory)) advisorDirectories.set(directory, []);
    advisorDirectories.get(directory).push(path.basename(profileTarget));
  }
  const advisorRows = [...advisorDirectories].flatMap(([directory, files], index, entries) => [
    `${advisorIndent}${index === entries.length - 1 ? '\\--' : '|--'} ${directory}`,
    `${advisorIndent}    \\-- ${files.join(', ')}`,
  ]);
  const lines = [
    `Guarana ${VERSION} ${status(existed ? 'updated' : 'installed')}`,
    `+-- ${label('Skills')} ${status(existed ? 'updated' : 'installed')} -> ${target} (${SKILLS.length})`,
    ...listRows(SKILLS.map((skill) => `guarana:${skill}`), 4),
    `+-- ${label('Plugins')} ${status(pluginStatus)} -> ${path.dirname(pluginPlan.plugins[0].target)}`,
    `|   \\-- ${pluginPlan.plugins.map(({ name }) => name).join(', ')}`,
    `+-- ${label('Engines')} ${status('ready')}`,
    ...engines.map(({ engine, root }, index) =>
      `|   ${index === engines.length - 1 ? '\\--' : '|--'} ${engine.name === 'skill-engine' ? 'skill engine' : engine.name}: ${root}`),
    `+-- ${label('Workers')} ${status('ready')} -> ${path.dirname(workers[0].target)} (${workers.length})`,
    ...listRows(workers.map(({ name }) => name), 3),
    `${advisorHasSibling ? '+--' : '\\--'} ${label('Advisor')} ${status(advisorHasSibling ? 'setup required' : 'configured', advisorHasSibling ? '33' : '32')}`,
    ...advisorRows,
  ];
  if (pluginPlan.profiles.setupOnly) {
    lines.push(
      '\\-- Next: configure your Primary model IDs:',
      '    |-- guarana advisor set primary.provider <provider-id>',
      '    \\-- guarana advisor set primary.model <model-id>',
    );
  }
  return lines.join('\n');
}

// Facts shared by the update box (colored, boxed) and the update tree (TTY, ASCII).
function updateFacts({ target, useProject, previousVersion }) {
  return {
    version: previousVersion && previousVersion !== VERSION
      ? `${previousVersion} → ${VERSION}`
      : VERSION,
    target: `${useProject ? 'Project' : 'Global'} · ${target}`,
    refreshed: `${SKILLS.length} skills · ${PLUGIN_ARTIFACTS.length} plugins · ${ENGINE_ARTIFACTS.length} engines · ${WORKER_AGENTS.length} worker profiles`,
    next: 'Restart OpenCode to load the updated skills',
  };
}

function formatUpdateBox(facts, { useColor = false } = {}) {
  const paint = paintWith(useColor);
  const lines = [
    paint('Guarana update', '36;1'),
    paint('✓ Update complete', '32;1'),
    `Version    ${facts.version}`,
    `Target     ${facts.target}`,
    `Refreshed  ${facts.refreshed}`,
    `Next       ${facts.next}`,
  ];
  const width = Math.max(38, ...lines.map((line) => stripAnsi(line).length));
  const border = '─'.repeat(width + 4);
  return [
    paint(`╭${border}╮`, '36;1'),
    ...lines.map((line) => `│  ${line}${' '.repeat(width - stripAnsi(line).length)}  │`),
    paint(`╰${border}╯`, '36;1'),
  ].join('\n');
}

function formatUpdateTree(facts) {
  return [
    'Guarana update',
    '+-- Status: Update complete',
    `+-- Version: ${facts.version}`,
    `+-- Target: ${facts.target}`,
    `+-- Refreshed: ${facts.refreshed}`,
    `\\-- Next: ${facts.next}`,
  ].join('\n');
}

module.exports = {
  formatInstallSummary,
  updateFacts,
  formatUpdateBox,
  formatUpdateTree,
  stripAnsi,
};
