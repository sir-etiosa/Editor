import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabase } from './db.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const db = openDatabase();
const app = createApp({ db, staticDir: path.join(root, '..', 'client', 'dist') });
const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`Inkwell listening on http://localhost:${port}`));
