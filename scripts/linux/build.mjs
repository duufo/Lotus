import { spawnSync } from 'node:child_process';
const python = process.platform === 'win32' ? 'py' : 'python3';
const result = spawnSync(python, ['-X','utf8','scripts/linux/build.py',...process.argv.slice(2)],{stdio:'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
