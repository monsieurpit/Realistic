/* Network states from dynamics, not thresholds (roadmap §62, §59 "nervous"; PatOS 4.6.0 beta 12; docs/FELIX-AFFECT.md §5;
   FELIX-EMBODIMENT-RESEARCH §5.1 "L2: neural populations", the research option after L1).

   Two populations, each an excitatory/inhibitory pair in the Wilson–Cowan form (Wilson & Cowan 1972), which inhibit each
   other: a task-positive network (TPN: attention on what he's doing) and the default-mode network (DMN: mind-wandering,
   thinking about himself and others). They're anticorrelated in people (Fox et al. 2005). A salience signal switches
   between them (the salience network: Menon & Uddin 2010): something that stands out (a strong body signal, a percept,
   high arousal) drives the TPN and the vigilant state.

     inputs     task demand (how demanding the activity is), arousal (core affect), sleepiness, salience
     dynamics   τ·dE/dt = −E + S(wEE·E − wEI·I − wX·E_other + input), τ·dI/dt = −I + S(wIE·E); S a sigmoid. Integrated
                in 1-minute steps (a few hundred multiplications per simulated hour)
     reading    focused when the TPN leads, wandering when the DMN leads, vigilant when salience is high and the TPN is
                strongly active. Because of mutual inhibition, the state has hysteresis: once settled, it takes more
                than the threshold to flip, as attention does
   The parameters are this model's (chosen so both states are stable and switching happens in minutes), not fitted to
   brain data. Deterministic. */
export interface NetState { v: 1; tpn: [number, number]; dmn: [number, number]; mode: 'focused' | 'wandering' | 'vigilant'; switches: number; lastAt: string | null }
const S = (x: number): number => 1 / (1 + Math.exp(-x));
const r4 = (n: number): number => Math.round(n * 10000) / 10000;
const W = { ee: 6, ei: 3, ie: 9, x: 5, bias: -1.2, off: 1, tau: 4 /* minutes; picked by a grid search for two stable states with hysteresis (beta 12) */ };

export class Networks {
  s: NetState;
  constructor(s: NetState | null) { this.s = s && s.v === 1 ? s : { v: 1, tpn: [0.5, 0.4], dmn: [0.2, 0.2], mode: 'focused', switches: 0, lastAt: null }; }
  /** integrate `minutes` with these inputs (each 0–1, arousal −1…1) */
  step(minutes: number, o: { demand: number; arousal: number; sleepy: number; salience: number }): NetState['mode'] {
    const n = Math.min(240, Math.max(0, Math.round(minutes))); let [te, ti] = this.s.tpn, [de, di] = this.s.dmn;
    const inT = W.bias + o.demand * 4.2 + o.salience * 2.5 + Math.max(0, o.arousal) * 1.2 - o.sleepy * 1.8;
    const inD = W.bias + (1 - o.demand) * 2.2 + o.sleepy * 1.2 - o.salience * 1.5 + 0.6;
    for (let k = 0; k < n; k++) {
      const nte = te + (-te + S(W.ee * te - W.ei * ti - W.x * de + inT - W.off)) / W.tau, nti = ti + (-ti + S(W.ie * te - 4)) / W.tau;
      const nde = de + (-de + S(W.ee * de - W.ei * di - W.x * te + inD - W.off)) / W.tau, ndi = di + (-di + S(W.ie * de - 4)) / W.tau;
      te = nte; ti = nti; de = nde; di = ndi;
    }
    this.s.tpn = [r4(te), r4(ti)]; this.s.dmn = [r4(de), r4(di)];
    const mode: NetState['mode'] = te > de ? (o.salience > 0.5 || o.arousal > 0.5 ? 'vigilant' : 'focused') : 'wandering';
    if (mode !== this.s.mode) { this.s.switches++; this.s.mode = mode; } return mode;
  }
  view(): Record<string, unknown> { return { mode: this.s.mode, taskNetwork: this.s.tpn[0], defaultMode: this.s.dmn[0], switches: this.s.switches }; }
}
