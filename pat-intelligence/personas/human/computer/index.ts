/* Félix's computer (Félix plan, batch 9: W06). A simulated computer: his files, his projects, his notes, a small web.
   Security design (9.1, docs/FELIX-COMPUTER.md): everything lives in ONE SQLite database, FELIX_HOME/computer.db, as rows.
     - no host paths: every path is virtual, normalised and checked (it must be under /home/felix/, no "..", no "//", no
       control characters, at most 200 characters); anything else is refused, never resolved against the real disk
     - no execution: code files are text; "running the tests" is a deterministic result computed from his progress and
       skill, never code being run. This module imports nothing that can touch the real filesystem or run code (a test
       scans it)
     - limits: 2,000 files, 200 KB a file
   His work (9.3) is deterministic and tied to the rest of his life: a coding session moves a project by an amount set by
   his skill (life/skills.ts) and his focus (self-control), adds or changes files from the project's own plan, and logs
   a commit; the tests pass in proportion to how far along and how careful he is. The web (9.2) is made from PUBLIC world
   facts (the STM's line status, Dawson's portal with his assignments, posts about public events on r/montreal, a parts
   store with the world's prices): reading it is another way to learn what's public, never what isn't. */
import path from 'node:path';
import { openSqlite, type Db } from '../life/db.ts';
import { dice } from '../cognition/core/dice.ts';

export const LIMITS = { files: 2000, bytes: 200 * 1024, pathLength: 200 };
const HOME = '/home/felix/';
/** a safe virtual path, or null (never resolved against the real disk) */
export function safePath(p: unknown): string | null {
  if (typeof p !== 'string' || !p || p.length > LIMITS.pathLength) return null;
  if (/[\u0000-\u001f\\]/.test(p) || p.includes('//') || !p.startsWith(HOME)) return null;
  const parts = p.split('/'); if (parts.some((x) => x === '..' || x === '.')) return null;
  if (!/^[A-Za-z0-9_\-./ éèàçÉ]+$/.test(p)) return null;
  return p;
}

interface Feature { name: string; files: Array<[string, string]> }
export interface Project { id: string; name: string; dir: string; plan: Feature[]; done: number; progress: number; tests: { total: number; passing: number }; commits: Array<{ at: string; msg: string }> }
const PROJECTS: Array<Omit<Project, 'done' | 'progress' | 'tests' | 'commits'>> = [
  { id: 'biscuit-bot', name: 'Biscuit Bot (his Discord bot)', dir: HOME + 'code/biscuit-bot/', plan: [
    { name: 'the !biscuit command', files: [['index.js', "const { Client } = require('discord.js');\nconst client = new Client({ intents: [] });\nclient.on('messageCreate', (m) => { if (m.content === '!biscuit') m.reply('woof 🐶'); });\nclient.login(process.env.TOKEN);\n"]] },
    { name: 'a !weather command', files: [['commands/weather.js', "module.exports = async (m) => { m.reply('it\\'s cold in Verdun. it\\'s always cold in Verdun'); };\n"]] },
    { name: 'a command loader', files: [['commands/index.js', "const fs = require('fs');\nmodule.exports = fs.readdirSync(__dirname).filter((f) => f !== 'index.js');\n"]] },
    { name: 'a !habs score command', files: [['commands/habs.js', "module.exports = async (m) => { m.reply('checking the Habs score… (API key TODO)'); };\n"]] },
    { name: 'tests for the commands', files: [['test/commands.test.js', "test('biscuit replies', () => { /* TODO */ });\n"]] }] },
  { id: 'gym-app', name: 'the gym booking app (web dev final project, with Priya and Olivier)', dir: HOME + 'school/gym-booking/', plan: [
    { name: 'the database schema', files: [['db/schema.sql', 'CREATE TABLE slots (id INTEGER PRIMARY KEY, starts TEXT, capacity INTEGER);\nCREATE TABLE bookings (id INTEGER PRIMARY KEY, slot INTEGER, student TEXT);\n']] },
    { name: 'the booking API', files: [['server/routes.js', "router.post('/book', async (req, res) => { /* check capacity, insert */ });\n"]] },
    { name: 'the calendar page', files: [['client/calendar.html', '<main id="calendar"></main>\n'], ['client/calendar.js', '// render the week\n']] },
    { name: 'login with student numbers', files: [['server/auth.js', '// TODO: hash the passwords properly\n']] },
    { name: 'the admin view', files: [['client/admin.html', '<main id="admin"></main>\n']] },
    { name: 'tests and the demo script', files: [['test/api.test.js', '// booking tests\n'], ['DEMO.md', '# Demo\n1. log in\n2. book a slot\n']] }] }
];

export interface ComputerState { v: 1; projects: Record<string, Pick<Project, 'done' | 'progress' | 'tests' | 'commits'>>; log: Array<{ at: string; app: string; text: string }> }

export class Computer {
  private db: Db; s: ComputerState;
  constructor(dir: string, s: ComputerState | null) {
    this.db = openSqlite(path.join(dir, 'computer.db'));
    this.db.exec('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, content TEXT NOT NULL, size INTEGER NOT NULL, mtime TEXT NOT NULL);');
    this.s = s && s.v === 1 ? s : { v: 1, projects: {}, log: [] };
    for (const p of PROJECTS) if (!this.s.projects[p.id]) this.s.projects[p.id] = { done: 0, progress: 0, tests: { total: 0, passing: 0 }, commits: [] };
    if (!this.read(HOME + 'notes/todo.md')) this.write(HOME + 'notes/todo.md', '- finish the gym app\n- Biscuit Bot: habs command\n- buy RAM?? (no)\n', new Date('2026-11-01T12:00:00Z'));
  }
  close(): void { try { this.db.close(); } catch { /* closed */ } }
  read(p: string): string | null { const sp = safePath(p); if (!sp) return null; const r = this.db.prepare('SELECT content FROM files WHERE path = ?').get(sp) as { content: string } | undefined; return r ? r.content : null; }
  /** write a file (refused: a bad path, too big, too many files) */
  write(p: string, content: string, at: Date): boolean {
    const sp = safePath(p); if (!sp || typeof content !== 'string' || Buffer.byteLength(content) > LIMITS.bytes) return false;
    const n = (this.db.prepare('SELECT COUNT(*) AS n FROM files').get() as { n: number }).n; const exists = !!this.db.prepare('SELECT 1 FROM files WHERE path = ?').get(sp);
    if (!exists && n >= LIMITS.files) return false;
    this.db.prepare('INSERT INTO files (path, content, size, mtime) VALUES (?, ?, ?, ?) ON CONFLICT(path) DO UPDATE SET content = excluded.content, size = excluded.size, mtime = excluded.mtime').run(sp, content, Buffer.byteLength(content), at.toISOString());
    return true;
  }
  files(prefix = HOME): Array<{ path: string; size: number; mtime: string }> { const sp = safePath(prefix.endsWith('/') ? prefix + 'x' : prefix) ? prefix : HOME; return (this.db.prepare('SELECT path, size, mtime FROM files WHERE path LIKE ? ORDER BY mtime DESC').all(sp + '%') as Array<{ path: string; size: number; mtime: string }>); }

  /** (9.3) a work session on a project: progress from his skill and focus, the project's next files, a commit, a test run */
  session(projectId: string, at: Date, o: { skill: number; focus: number; hours: number }): { progress: number; feature: string | null; tests: { total: number; passing: number } } | null {
    const def = PROJECTS.find((p) => p.id === projectId); const st = this.s.projects[projectId]; if (!def || !st) return null;
    const step = 0.06 * o.hours * (0.5 + o.skill) * (0.5 + o.focus * 0.5);
    const before = st.progress; st.progress = Math.round(Math.min(1, st.progress + step) * 1000) / 1000;
    let feature: string | null = null; const target = Math.floor(st.progress * def.plan.length + 1e-9);
    while (st.done < target && st.done < def.plan.length) { const f = def.plan[st.done]; for (const [rel, text] of f.files) this.write(def.dir + rel, text, at); feature = f.name; st.done++; st.commits = [...st.commits, { at: at.toISOString(), msg: 'add ' + f.name }].slice(-50); }
    if (!feature && st.progress > before) { const f = def.plan[Math.min(st.done, def.plan.length - 1)]; const rel = f.files[0][0]; const cur = this.read(def.dir + rel) || ''; this.write(def.dir + rel, cur + '// wip ' + at.toISOString().slice(0, 10) + '\n', at); st.commits = [...st.commits, { at: at.toISOString(), msg: 'wip: ' + f.name }].slice(-50); }
    // the tests: written as he goes; how many pass depends on how careful he is (skill), never on running anything
    const total = Math.max(1, Math.round(st.progress * 24)); const careful = 0.7 + o.skill * 0.3; const passing = Math.min(total, Math.round(total * careful - (dice(projectId + at.toISOString().slice(0, 13)) < 0.2 ? 1 : 0)));
    st.tests = { total, passing: Math.max(0, passing) };
    this.s.log = [...this.s.log, { at: at.toISOString(), app: 'editor', text: def.name + ': ' + (feature ? 'added ' + feature : 'worked on it') + ' (' + Math.round(st.progress * 100) + '%, tests ' + st.tests.passing + '/' + st.tests.total + ')' }].slice(-100);
    return { progress: st.progress, feature, tests: st.tests };
  }

  /** (9.2) the simulated web: pages made from public world facts (and his own school portal) */
  page(site: string, facts: { lineStatus: string | null; assignments: Array<{ text: string; due: string; progress: number }>; publicEvents: Array<{ what: string; at: string }>; ramPrice: number | null; weather: string | null }): { title: string; lines: string[] } | null {
    if (site === 'stm') return { title: 'STM — Métro status', lines: ['Green line: ' + (facts.lineStatus || 'normal service'), 'Orange line: normal service'] };
    if (site === 'portal') return { title: 'Dawson — My courses', lines: facts.assignments.map((a) => a.text + ' — due ' + a.due + (a.progress >= 1 ? ' (handed in)' : '')) };
    if (site === 'reddit') return { title: 'r/montreal', lines: facts.publicEvents.slice(0, 8).map((e) => e.what) };
    if (site === 'parts') return { title: 'PC parts — Memory', lines: [facts.ramPrice !== null ? '32 GB DDR5-6000: $' + facts.ramPrice.toFixed(2) : 'out of stock'] };
    if (site === 'weather') return { title: 'Météo Montréal', lines: [facts.weather || '—'] };
    return null;
  }
  browse(at: Date, site: string, lines: string[]): void { this.s.log = [...this.s.log, { at: at.toISOString(), app: 'browser', text: site + ': ' + (lines[0] || '') }].slice(-100); }

  view(): Record<string, unknown> {
    return { projects: PROJECTS.map((p) => ({ id: p.id, name: p.name, progress: this.s.projects[p.id].progress, features: this.s.projects[p.id].done + '/' + p.plan.length, tests: this.s.projects[p.id].tests, lastChange: (this.s.projects[p.id].commits.at(-1) || { msg: '' }).msg })), files: this.files().slice(0, 40), log: this.s.log.slice(-20).reverse() };
  }
}
