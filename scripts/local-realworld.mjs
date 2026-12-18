import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const targets = {
  moleculer: {
    name: 'moleculer-examples',
    repo: 'https://github.com/moleculerjs/moleculer-examples.git',
    sha: '7f36e3518cd9e2f9afb5d708c82758fd2f30de67',
    subdir: 'conduit',
    port: 4300,
    install: ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
  },
  express: {
    name: 'express-sequelize-nextjs-realworld',
    repo: 'https://github.com/cirosantilli/node-express-sequelize-nextjs-realworld-example-app.git',
    sha: 'b7f8b80dec84ec6472487fe11585bb3b99e0818e',
    subdir: '',
    port: 4301,
    install: ['install', '--no-audit', '--no-fund', '--legacy-peer-deps'],
  },
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readGit = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
function run(command, args, cwd) {
  const child = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`${command} exited with ${child.status ?? child.signal}`);
}

function provision(target) {
  const parent = resolve(root, '..', 'ricochet-targets');
  const checkout = join(parent, target.name);
  mkdirSync(parent, { recursive: true });
  if (!existsSync(checkout)) {
    run('git', ['clone', '--no-checkout', '--depth', '1', target.repo, checkout], parent);
    if (readGit(checkout, 'rev-parse', 'HEAD') !== target.sha) {
      run('git', ['fetch', '--depth', '1', 'origin', target.sha], checkout);
    }
    run('git', ['checkout', '--detach', target.sha], checkout);
  }
  if (!existsSync(join(checkout, '.git'))
    || readGit(checkout, 'remote', 'get-url', 'origin').replace(/\.git$/, '') !== target.repo.replace(/\.git$/, '')
    || readGit(checkout, 'rev-parse', 'HEAD') !== target.sha
    || readGit(checkout, 'status', '--porcelain', '--untracked-files=no')) {
    throw new Error(`${checkout} is not an unmodified checkout of ${target.repo} at ${target.sha}. Move it aside and rerun; it was not changed.`);
  }
  const dir = join(checkout, target.subdir);
  const marker = join(dir, 'node_modules', `.ricochet-${target.sha}-node${process.versions.node.split('.')[0]}`);
  if (!existsSync(marker)) {
    if (!process.env.npm_execpath) throw new Error('Run the launcher with npm run conduit:moleculer or npm run conduit:express.');
    run(process.execPath, [process.env.npm_execpath, ...target.install], dir);
    writeFileSync(marker, `${target.sha}\n`);
  }
  console.log(`Using ${target.name}@${target.sha}`);
  return dir;
}

async function startMoleculer(requireTarget, port) {
  delete process.env.MONGO_URI;
  const util = requireTarget('node:util');
  // The pinned NeDB still calls the removed util predicates.
  util.isArray = Array.isArray;
  util.isDate = util.types.isDate;
  util.isRegExp = util.types.isRegExp;
  const Db = requireTarget('moleculer-db');
  const Adapter = Db.MemoryAdapter;
  Db.MemoryAdapter = class extends Adapter {
    constructor() { super({ inMemoryOnly: true }); }
  };
  const { ServiceBroker } = requireTarget('moleculer');
  const broker = new ServiceBroker({ ...requireTarget('./moleculer.config'), tracing: false });
  broker.loadServices('./services');
  Object.assign(broker.getLocalService('api').settings, { ip: '127.0.0.1', port });
  await broker.start();
}

async function startExpress(requireTarget, port, ready) {
  Object.assign(process.env, {
    NODE_ENV: 'development',
    NODE_ENV_NEXT_SERVER_ONLY: 'development',
    NEXT_PUBLIC_NODE_ENV: 'development',
    NEXT_TELEMETRY_DISABLED: '1',
    REALWORLD_PG: 'false',
  });
  // The upstream start function accepts a port but not a host. Scope its
  // listener in this process without editing the pinned checkout.
  const application = requireTarget('express').application;
  const listen = application.listen;
  application.listen = function (requestedPort, ...args) {
    return Number(requestedPort) === port
      ? listen.call(this, requestedPort, '127.0.0.1', ...args)
      : listen.call(this, requestedPort, ...args);
  };
  await requireTarget('./app.js').start(port, true, ready);
}

try {
  const name = process.argv[2];
  if (name !== 'moleculer' && name !== 'express') throw new Error('Choose moleculer or express.');
  const target = targets[name];
  const dir = provision(target);
  process.chdir(dir);
  const requireTarget = createRequire(join(dir, 'package.json'));
  const ready = () => console.log(`Ricochet target ${name} ready: http://127.0.0.1:${target.port}`);
  if (name === 'moleculer') {
    await startMoleculer(requireTarget, target.port);
    ready();
  } else {
    await startExpress(requireTarget, target.port, ready);
  }
} catch (error) {
  console.error(`RealWorld launcher: ${error.message}`);
  process.exitCode = 1;
}
