const fs = require('fs');
const path = require('path');
const install = require('./install.js');
const { STAMP } = require('../lib/guard.js');
const { targetDir } = require('../lib/paths.js');
const { stdoutLine } = require('../lib/io.js');
const { isTTY, colorEnabled } = require('../lib/terminal.js');
const { updateFacts, formatUpdateBox, formatUpdateTree } = require('../lib/render.js');

function formatSummary({ target, useProject, previousVersion, useColor = false }) {
  return formatUpdateBox(updateFacts({ target, useProject, previousVersion }), { useColor });
}

function formatTtySummary({ target, useProject, previousVersion }) {
  return formatUpdateTree(updateFacts({ target, useProject, previousVersion }));
}

function run(args, { useProject, stdout = process.stdout, stderr = process.stderr } = {}) {
  const target = targetDir(useProject);
  const stamp = path.join(target, STAMP);
  const previousVersion = fs.existsSync(stamp) ? fs.readFileSync(stamp, 'utf8').trim() : null;

  install.run(args, { useProject, quiet: true, stdout, stderr });
  const summary = isTTY(stdout)
    ? formatTtySummary({ target, useProject, previousVersion })
    : formatSummary({ target, useProject, previousVersion });
  stdoutLine({ stdout, stderr }, summary);
  return 0;
}

module.exports = { run, formatSummary, formatTtySummary, colorEnabled };
