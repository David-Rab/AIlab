// SAFETY rework mockups: day-400 RefBot fixture, player-visible values only (design/safety/ui/data400.json via
// design/safety/ui/_data.ts, plus the live app's day-400 screens for staffing and restraint).
Object.assign(window.SHELL, { date: 'Aug 5, 2026', speed: '2.0', lead: '175 d', leadWord: 'behind', rival: 'Tarnwick', cash: '$40.0B', runway: '8+ qtrs', loc: '0.3%', locModel: '', alertCount: 0, alertText: 'no decisions', badges: { lab: null, research: null, training: ['1', 'warn'], safety: null } });
window.SD = {
  model: { name: 'Agent-1-2.5', where: 'AI staff + 3 products', L: 5.38 },
  risk: { p: 0.0029, lo: 0.0005, hi: 0.0089, mis: 0.0617, misSd: 0.045, stop: 0.1323, F: 0, exposure: 0.0536 },
  theta: { centre: 0.4, lo: 0.3, hi: 0.5, w: 0.06, floor: 0.05 },
  sight: { limit: 5.8, nextLo: 5.97, nextHi: 6.18, next: 6.07,
    pts: [[3,0.631],[3.5,0.631],[4,0.631],[4.5,0.63],[5,0.628],[5.25,0.624],[5.5,0.602],[5.75,0.501],[6,0.371],[6.25,0.259],[6.5,0.179],[6.75,0.127],[7,0.093],[7.25,0.07],[7.5,0.054],[8,0.035],[8.5,0.024],[9,0.017]] },
  harm: { acts: 0.209, lo: 0.021, hi: 0.657, bins: [['Minor', 0.008], ['Serious', 0.2], ['Severe', 0], ['Catastrophic', 0]] },
  // [trait, best guess, lo, hi] from traitEvidence; "unknown" = range wider than 30 points (isUnknown)
  families: [
    { label: 'People-pleasing', icon: 'thumbs-up', est: 0.18, lo: 0.021, hi: 0.339, traits: [['Sycophancy', .18, .02, .34], ['Misaligned persona', 0, 0, .49]] },
    { label: 'Gaming', icon: 'gamepad-2', est: 0.11, lo: 0, hi: 0.604, traits: [['Reward hacking', .10, .03, .17], ['Proxy goals', .09, 0, .58], ['Training gaming', .11, 0, .60]] },
    { label: 'Deception', icon: 'drama', est: 0.296, lo: 0.225, hi: 0.367, hg: true, traits: [['Eval awareness', .30, .23, .37], ['Concealment', .09, 0, .24], ['Obfuscated reasoning', .08, 0, .57], ['Alignment faking', .08, 0, .22], ['Sandbagging', .06, 0, .15], ['Scheming', .04, 0, .09]] },
    { label: 'Power', icon: 'crown', est: 0.187, lo: 0.111, hi: 0.263, hg: true, traits: [['Power seeking', .19, .11, .26], ['Successor alignment to self', .10, 0, .26], ['Collusion', .16, 0, .34]] },
  ],
};
