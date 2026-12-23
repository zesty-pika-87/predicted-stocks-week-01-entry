// Sandbox entrypoint: copy PREDICTED.json to /output. Live bot: node/bot.mjs.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
try {
  copyFileSync(join(botDir, 'PREDICTED.json'), join(outDir, 'PREDICTED.json'));
  console.log('PREDICTED.json copied');
} catch (err) {
  console.error(`copy failed: ${(err as Error).message}`);
  process.exit(1);
}
