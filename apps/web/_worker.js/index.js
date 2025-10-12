// This file configures the Pages Function

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Forward to the actual Next.js worker
    const response = await import('./.vercel/output/static/_worker.js/index.js')
      .then(worker => worker.default.fetch(request, env, ctx));

    return response;
  }
};

export const config = {
  runtime: 'edge',
 compatibility_flags: ['nodejs_compat'],
  compatibility_date: '2024-01-01'
};
