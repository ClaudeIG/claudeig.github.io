// Builds the Wrangler config for the backend deploy. The config is written by
// this trusted script, never by Claude: Claude supplies only the bundled
// worker, SQL migrations and backend.json, a small file that may name Durable
// Object classes and cron schedules. Everything else is fixed here.
//
//   node make-config.mjs --check <backend.json>      validate only
//   node make-config.mjs <backend.json> <out-file>   write the config (needs env)
import fs from 'node:fs';

const CLASS_RE = /^[A-Z][A-Za-z0-9]{0,39}$/;
const CRON_RE = /^[0-9A-Za-z*\/,\-# ?L]{9,60}$/;
const MAX_CLASSES = 5;
const MAX_CRONS = 3;

export function readBackendJson(file) {
  let raw = {};
  if (file && fs.existsSync(file)) {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('backend.json must be a JSON object');
  }
  const unknown = Object.keys(raw).filter((k) => !['durable_objects', 'crons'].includes(k));
  if (unknown.length) {
    throw new Error(`backend.json has keys that are not allowed: ${unknown.join(', ')}. Only "durable_objects" and "crons" can be set; ask Idan for anything else.`);
  }
  const classes = raw.durable_objects ?? [];
  const crons = raw.crons ?? [];
  if (!Array.isArray(classes) || classes.some((c) => typeof c !== 'string' || !CLASS_RE.test(c))) {
    throw new Error('"durable_objects" must be a list of class names like "Room"');
  }
  if (new Set(classes).size !== classes.length) throw new Error('"durable_objects" has duplicates');
  if (classes.length > MAX_CLASSES) throw new Error(`at most ${MAX_CLASSES} Durable Object classes`);
  if (!Array.isArray(crons) || crons.some((c) => typeof c !== 'string' || !CRON_RE.test(c) || c.trim().split(/\s+/).length !== 5)) {
    throw new Error('"crons" must be a list of 5-field cron expressions like "17 3 * * *"');
  }
  if (crons.length > MAX_CRONS) throw new Error(`at most ${MAX_CRONS} cron schedules`);
  return { classes, crons };
}

/** Room -> ROOM, GameRoom -> GAME_ROOM */
export function bindingName(className) {
  return className.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
}

export function buildConfig({ classes, crons }, env) {
  const need = (name, re) => {
    const v = (env[name] ?? '').trim();
    if (!re.test(v)) throw new Error(`${name} is missing or invalid`);
    return v;
  };
  const config = {
    name: need('WORKER_NAME', /^[a-z0-9][a-z0-9-]{0,62}$/),
    main: 'src/worker.js',
    no_bundle: true,
    compatibility_date: '2026-10-01',
    compatibility_flags: ['nodejs_compat'],
    workers_dev: true,
    preview_urls: false,
    send_metrics: false,
    vars: { ALLOWED_ORIGIN: need('ALLOWED_ORIGIN', /^https:\/\/[a-z0-9.-]+$/) },
    d1_databases: [
      {
        binding: 'DB',
        database_name: need('D1_DATABASE_NAME', /^[a-z0-9][a-z0-9_-]{0,62}$/),
        database_id: need('D1_DATABASE_ID', /^[0-9a-f-]{32,36}$/),
        migrations_dir: 'migrations',
      },
    ],
    triggers: { crons },
  };
  if (classes.length) {
    config.durable_objects = {
      bindings: classes.map((c) => ({ name: bindingName(c), class_name: c })),
    };
    // One migration step per class, in list order. The list is append-only.
    config.migrations = classes.map((c, i) => ({ tag: `v${i + 1}`, new_sqlite_classes: [c] }));
  }
  return config;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const args = process.argv.slice(2);
    if (args[0] === '--check') {
      readBackendJson(args[1]);
      console.log('backend.json ok');
    } else {
      const [input, output] = args;
      if (!output) throw new Error('usage: make-config.mjs <backend.json> <out-file>');
      const config = buildConfig(readBackendJson(input), process.env);
      fs.writeFileSync(output, `${JSON.stringify(config, null, 2)}\n`);
      console.log(`Wrote ${output}: worker "${config.name}", ${config.durable_objects?.bindings.length ?? 0} Durable Object classes, ${config.triggers.crons.length} cron schedules`);
    }
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exit(1);
  }
}
