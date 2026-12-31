import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const installer = join(root, 'install-orca-tools.sh');
const node = process.execPath;

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'host-orca-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home');
  mkdirSync(home);
  // Do not inherit ORCA_* routing or real user configuration.
  const env = { PATH: process.env.PATH, HOME: home, TMPDIR: dir };
  const run = (args, extra = {}) => spawnSync('bash', [installer, ...args], {
    cwd: dir, env: { ...env, ...extra }, encoding: 'utf8',
  });
  const source = (body, args = []) => spawnSync('bash', [
    '-c', 'source "$1"; shift; ' + body, 'test', installer, ...args,
  ], { cwd: dir, env, encoding: 'utf8' });
  // Mock both registration and the eventual Electron launch; all writes stay in dir.
  const recorder = join(dir, 'record.cjs');
  writeFileSync(recorder, 'process.stdout.write(JSON.stringify({args:process.argv.slice(2),env:Object.fromEntries(Object.entries(process.env).filter(([k])=>k.startsWith("VIBECONF_")||k==="ELECTRON_RUN_AS_NODE"))}));');
  const cli = join(dir, "fake orca's CLI");
  writeFileSync(cli, '#!/bin/bash\nexec "$TEST_NODE" "$TEST_RECORDER" "$@"\n', { mode: 0o755 });
  const extra = { TEST_NODE: node, TEST_RECORDER: recorder };
  return { dir, home, env, run, source, cli, recorder, extra };
}

test('source is inert and command quoting round-trips shell metacharacters', t => {
  const f = fixture(t);
  assert.equal(f.source(':').stdout, '');
  const values = ['', 'space path', "O'Brien", '$HOME; $(touch injected)', '`touch injected`', 'line\nbreak', '中文'];
  const built = f.source('orca_join_command "$@"', [node, f.recorder, ...values]);
  assert.equal(built.status, 0, built.stderr);
  const parsed = spawnSync('bash', ['-c', built.stdout], { cwd: f.dir, env: f.env, encoding: 'utf8' });
  assert.equal(parsed.status, 0, parsed.stderr);
  assert.deepEqual(JSON.parse(parsed.stdout).args, values);
  assert.equal(existsSync(join(f.dir, 'injected')), false);
});

test('pure launch builder assembles persistent env and executable arguments', t => {
  const f = fixture(t);
  const values = ['http://127.0.0.1:9001', 'http://127.0.0.1:9000', "Ada's $(touch injected)", 'room with spaces'];
  const built = f.source('orca_mcp_command "$@"', [node, f.recorder, ...values]);
  assert.equal(built.status, 0, built.stderr);
  const launch = spawnSync('bash', ['-c', built.stdout], { cwd: f.dir, env: f.env, encoding: 'utf8' });
  assert.equal(launch.status, 0, launch.stderr);
  assert.deepEqual(JSON.parse(launch.stdout), { args: [], env: {
    ELECTRON_RUN_AS_NODE: '1', VIBECONF_BASE_URL: values[0],
    VIBECONF_SUPERVISOR_URL: values[1], VIBECONF_BOT_NAME: values[2], VIBECONF_ROOM_ID: values[3],
  } });
  assert.equal(existsSync(join(f.dir, 'injected')), false);
});

test('default dry-run prints only, even when paths do not exist', t => {
  const f = fixture(t);
  const result = f.run(['--bot', 'codex', '--electron', '/missing Electron', '--orca', '/missing Orca']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /bot.*tools.*add/);
  assert.match(result.stdout, /vibeconferencing/);
  assert.match(result.stdout, /VIBECONF_ROOM_ID=/);
  assert.match(result.stdout, /127\.0\.0\.1:7865/);
  assert.match(result.stdout, /127\.0\.0\.1:7864/);
  assert.ok(result.stdout.includes('mcp-server/server.js'));
  assert.ok(result.stdout.includes('--name') && result.stdout.includes('vibeconferencing'));
  assert.equal(existsSync(join(f.home, '.orca')), false);
  assert.equal(existsSync(join(f.home, '.hermes')), false);
});

test('apply and printed command produce identical argv; options override env', t => {
  const f = fixture(t);
  const result = f.run(['--apply', '--bot', "codex's bot", '--electron', node,
    '--server', f.recorder, '--orca', f.cli, '--bot-name', 'reviewer', '--room-id', '',
    '--base-url', 'http://127.0.0.1:8865', '--supervisor-url', 'http://127.0.0.1:8864'], {
    ...f.extra, VIBECONF_BOT_NAME: 'ignored', VIBECONF_ROOM_ID: 'ignored',
    VIBECONF_BASE_URL: 'ignored', VIBECONF_SUPERVISOR_URL: 'ignored',
  });
  assert.equal(result.status, 0, result.stderr);
  const newline = result.stdout.indexOf('\n');
  const actual = JSON.parse(result.stdout.slice(newline + 1));
  const printed = spawnSync('bash', ['-c', result.stdout.slice(0, newline)], {
    cwd: f.dir, env: { ...f.env, ...f.extra }, encoding: 'utf8',
  });
  assert.equal(printed.status, 0, printed.stderr);
  assert.deepEqual(JSON.parse(printed.stdout).args, actual.args);
  assert.deepEqual(actual.args.slice(0, 3), ['bot', 'tools', 'add']);
  assert.deepEqual(actual.args.slice(4), ['--name', 'vibeconferencing', '--bot', "codex's bot"]);
  const launched = spawnSync('bash', ['-c', actual.args[3]], { cwd: f.dir, env: f.env, encoding: 'utf8' });
  assert.equal(launched.status, 0, launched.stderr);
  assert.deepEqual(JSON.parse(launched.stdout).env, {
    ELECTRON_RUN_AS_NODE: '1', VIBECONF_BASE_URL: 'http://127.0.0.1:8865',
    VIBECONF_SUPERVISOR_URL: 'http://127.0.0.1:8864', VIBECONF_BOT_NAME: 'reviewer', VIBECONF_ROOM_ID: '',
  });
  assert.equal(existsSync(join(f.home, '.orca')), false);
});

test('environment defaults and bot-name fallback are included in dry-run', t => {
  const f = fixture(t);
  const result = f.run(['--bot', 'hermes', '--electron', node], {
    ORCA_CLI_COMMAND: f.cli, VIBECONF_BASE_URL: 'http://localhost:9901',
    VIBECONF_SUPERVISOR_URL: 'http://localhost:9900', VIBECONF_BOT_NAME: 'scribe', VIBECONF_ROOM_ID: 'abc-defg-hij',
  });
  assert.equal(result.status, 0, result.stderr);
  for (const value of ['localhost:9901', 'localhost:9900', 'scribe', 'abc-defg-hij']) assert.ok(result.stdout.includes(value));
  assert.match(f.run(['--bot', 'dsh', '--electron', node]).stdout, /VIBECONF_BOT_NAME=dsh/);
});

test('invalid arguments fail before registration; help works without requirements', t => {
  const f = fixture(t);
  for (const args of [[], ['--bot'], ['--unknown'], ['--bot', '--apply'],
    ['--bot', 'x', '--electron', 'relative'],
    ['--bot', 'x', '--electron', node, '--server', 'relative'],
    ['--apply', '--bot', 'x', '--electron', '/missing']]) {
    const result = f.run(args);
    assert.equal(result.status, 2, JSON.stringify({ args, result }));
    assert.ok(result.stderr.length > 0);
  }
  assert.equal(f.run(['--help']).status, 0);
});

test('apply propagates CLI failure', t => {
  const f = fixture(t);
  writeFileSync(f.cli, '#!/bin/bash\nexit 17\n', { mode: 0o755 });
  const result = f.run(['--apply', '--bot', 'antigravity', '--electron', node,
    '--server', f.recorder, '--orca', f.cli]);
  assert.equal(result.status, 17);
});

test('all skill tool references exist in the canonical MCP registration table', t => {
  const skill = readFileSync(resolve(root, 'skills/meeting/SKILL.md'), 'utf8');
  const candidates = [process.env.AGENT_MEETING_MCP_SERVER,
    join(process.env.HOME || '', 'orca/projects/Agent-meeting/mcp-server/server.js'),
    join(process.env.HOME || '', 'Developer/agent-meeting/mcp-server/server.js'),
    resolve(root, 'mcp-server/server.js')].filter(Boolean);
  const serverPath = candidates.find(p => existsSync(p));
  if (!serverPath) { t.skip('agent-meeting mcp-server/server.js not found on this machine'); return; }
  const server = readFileSync(serverPath, 'utf8');
  const registered = new Set([...server.matchAll(/server\.tool\(\s*["']([a-z_]+)["']/g)].map(m => m[1]));
  const used = new Set([...skill.matchAll(/mcp__vibeconferencing__([a-z_]+)/g)].map(m => m[1]));
  assert.ok(registered.size > 20);
  for (const name of ['join_call', 'get_room_info', 'read_transcripts', 'send_chat', 'speak',
    'add_note', 'add_action_item', 'create_artifact', 'list_artifacts', 'leave_call']) assert.ok(used.has(name), name);
  for (const name of used) assert.ok(registered.has(name), `Unregistered tool: ${name}`);
  assert.match(skill, /name: meeting/);
});
