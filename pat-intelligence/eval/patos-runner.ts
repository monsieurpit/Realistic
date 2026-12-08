/* A real PatOS for the PatCode benchmark (5.0): a PatOS server and a headless browser, started once. An app is built the
   way PatCode builds it (PatOS.studio.toApp) and mounted the way PatCode runs it (PatOS.patapps.mount, in its sandboxed
   frame), so run_app reads the app's real console (errors that only happen when it runs) and test_app really clicks,
   types and presses keys inside it (the same run.test() PatCode uses), then reads what the screen shows.
     const os = await startPatOS(); await os.run(files); await os.test(steps); await os.close();
   The browser is muted and headless; PatOS's data goes to a temporary folder. */
/// <reference lib="dom" />
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');

export interface Screen { text: string; controls: string[] }
export interface RunResult { console: string[]; errors: number; warnings: number; running: boolean; error?: string }
export interface TestResult { error?: string; steps: string[]; screen: Screen; console: string[]; errors: number; warnings: number }

export async function startPatOS() {
  if (!process.env.PATOS_DATA) process.env.PATOS_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'patcode-bench-'));
  const H = require(path.join(ROOT, 'test', 'helpers.js'));
  const srv = await H.startServer(); const browser = await H.browser();
  if (!browser) { srv.stop(); throw new Error('no headless browser (playwright) here'); }
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  await H.boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => {
    const W: any = window; const P: any = W.PatOS;
    await P.loadPitCode(); P.setSetting('theme', 'light'); P.wm.closeAll();
    const box = document.createElement('div'); box.id = 'bench-stage';
    box.style.cssText = 'position:fixed;left:0;top:0;width:420px;height:640px;z-index:99999;background:#fff';
    document.body.appendChild(box);
    W.__bench = { run: null, logs: [] };
  });
  let n = 0;
  const api = {
    /* build and start the app; after a moment, what its console said */
    async run(files: Record<string, string>, waitMs = 2500): Promise<RunResult> {
      n++;
      return page.evaluate(async ({ files, waitMs, n }) => {
        const W: any = window; const P: any = W.PatOS; const B = W.__bench;
        if (B.run) { try { B.run.stop(); } catch (e) { /* gone */ } B.run = null; }
        const box = document.getElementById('bench-stage')!; box.innerHTML = ''; B.logs = [];
        const meta = { name: 'Bench ' + n, id: 'local.bench.app' + n, version: '1.0.0', author: '', description: '', icon: '✨', color: '#0a84ff', permissions: [], language: 'pitcode', entry: 'main.pitx' };
        let app; try { app = P.studio.toApp({ name: meta.name, meta, files }); } catch (e: any) { return { console: ['ERROR: ' + (e.message || e)], errors: 1, warnings: 0, running: false, error: String(e.message || e) }; }
        try { B.run = await P.patapps.mount(app, box, { setTitle() {}, close() {} }, { onConsole: (t: string, err: boolean, level: string) => B.logs.push((err ? 'ERROR: ' : level === 'warn' ? 'WARNING: ' : '') + t) }); }
        catch (e: any) { return { console: ['ERROR: ' + (e.message || e)], errors: 1, warnings: 0, running: false, error: String(e.message || e) }; }
        await new Promise((r) => setTimeout(r, waitMs));
        const lines = B.logs.slice(-30);
        return { console: lines, errors: lines.filter((l: string) => l.startsWith('ERROR')).length, warnings: lines.filter((l: string) => l.startsWith('WARNING')).length, running: !!B.run };
      }, { files, waitMs, n });
    },
    /* steps ({click}, {type, into}, {key}) inside the running app, then what the screen shows */
    async test(steps: unknown[]): Promise<TestResult> {
      return page.evaluate(async (steps) => {
        const W: any = window; const B = W.__bench;
        if (!B.run || !B.run.test) return { error: 'The app is not running: run_app first and fix its errors.', steps: [], screen: { text: '', controls: [] }, console: [], errors: 0, warnings: 0 };
        const before = B.logs.length; const r = await B.run.test(steps || []); await new Promise((x) => setTimeout(x, 300));
        const lines = B.logs.slice(before).slice(-30);
        return { error: r && r.error, steps: (r && r.steps) || [], screen: (r && r.screen) || { text: '', controls: [] }, console: lines, errors: lines.filter((l: string) => l.startsWith('ERROR')).length, warnings: lines.filter((l: string) => l.startsWith('WARNING')).length };
      }, steps as any);
    },
    /* a picture of the running app (for the nightly report) */
    async shot(file: string) { const el = await page.$('#bench-stage'); if (el) await el.screenshot({ path: file }); },
    async stop() { await page.evaluate(() => { const B = (window as any).__bench; if (B.run) { try { B.run.stop(); } catch (e) { /* gone */ } B.run = null; } }); },
    async close() { try { await browser.close(); } catch (e) { /* closed */ } srv.stop(); }
  };
  return api;
}
