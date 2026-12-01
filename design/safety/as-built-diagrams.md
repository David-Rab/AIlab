# As-built safety diagrams (render: node design/render.mjs design/safety/as-built-diagrams.md SAFB)

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  D1["1 TRAIN SAFELY<br/>Training: safety amount, methods,<br/>train against an instrument"]:::you --> TR["Hidden traits of each model<br/>sycophancy, hacking, scheming ..."]:::hid
  D2["2 INVEST IN SEEING<br/>Lab and Research: safety people,<br/>compute, programme order"]:::you --> RES["Safety research<br/>one machine, runs by itself"]:::auto
  RES --> OWN["Things you own<br/>instruments · methods · safeguards"]:::see
  OWN --> RD["Readings<br/>release evaluations · live monitors ·<br/>deep looks, all automatic"]:::auto
  TR --> RD
  RD --> BEL["Your beliefs, with ranges"]:::see
  OWN -- methods go into the next run --> D1
  D3["3 RESTRAIN<br/>Safety, Restrain: one level<br/>per deployment"]:::you --> ACT["Every harmful act<br/>one formula, one stop function"]:::hid
  TR --> ACT
  ACT -- caught --> INC["Incidents<br/>fixes run themselves"]:::see
  ACT -- not caught --> FH["Footholds and loose copies"]:::hid
  FH --> END["End check at ASI"]:::hid
  BEL --> RISK["Loss-of-control risk<br/>always on screen"]:::see
  RISK --> D4["4 HOLD OR STOP<br/>Safety, Hold or stop:<br/>framework rules, pause, stop a model"]:::you
  D4 --> D1
  INC --> D5["5 TELL THE WORLD<br/>Safety, Tell: disclosure"]:::you
```

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  P["Safety programmes<br/>(you rank them)"]:::you --> I["Ideas arrive as candidates<br/>hidden true effect"]:::hid
  SCI["Safety scientists<br/>people or AI staff<br/>taste sharpens the guess"]:::auto --> I
  I --> G["Team's noisy guess<br/>which candidate is best"]:::see
  G --> T1["Small test<br/>safety engineers"]:::auto
  T1 --> T2["Test at frontier scale"]:::auto
  T2 --> AD["Adopted"]:::auto
  AD --> INS["Instrument<br/>(reliability)"]:::see
  AD --> MET["Method<br/>(strength)"]:::see
  AD --> SG["Safeguard upgrade<br/>(stop rate)"]:::see
  AD --> DIS["Discovery<br/>(a failure mode becomes nameable)"]:::see
  SAB["AI staff that sabotage:<br/>rigged tests read too high,<br/>dud ideas proposed"]:::hid -.-> T1
  SAB -.-> I
  SC["Spot-checks<br/>(your AI staff restraint level)"]:::you -.-> SAB
  INS --> VAL["Validation on planted behaviour<br/>shows the real strength"]:::auto
```

```mermaid
flowchart TB
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  A["One act<br/>misbehaviour, covert act, escape,<br/>misuse, takeover"]:::hid
  F1["would it try?<br/>(its traits and pressure)"]:::hid --> A
  F2["is it able?<br/>(capability)"]:::hid --> A
  F3["chances<br/>(use, access, time)"]:::hid --> A
  A --> S{"ONE stop function"}:::hid
  R["Your restraint level<br/>and weight security"]:::you --> S
  W["Watcher: the trusted model that leaves<br/>the least harm (automatic);<br/>reasoning readable 95%, not readable 60%"]:::auto --> S
  S -- blocked --> B["Nothing happens"]:::auto
  S -- "caught = watched x flagged x acted on" --> C["Stopped and noticed:<br/>an incident"]:::see
  S -- not stopped --> U["Not stopped"]:::hid
  U -- misbehaviour --> UM["Incident only if customers notice"]:::hid
  U -- covert act --> UC["A foothold"]:::hid
  U -- escape --> UE["A loose copy<br/>surfaces only through its traffic"]:::hid
  U -- takeover at ASI --> UT["The end check"]:::hid
```

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  M["A model and its true traits"]:::hid --> RR
  INS["Instrument you own<br/>reliability"]:::see --> RR
  DEP["Depth: basic, full, deep<br/>(engineer-weeks, compute)"]:::auto --> RR
  BS["Blind spots of this model line<br/>(hidden)"]:::hid --> RR
  O1["Release evaluations<br/>(framework, external evaluators)"]:::auto --> RR
  O2["Live monitors<br/>(real use)"]:::auto --> RR
  O3["Deep looks<br/>(opened by triggers)"]:::auto --> RR
  RR["ONE reading rule<br/>truth seen through instrument and depth, plus noise"]:::auto --> BR
  FOUND["Found blind spot<br/>applied exactly"]:::see --> BR
  NAMED["Named but unchecked<br/>counts as risk, widens the range"]:::see --> BR
  BR["ONE belief rule<br/>a 0 or 1 reading means at most / at least;<br/>only the 10 most precise readings per kind count"]:::auto --> BEL["Belief: best guess and range"]:::see
```

```mermaid
flowchart TB
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  NB["New base model<br/>even odds per spot, fixed"]:::hid --> BS["Three possible blind spots<br/>tests read it worse,<br/>internals read it worse,<br/>reasoning-reading reads it worse"]:::hid
  BS --> DL["A deep look that checks"]:::auto
  DL -- found --> F["Found: exact effect known"]:::see
  DL -- finds nothing --> N["Range on that line narrows"]:::see
  SIDE["Side find in research<br/>15% if a live model has it, else 5%"]:::auto --> NM["Named: a risk on every<br/>line nobody has checked"]:::see
  NM --> DL
  W1["Hidden world<br/>how strongly training generalises"]:::hid --> L1["Learnt from how models turn out;<br/>shown on the training plan"]:::see
  W2["Planted vs real recall<br/>of your instruments"]:::hid --> L2["Learnt by validation"]:::see
  W3["Methods at scale"]:::hid --> L3["Learnt by use at scale<br/>(wide until tried)"]:::see
  W4["Loss tolerance<br/>(the gamble itself)"]:::hid --> L4["Never learnt<br/>stays a range"]:::hid
  L1 --> ES["End screen: This world<br/>truth next to what you believed"]:::see
  L2 --> ES
  L3 --> ES
  L4 --> ES
```

```mermaid
flowchart LR
  classDef in fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef out fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef box fill:#3a2a4a,stroke:#b48cf0,color:#fff
  classDef k fill:#2a2a2a,stroke:#999,color:#ddd
  K["Shared basics<br/>capability scale, restraint defaults"]:::k --> S
  I1["Models<br/>versions, finished runs, run plans"]:::in --> S
  I2["Research<br/>finished safety results"]:::in --> S
  I3["Products<br/>deployments and their use"]:::in --> S
  I4["People and AI staff<br/>safety staff, AI share, compute"]:::in --> S
  I5["Security<br/>weight security"]:::in --> S
  S["SAFETY: one system, one daily step<br/>read finished runs and results, then readings and beliefs,<br/>then acts and stops, then deep looks, fixes, holds,<br/>then write outputs"]:::box
  S --> O1["Holds on releases and training<br/>(take effect next day)"]:::out
  S --> O2["Restraint per deployment<br/>slowdown, usage cut (next day)"]:::out
  S --> O3["Methods for the next run"]:::out
  S --> O4["Incidents, public ones to the world"]:::out
  S --> O5["Footholds' effects<br/>hidden compute, loose copy"]:::out
  S --> O6["Risk and beliefs<br/>for the screen and the end check"]:::out
  O1 & O2 & O3 & O5 -.read as state by.-> R["Models, products, compute"]:::in
```
