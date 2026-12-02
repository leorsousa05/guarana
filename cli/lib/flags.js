'use strict';

// Options each top-level command accepts. --project, --help and -h are global
// and handled before dispatch. Commands absent from this table (memory, workflow,
// advisor, and the rest) validate their own arguments in their parsers.
const GLOBAL_OPTIONS = Object.freeze(['--project', '--help', '-h']);

const COMMAND_OPTIONS = Object.freeze({
  install: [],
  uninstall: [],
  list: [],
  update: [],
  plugin: ['--plugins-only', '--accept-current'],
  web: ['--port', '--open', '--no-open'],
  specs: ['--json', '--stdin', '--file'],
});

// Returns an error message for the first option the command does not accept,
// or null. Positional values (including a value after --port or --file) pass.
function findUnknownOption(command, commandArgs = []) {
  const allowed = COMMAND_OPTIONS[command];
  if (!allowed) return null;
  for (const arg of commandArgs) {
    if (!arg.startsWith('-') || arg === '-') continue;
    if (GLOBAL_OPTIONS.includes(arg) || allowed.includes(arg)) continue;
    return `unknown option for guarana ${command}: ${arg}`;
  }
  return null;
}

module.exports = { findUnknownOption, COMMAND_OPTIONS, GLOBAL_OPTIONS };
