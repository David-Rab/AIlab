# Safety info structure: proposal (render: node design/render.mjs design/safety/info-diagrams.md SAFI)

```mermaid
flowchart TB
  classDef l0 fill:#5a3a10,stroke:#f2b84b,color:#fff
  classDef l1 fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef l2 fill:#2a2a2a,stroke:#999,color:#ddd
  classDef al fill:#5c1f1f,stroke:#f07070,color:#fff
  R["L0 · always visible<br/><b>Loss-of-control risk</b> 9% (3–24%) ▲"]:::l0
  A["L0 · alert channel<br/>only when a decision is due:<br/>a hold, a legal clock, a suspicion found"]:::al
  R --> Q
  Q["L1 · SAFETY overview: one picture<br/>risk = would it try? × would it be stopped? × what has slipped out<br/>the band = how much we don't know"]:::l1
  Q --> T1["Would it try?<br/><i>Train safely</i>"]:::l1
  Q --> T2["How sure are we?<br/><i>Invest in seeing</i><br/>sight vs capability race"]:::l1
  Q --> T3["Would it be stopped?<br/><i>Restrain</i>"]:::l1
  Q --> T4["What is held?<br/><i>Hold or stop</i>"]:::l1
  Q --> T5["What happened?<br/><i>Tell the world</i>"]:::l1
  T1 --> D1["L2 · models: four family bars with ranges<br/>what the next run pushes / removes"]:::l2
  T2 --> D2["L2 · instruments: reliability on this model<br/>validation and cases running (automatic)"]:::l2
  T3 --> D3["L2 · acts table, safeguards per deployment<br/>slowdown each costs"]:::l2
  T4 --> D4["L2 · framework rules, what triggers next"]:::l2
  T5 --> D5["L2 · incidents, disclosure status"]:::l2
  D1 & D2 & D3 & D4 & D5 --> L3["L3 · tooltips: traits, evidence, each reading, formulas, codex"]:::l2
```
