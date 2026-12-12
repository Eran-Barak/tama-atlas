#!/usr/bin/env node
// Every check in one command, with the test copy of the site started and stopped around them:
//   node tools/check-all.mjs                every check, about 25 minutes
//   node tools/check-all.mjs quick          the ones that need no browser, a few seconds
//   node tools/check-all.mjs games site     only the named groups or checks
//   node tools/check-all.mjs --list         the groups and the checks in each
// Options: --port 8766 (where the test copy runs), --no-build (leave dist/ as it is), --verbose (show every line).
//
// It first runs build-offline.mjs, so the checks test what would be published, and says so if that changed a
// file (commit it with your change). Then it runs the checks one at a time, never side by side, on a test copy
// of its own, which it starts again if a sandbox has stopped it. A check passes when it exits cleanly and its
// last line says "problems: 0" (the UFO ones: "giveaways 0"). The run ends "ALL CHECKS PASSED" or names the
// checks that failed, and exits 0 or 1 to match. Each check's whole output is kept in a folder named at the end.
// The pull-request workflow (.github/workflows/check-pr.yml) runs this as well, in five parts.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const portAt = args.indexOf('--port');
const wanted = args.filter((word, i) => !word.startsWith('--') && (portAt < 0 || i !== portAt + 1));
const verbose = args.includes('--verbose');
const onGitHub = Boolean(process.env.GITHUB_ACTIONS);

// [name, group, program, script, arguments]. "PORT" becomes the test copy's port. Keep this order: quick ones first.
const CHECKS = [
  ['files', 'quick', 'node', 'check-build.mjs'],
  ['shared-names', 'quick', 'node', 'check-globals.mjs'],
  ['codes', 'quick', 'node', 'check-codes.mjs'],
  ['pr-revisions', 'quick', 'python', 'check-pr-revisions.py'],
  ['version-backups', 'quick', 'node', 'check-version-backups.mjs'],
  ['guide-restore', 'quick', 'python', 'check-guide-restore.py'],
  ['sim-rules', 'quick', 'node', 'check-sim-rules.mjs'],
  ['toy-rules', 'quick', 'node', 'check-toys.mjs'],
  ['account-rules', 'quick', 'node', 'check-account.mjs'],
  ['account', 'accounts', 'browser', 'check-account.py', 'PORT'],
  ['live-local', 'accounts', 'node', 'check-live.mjs', 'http://localhost:PORT'],
  ['sprite-import', 'games', 'browser', 'check-sprite-import.py', 'PORT'],
  ['zoom-light', 'games', 'browser', 'check-zoom.py', 'light', 'PORT'],
  ['zoom-dark', 'games', 'browser', 'check-zoom.py', 'dark', 'PORT'],
  ['sim-light', 'games', 'browser', 'check-sim.py', 'light', 'PORT'],
  ['sim-dark', 'games', 'browser', 'check-sim.py', 'dark', 'PORT'],
  ['sim-random', 'games', 'browser', 'check-sim-random.py', '6', '1', 'PORT'],
  ['toys-light', 'games', 'browser', 'check-toys.py', 'light', 'PORT'],
  ['toys-dark', 'games', 'browser', 'check-toys.py', 'dark', 'PORT'],
  ['touch-light', 'games', 'browser', 'check-touch.py', 'light', 'PORT'],
  ['touch-dark', 'games', 'browser', 'check-touch.py', 'dark', 'PORT'],
  ['ufo-touch', 'ufo', 'browser', 'check-ufo.py', 'touch', 'light', 'PORT'],
  ['ufo-mouse', 'ufo', 'browser', 'check-ufo.py', 'mouse', 'dark', 'PORT'],
  ['ufo-keys', 'ufo', 'browser', 'check-ufo.py', 'keys', 'light', 'PORT'],
  ['site', 'site', 'browser', 'check-site.py', 'PORT'],
  ['fold-light', 'fold', 'browser', 'check-fold.py', 'light', 'PORT'],
  ['fold-dark', 'fold', 'browser', 'check-fold.py', 'dark', 'PORT'],
].map(([name, group, program, script, ...rest]) => ({ name, group, program, script, rest }));
const GROUPS = [...new Set(CHECKS.map((check) => check.group))];
// These two sign up accounts, and the test copy allows six sign-ups an hour, so its accounts are emptied first.
const SIGNS_UP = ['account', 'live-local'];

if (args.includes('--list') || args.includes('--help')) {
  for (const group of GROUPS) console.log(group.padEnd(9) + CHECKS.filter((check) => check.group === group).map((check) => check.name).join(', '));
  console.log('\nnode tools/check-all.mjs [group or check ...] [--port 8766] [--no-build] [--verbose]');
  process.exit(0);
}
const unknown = wanted.filter((word) => word !== 'all' && !GROUPS.includes(word) && !CHECKS.some((check) => check.name === word));
if (unknown.length) {
  console.error('Not a group or a check: ' + unknown.join(', ') + '. Try: node tools/check-all.mjs --list');
  process.exit(2);
}
const every = !wanted.length || wanted.includes('all');
const chosen = CHECKS.filter((check) => every || wanted.includes(check.group) || wanted.includes(check.name));

// Run one program to its end and keep everything it printed.
function run(program, programArgs, limitMinutes = 25) {
  return new Promise((done) => {
    let out = '', over = false;
    const finish = (code) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      done({ code, out });
    };
    const child = spawn(program, programArgs, { cwd: root });
    const take = (chunk) => {
      out += chunk;
      if (verbose) process.stdout.write(chunk);
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    // A check that hangs would otherwise hold a pull request's result back for hours.
    const timer = setTimeout(() => {
      out += '\ncheck-all: stopped after ' + limitMinutes + ' minutes without finishing\n';
      child.kill('SIGKILL');
    }, limitMinutes * 60000);
    child.on('error', (err) => {
      out += '\ncheck-all: could not start ' + program + ': ' + err.message + '\n';
      finish(127);
    });
    child.on('close', (code) => finish(code ?? 1));
  });
}

// ---- The test copy. Always one of our own, so a change in worker/ is never tested against an older server. ----
const portFree = (port) =>
  new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(port, () => probe.close(() => done(true)));
  });
const spare = () =>
  new Promise((done) => {
    const probe = createServer();
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
let port = portAt >= 0 ? Number(args[portAt + 1]) : 8766;
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('--port needs a number, for example --port 8766');
  process.exit(2);
}
let server = null;
const answers = async () => {
  if (!server?.connected) return false;
  try {
    await fetch('http://localhost:' + port + '/api/account/me', { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
};
async function startServer() {
  const child = spawn(process.execPath, [join('tools', 'dev-server.mjs'), String(port)], { cwd: root, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  server = child;
  // Another local copy can answer HTTP even though this child failed to bind the port.
  const listening = await new Promise((done) => {
    const timer = setTimeout(() => done(false), 30000);
    const finish = (ok) => {
      clearTimeout(timer);
      done(ok);
    };
    child.once('message', (message) => finish(message?.listening === port));
    child.once('error', () => finish(false));
    child.once('exit', () => finish(false));
  });
  if (!listening) {
    console.error('The test copy could not listen on port ' + port + '. Check that the port is free and Node is 22.13 or newer.');
    process.exit(2);
  }
}
const stopServer = () => {
  if (server) server.kill();
  server = null;
};
process.on('exit', stopServer);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopServer();
    process.exit(130);
  });
}

// ---- What a result looks like ----
// On GitHub a check may end with a note of its own for the run's page (check-live.mjs does: a line starting "::").
// That is not its result, so those lines are left out before the last line is read.
const ownLines = (out) => out.trimEnd().split('\n').filter((line) => !line.startsWith('::'));
const lastLine = (out) => ownLines(out).pop() || '';
const tail = (out, lines) => ownLines(out).slice(-lines).join('\n');
// Why a check failed, short enough to read on a phone in the run's notes: its PROBLEM lines, or else the error a
// script stopped on (the last line naming an error, and the line after it, without the traceback), or else its end.
const reason = (out) => {
  const lines = ownLines(out),
    problems = lines.filter((line) => line.startsWith('PROBLEM'));
  if (problems.length) return [...problems.slice(0, 8), ...(problems.length > 8 ? ['… and ' + (problems.length - 8) + ' more'] : []), lastLine(out)].join('\n');
  const at = lines.findLastIndex((line) => /\b\w*(Error|Exception)\b[:\s]/.test(line) && !/^\s*File "/.test(line));
  return at >= 0 ? lines.slice(at, at + 2).map((line) => line.trim().slice(0, 300)).join('\n') : tail(out, 12);
};
const passes = (check, result) => result.code === 0 && lastLine(result.out).includes(check.name.startsWith('ufo') ? 'giveaways 0' : 'problems: 0');
const note = (level, title, text) => {
  // On GitHub these become the notes shown on the pull request, which is where the owner and the next assistant read them.
  if (onGitHub) console.log('::' + level + ' title=' + title + '::' + text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A'));
};
const logs = join(tmpdir(), 'tama-atlas-checks');
mkdirSync(logs, { recursive: true });

// ---- Before the checks: what they need, and a fresh build ----
const needsPython = chosen.some((check) => check.program !== 'node');
const needsChromium = chosen.some((check) => check.program === 'browser');
const needsServer = chosen.some((check) => check.rest.some((word) => word.includes('PORT')));
let python = null;
if (needsPython) {
  python = ['python3', 'python'].find((name) => spawnSync(name, ['--version']).status === 0);
  if (!python) {
    console.error('Python 3 is required for the selected checks.');
    process.exit(2);
  }
}
if (needsChromium) {
  const browser = 'from playwright.sync_api import sync_playwright as s\np = s().start()\np.chromium.launch().close()\np.stop()';
  const ready = spawnSync(python, ['-c', browser], { encoding: 'utf8' });
  if (ready.status !== 0) {
    console.error(
      'Python Playwright could not start Chromium.' +
        ' The browser checks need both:\n  pip install playwright\n  python -m playwright install chromium' +
        '   (add --with-deps on a bare Linux machine)\nThe checks that need no browser still run: node tools/check-all.mjs quick',
    );
    if (ready.stderr) console.error(tail(ready.stderr, 6));
    note('error', 'The browser checks could not start', 'Python Playwright with Chromium is missing on this machine (AGENTS.md, section 4).');
    process.exit(2);
  }
}

const started = Date.now();
console.log('Tama Atlas checks: ' + chosen.map((check) => check.name).join(', '));
if (!args.includes('--no-build')) {
  const generated = ['dark.css', 'sw.js', 'index.html', 'sitemap.xml'];
  const prints = () => generated.map((name) => createHash('sha256').update(readFileSync(join(root, 'dist', name))).digest('hex'));
  const before = prints();
  const build = await run(process.execPath, [join('tools', 'build-offline.mjs')], 5);
  if (build.code !== 0) {
    console.log('build         FAIL\n' + tail(build.out, 20));
    note('error', 'The build failed', tail(build.out, 20));
    process.exit(1);
  }
  const after = prints();
  const changed = generated.filter((name, i) => before[i] !== after[i]).map((name) => 'dist/' + name);
  const version = (build.out.match(/tama-atlas-[0-9a-f]{12}/) || ['?'])[0];
  console.log('build         ok    ' + version + (changed.length ? '   refreshed ' + changed.join(', ') + ': commit them with your change' : ''));
  if (changed.length) note('warning', 'Generated files were out of date', 'Run node tools/build-offline.mjs and commit ' + changed.join(', ') + '. The checks ran on the refreshed files.');
}
if (needsServer) {
  if (portAt < 0 && !(await portFree(port))) port = await spare();
  await startServer();
}

// ---- The checks, one at a time ----
const failed = [];
for (const check of chosen) {
  const needs = check.rest.some((word) => word.includes('PORT'));
  if (needs && !(await answers())) {
    // Some sandboxes stop a server that has been running for a while. Start it again instead of failing every check after.
    stopServer();
    console.log('              (the test copy had stopped; starting it again)');
    await startServer();
  }
  if (SIGNS_UP.includes(check.name)) await fetch('http://localhost:' + port + '/__test/reset').catch(() => {});
  const from = Date.now();
  const program = check.program === 'node' ? process.execPath : python;
  const result = await run(program, [join('tools', check.script), ...check.rest.map((word) => word.replace('PORT', port))]);
  writeFileSync(join(logs, check.name + '.log'), result.out);
  const ok = passes(check, result);
  console.log(check.name.padEnd(16) + (ok ? 'ok   ' : 'FAIL ') + (' ' + Math.round((Date.now() - from) / 1000) + ' s').padEnd(8) + lastLine(result.out).slice(0, 110));
  if (!ok) {
    failed.push(check.name);
    console.log(tail(result.out, 40).replace(/^/gm, '    | '));
    note('error', 'Check failed (' + check.name + ')', reason(result.out));
  }
}
stopServer();

const minutes = ((Date.now() - started) / 60000).toFixed(1);
const count = chosen.length - failed.length + ' of ' + chosen.length;
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, (failed.length ? '**Failed: ' + failed.join(', ') + '**' : 'All passed') + ' (' + count + ', ' + minutes + ' min): ' + chosen.map((check) => check.name).join(', ') + '\n');
}
if (failed.length) {
  console.log('\nCHECKS FAILED: ' + failed.join(', ') + ' (' + count + ' passed, ' + minutes + ' minutes)');
  console.log('Run one again by name, for example: node tools/check-all.mjs ' + failed[0] + '. A failure that comes and goes is still a real fault.');
} else {
  console.log('\nALL CHECKS PASSED: ' + count + ' (' + minutes + ' minutes)');
  note('notice', 'Checks passed', count + ' passed: ' + chosen.map((check) => check.name).join(', '));
}
console.log('Full output of each check: ' + logs);
process.exit(failed.length ? 1 : 0);
