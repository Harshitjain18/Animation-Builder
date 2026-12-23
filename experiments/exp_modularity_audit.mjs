// Modularity/purity audit evidence: writes out/experiments/modularity_audit.json.
// Pure Node stdlib; deterministic (no timestamps). Run: node experiments/exp_modularity_audit.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildReport } from '../tools/audit.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = path.join(ROOT, 'out', 'experiments', 'modularity_audit.json');
const report = {
  ...buildReport(),
  evidence: { script: 'experiments/exp_modularity_audit.mjs', source: 'tools/audit.js' },
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
console.log(`modularity audit ${report.ok ? 'PASS' : 'FAIL'} — ${report.pack.files} files, ${report.pack.lines} lines, ${report.pack.violations.length} violations -> ${path.relative(ROOT, outPath)}`);
if (!report.ok) process.exit(1);
