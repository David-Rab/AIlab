# Proposed safety mechanics (render: node design/render.mjs design/safety/mechanics-diagrams.md SAFM)

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  D1[1 TRAIN SAFELY<br/>run plan: safety amount,<br/>train against?]:::you --> TR[Hidden traits<br/>trait graph, kept]:::hid
  RES[Research<br/>ONE machine: candidates,<br/>taste matters]:::auto --> OWN[Owned things<br/>instruments · methods · safeguards]:::see
  D2[2 INVEST IN SEEING<br/>safety people, compute,<br/>research priority]:::you --> RES
  D2 --> RD
  OWN --> RD[ONE reading rule<br/>release evals · live monitors ·<br/>deep looks, all automatic]:::auto
  TR --> RD
  RD --> BEL[Beliefs with ranges]:::see
  OWN -- methods, automatic --> D1
  TR --> ACT[Every act, ONE formula<br/>would try x able x chances x not stopped]:::hid
  D3[3 RESTRAIN<br/>one level per deployment]:::you --> ACT
  ACT -- caught --> INC[Incidents<br/>fixes run themselves]:::see
  ACT -- not caught --> FH[Footholds, escapes]:::hid
  FH --> END[End check at ASI]:::hid
  BEL --> RISK[Loss-of-control risk]:::see
  RISK --> D4[4 HOLD OR STOP<br/>framework rules]:::you
  D4 --> D1
  INC --> D5[5 TELL THE WORLD<br/>disclosure]:::you
```

```mermaid
flowchart LR
  classDef in fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef out fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef box fill:#3a2a4a,stroke:#b48cf0,color:#fff
  classDef k fill:#2a2a2a,stroke:#999,color:#ddd
  K[Shared basics, below both<br/>capability scale, level of a model]:::k
  I1[Models<br/>versions, finished runs, run plans]:::in --> S
  I2[Research<br/>finished safety results]:::in --> S
  I3[Products<br/>deployments and their use]:::in --> S
  I4[People and AI staff<br/>safety staff, AI share, compute]:::in --> S
  I5[Security<br/>weight security]:::in --> S
  K --> S
  S[SAFETY, one unit<br/>reads only its declared inputs,<br/>once a day]:::box
  S --> O1[Holds<br/>on releases and training]:::out
  S --> O2[Restraint per deployment<br/>slowdown, usage cut]:::out
  S --> O3[Methods for the next run]:::out
  S --> O4[Incidents, public ones to the world]:::out
  S --> O5[Footholds' effects<br/>hidden compute, loose copy]:::out
  S --> O6[Risk and beliefs<br/>for the screen and the end check]:::out
  O1 & O2 & O3 & O5 -.read as state by.-> R[Models, products, compute]:::in
```
