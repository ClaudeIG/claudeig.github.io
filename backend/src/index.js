// Entry point of the Worker. The pipeline bundles this file into dist/worker.js.
// Durable Object classes listed in backend.json must be exported from here.
import { handle } from './api.js';

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch {
      return new Response(JSON.stringify({ error: 'internal error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
  },

  // Runs on the schedules listed under "crons" in backend.json (none yet).
  async scheduled() {},
};
