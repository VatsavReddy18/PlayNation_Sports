import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { cleanupE2eDatabase } from './global-teardown.js';
import { setupE2eDatabase } from './global-setup.js';

const databaseDirectory = join(tmpdir(), `playnation-phase08-e2e-${process.pid}-${Date.now()}`);
process.env.PLAYNATION_E2E_DB_FILE = join(databaseDirectory, 'playnation.sqlite');
await setupE2eDatabase(process.env.PLAYNATION_E2E_DB_FILE);
const cli = resolve('node_modules/@playwright/test/cli.js');
const child = spawn(process.execPath, [cli, 'test', ...process.argv.slice(2)], { stdio: 'inherit', windowsHide: true });
const exitCode = await new Promise((resolveExit, reject) => {
  child.once('error', reject);
  child.once('exit', code => resolveExit(code ?? 1));
});
await cleanupE2eDatabase();
process.exitCode = exitCode;
