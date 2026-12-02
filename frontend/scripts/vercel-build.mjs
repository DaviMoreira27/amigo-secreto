import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist/frontend';
const out = '.vercel/output';
const fn = join(out, 'functions/ssr.func');

rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });

cpSync(join(dist, 'browser'), join(out, 'static'), { recursive: true });
cpSync(join(dist, 'server'), join(fn, 'server'), { recursive: true });
cpSync(join(dist, 'browser'), join(fn, 'browser'), { recursive: true });

writeFileSync(
  join(fn, 'index.mjs'),
  "import { reqHandler } from './server/server.mjs';\nexport default reqHandler;\n",
);
writeFileSync(join(fn, 'package.json'), JSON.stringify({ type: 'module' }));
writeFileSync(
  join(fn, '.vc-config.json'),
  JSON.stringify({
    runtime: 'nodejs22.x',
    handler: 'index.mjs',
    launcherType: 'Nodejs',
    shouldAddHelpers: false,
  }),
);
writeFileSync(
  join(out, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '^/api/(.*)$', dest: '/ssr' },
        { handle: 'filesystem' },
        { src: '^/(.*)$', dest: '/ssr' },
      ],
    },
    null,
    2,
  ),
);
console.log('Vercel build output written to', out);
