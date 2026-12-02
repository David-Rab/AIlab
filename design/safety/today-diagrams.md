# Safety today: diagram sources (render: node design/render.mjs design/safety/today-diagrams.md SAF)

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  TR[Training runs<br/>what you train on and how hard]:::you --> TRA[Hidden traits of each model<br/>17 tendencies: games tests, fakes alignment,<br/>schemes, seeks power ...]:::hid
  TRA --> ACT[What the model tries<br/>misbehaves, works against the lab,<br/>copies itself out]:::hid
  TRA --> INS[Instruments read it<br/>tests, reasoning reading, internals]:::see
  INS --> BEL[Your beliefs<br/>best guess + range per trait]:::see
  ACT --> STOP{Stopped?}
  SG[Safeguards<br/>monitors, control protocol,<br/>review, restrictions]:::you --> STOP
  STOP -- caught --> INC[Incidents you see]:::see
  STOP -- not caught --> FH[Hidden footholds<br/>backdoors, hidden compute,<br/>escaped copies ...]:::hid
  FH --> EXP[Exposure<br/>misalignment x unstopped x footholds]:::hid
  EXP --> END[Ending: control lost?<br/>checked at ASI, or by an escaped copy]:::hid
  BEL --> RISK[Loss-of-control risk<br/>your estimate of the same check]:::see
  RES[Safety research<br/>18 lines]:::you --> INS
  RES --> SG
  RES --> MET[Training fixes]:::you
  MET --> TR
  INC --> RESP[Cases, responses, disclosure]:::you
  RESP --> BEL
  FW[Safety framework<br/>rules that hold releases and training]:::you
  BEL -.-> FW
  FW -.-> TR
```

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  Q[Run quantities<br/>RL compute and what it rewards,<br/>graders, task length, AI and synthetic data,<br/>pressure on the reasoning, copies deployed]:::you --> S[9 training pressures]:::hid
  S --> G[30 cause-and-effect links<br/>e.g. hacking → persona → faking → scheming<br/>each link's strength hidden per world]:::hid
  G --> T[17 hidden traits]:::hid
  ST[Safety training amount<br/>minimal / standard / heavy]:::you --> R[Removal]:::hid
  M[Training methods<br/>inoculation, anti-scheming, constitution ...<br/>strength hidden per world]:::you --> R
  INS[What your instruments can see]:::see -- only what is seen gets removed --> R
  R --> T
  X[Extra pushes<br/>22 hidden unknown failure modes<br/>successor pull from AI-done R&D<br/>teacher traits in distillation<br/>shared memory, daily drift]:::hid --> T
  T --> MIS[Misalignment index<br/>one weighted sum of 10 traits]:::hid
  T --> MASK[Masks<br/>instruments you trained against read less]:::hid
```

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  RS[Safety research results]:::you --> I[36 techniques<br/>22 read, 4 contain, 11 fix]:::you
  I --> K[4 instrument kinds<br/>behavioural tests, reasoning reading,<br/>internals, formal checks]:::see
  K --> REL[True reliability on this model<br/>base x the line's hidden efficacy<br/>x fades with the capability gap<br/>x trained-against, eval awareness,<br/>unreadable reasoning, masks]:::hid
  REL --> RD[Readings]:::see
  OCC[6 occasions that take readings<br/>eval suite, external evaluators,<br/>weekly monitors, heavy-training audit,<br/>research findings, cases]:::you --> RD
  RD --> B[Beliefs per model per trait<br/>best guess, range, evidence list]:::see
  V[Validation jobs<br/>plant behaviour, count what is found]:::you --> TRU[Your trust in each instrument<br/>per model]:::see
  DIS[Disagreements between kinds]:::see --> TRU
  TRU -.only what you believe.-> SL[Sight limit<br/>the highest capability you can still read]:::see
  B --> GAP[Tests vs real use gap<br/>how eval awareness shows]:::see
```

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  A1[PATH 1 - every day, every product and internal agent lane<br/>8 misbehaviour acts + unknown-mode act<br/>+ misuse by people + copying itself out]:::hid --> A2[chance = would try x able to<br/>x chances x not stopped]:::hid
  A2 --> A3[Incident card<br/>severity 1-5, apparent cause, legal clock]:::see
  A3 --> A4[Case, cause-aware response,<br/>disclose or not]:::you
  B1[PATH 2 - the internal AI workforce<br/>5 covert acts: sabotage safety work, steer research,<br/>steer the successor, plant a backdoor, hide compute]:::hid --> B2{caught?}
  B2 -- yes --> B3[internal incident]:::see
  B2 -- no --> B4[Footholds, 5 kinds<br/>hidden, suspected, located, removed]:::hid
  A1 -- copying itself out --> B4
  B4 --> C1[PATH 3 - the end check<br/>exposure = misalignment index<br/>x not stopped x 1 + footholds]:::hid
  C1 --> C2[Control lost if exposure is above<br/>the world's hidden tolerance:<br/>at ASI, or an escaped copy at SAR]:::hid
```
