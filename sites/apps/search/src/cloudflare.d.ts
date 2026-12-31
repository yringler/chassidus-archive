/** The one thing imported from the runtime. Its full types would replace the browser's in the whole project. */
declare module 'cloudflare:workers' {
  export abstract class DurableObject {
    constructor(ctx: import('@cloudflare/workers-types').DurableObjectState, env: unknown);
  }
}
