/** `npm run dev -w @tlt/explore`: Vite dev server; data from sites/dist/data/v1/. */
import { createServer } from 'vite';
import { viteConfig } from './vite';

const { config } = await viteConfig('development');
const server = await createServer(config);
await server.listen();
server.printUrls();
