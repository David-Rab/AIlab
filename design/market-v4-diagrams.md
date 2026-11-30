# Market v4: business demand, today vs proposed

```mermaid
flowchart LR
  classDef bad fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef ok fill:#1f3a2a,stroke:#6fcf97,color:#fff
  W[Workers who use AI] --> P[Hours they spend using AI<br/>fixed share of their day]
  P --> L[x work added per hour of use<br/>ZERO for any model that cannot<br/>run alone for long]
  L --> C[capped by what the models can do]
  C --> B[Buyers pick a product<br/>by dollars gained, on a fixed yardstick:<br/>early on everything looks the same]
  B --> H[AI work-hours]
  H --> S[x price per work-hour<br/>rivals' compute cost x 1.6<br/>counts only compute-heavy tokens: about $0.30]
  S --> R[Business spend]
  class L,B,S bad
  class W,C,H ok
```

```mermaid
flowchart LR
  classDef new fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef ok fill:#1f3a2a,stroke:#6fcf97,color:#fff
  M[What the models on offer can do<br/>share of the sector's tasks, by level] --> G[x worth it vs the wage<br/>x frictions and law]
  G --> D[adoption speed<br/>sourced, already calibrated]
  D --> A[Share of the sector's work AI does]
  A --> B[Buyers pick a product<br/>by how much more useful it is, as a ratio]
  B --> H[AI work-hours per product]
  H --> T[x tokens per work-hour<br/>all billed tokens, incl. context re-reads;<br/>rises as work gets more agentic]
  T --> S[x price per token<br/>going rate: rivals' cost x markup]
  S --> R[Business spend]
  U[People using AI] -.-> CH[Chat plans and readouts only]
  class B,T new
  class M,G,D,A,H,S ok
```
