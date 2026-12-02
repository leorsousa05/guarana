'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { findUnknownOption } = require('./flags.js');

describe('findUnknownOption', () => {
  it('rejects a misspelled --project on install with the exact message', () => {
    assert.equal(findUnknownOption('install', ['--projct']), 'unknown option for guarana install: --projct');
  });

  it('rejects unknown options for every table-driven command', () => {
    for (const command of ['install', 'uninstall', 'list', 'update', 'plugin', 'web', 'specs']) {
      assert.equal(
        findUnknownOption(command, ['--bogus']),
        `unknown option for guarana ${command}: --bogus`,
      );
    }
  });

  it('accepts the global options on every command', () => {
    for (const command of ['install', 'list', 'web', 'specs']) {
      assert.equal(findUnknownOption(command, ['--project']), null);
      assert.equal(findUnknownOption(command, ['--help']), null);
      assert.equal(findUnknownOption(command, ['-h']), null);
    }
  });

  it('accepts the options each command declares', () => {
    assert.equal(findUnknownOption('plugin', ['--plugins-only']), null);
    assert.equal(findUnknownOption('plugin', ['--accept-current']), null);
    assert.equal(findUnknownOption('web', ['--port', '4200', '--open']), null);
    assert.equal(findUnknownOption('web', ['--no-open']), null);
    assert.equal(findUnknownOption('specs', ['--json', '--file', 'record.json']), null);
    assert.equal(findUnknownOption('specs', ['--stdin']), null);
  });

  it('rejects an option declared only for another command', () => {
    assert.equal(findUnknownOption('install', ['--port']), 'unknown option for guarana install: --port');
    assert.equal(findUnknownOption('list', ['--json']), 'unknown option for guarana list: --json');
  });

  it('treats positional values and a lone dash as arguments, not options', () => {
    assert.equal(findUnknownOption('specs', ['some/root', '-']), null);
    assert.equal(findUnknownOption('web', ['4200']), null);
  });

  it('reports the first unknown option when several are present', () => {
    assert.equal(
      findUnknownOption('update', ['--json', '--bogus', '--other']),
      'unknown option for guarana update: --json',
    );
  });

  it('returns null for commands outside the table', () => {
    assert.equal(findUnknownOption('memory', ['--anything']), null);
    assert.equal(findUnknownOption('workflow', ['--anything']), null);
  });

  it('returns null when no arguments are given', () => {
    assert.equal(findUnknownOption('install'), null);
    assert.equal(findUnknownOption('install', []), null);
  });
});
