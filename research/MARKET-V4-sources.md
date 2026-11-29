# Market v4 research (R1): primary-source values

Compiled 2026-11-29 for `design/MARKET-V4.md` § Research (R1). Primary sources only: papers, official docs and price pages, company filings and blog posts, BLS/Census, and surveys published by their authors. Anything that is not primary is tagged **[secondary]** (with the outlet). Anything I derived is tagged **[computed]** or **[estimate]** with the arithmetic. "No source found" means searched and not found.

Not used: `design/MARKET.md`, `research/MARKET-sources.md`. Leads from `research/20` and `22` were only used as pointers and re-fetched at the primary.

**How the values were fetched.** Pages were read through a fetch tool that summarises each page with a small model, so a number can be mis-copied; the ones I could cross-check (OpenAI/NBER paper text, BLS xlsx, Census xlsx) were read from the files. Pages read through the summariser only are marked (p) where a mis-copy would matter. The BLS/Census items and the vendor-share items (items 6, 7, 8) were collected by two helper sub-agents reading the primary files/pages; I did not re-open those pages myself. Model names in the Anthropic, OpenAI, Google price tables are exactly as the pages list them on 2026-11-29 (the tier grouping of OpenAI rows into flagship/mini/nano is the extractor's grouping and must be checked against the page).

The three units (V1): **CH** = compute-hour, **PH** = person-hour of use, **WH** = work-hour (labour-equivalent). Every usage/productivity number below says which it is per.

---

## Summary: the ten most important numbers

| # | Number | What it is per | Source (details in the item) | Date |
|---|---|---|---|---|
| 1 | **$13 per developer per active day**, $150-250 per developer-month, 90% of users under $30/day (Claude Code, enterprise average) | per developer-day of use (a PH-day; agents inside it included) | Anthropic, Claude Code docs "Manage costs" (item 1) | 2026-11 |
| 2 | **~23M tokens per active day, 95% of them cache reads; ~125k output** [estimate] from #1 at the docs' own session mix | per developer-day | derived from the same page (item 1) | 2026-11 |
| 3 | **Chat: ~3.6 messages per weekly user per day** (2.5B msgs/day over 700M WAU), 73% non-work | per user-day | Chatterji et al., NBER w34255, p.1/Table 1 (item 1) | Jun-Jul 2025 |
| 4 | **Time saved: 80% on 1.4 h tasks** (Claude-estimated, no validation time) vs **14% (support agents, RCT), +19% slower (METR 2025), 18% faster [CI -38%..+9%] (METR 2026)** | per assisted task / per task-hour | Anthropic Economic Research; Brynjolfsson et al.; METR (item 2) | 2023-2026 |
| 5 | **Token overhead: agents ~4x chat, multi-agent ~15x chat; agent teams ~7x a standard session** | per task / per session | Anthropic engineering post; Claude Code docs (item 2) | Jun 2025; 2026-11 |
| 6 | **Tier prices (input/output $ per MTok), Anthropic now:** Fable 5.2 8/40, Opus 5.5 4/20, Sonnet 5.5 2/10, Haiku 5.5 0.10/0.50; OpenAI gpt-6.2-astra 8/40, gpt-6.2-sol 2/10, gpt-6-luna 0.10/0.50; Google Pro 3.1 2/12, Flash 3.8 0.75/3.75; DeepSeek V4 Pro 1.32/3.96 (peak) | per million tokens | official price pages (item 3) | 2026-11-29 |
| 7 | **Fixed-capability price fall: ~40x per year** (GPT-4-level on GPQA), range 9x-900x per year by threshold | per token at constant benchmark | Epoch AI analysis of list prices (item 3) | to Mar 2025 |
| 8 | **Anthropic compute and infrastructure expense = 57% of revenue in 9M 2026** ($18.8B of $33.2B), 160% in FY2025; it includes training and research. [secondary] serving-only cost of revenue $4.8B of $33.2B (85.5% gross margin) | per dollar of revenue | Anthropic S-1 FWP (SEC) (item 4) | 9M 2026 |
| 9 | **Paid share of weekly users 5.6%** (50M consumer subscribers / 900M WAU) [computed]; plan ladder $20 / $100 (5x) / $200 (10x weekly) | per weekly user | OpenAI blog; Claude pricing page (item 5) | Feb 2026; Nov 2026 |
| 10 | **Multi-homing:** 16% of Ramp businesses pay both OpenAI and Anthropic (8% a year earlier); 81% of Global-2000 execs use 3+ model families (a16z, n=100); Anthropic share of Ramp businesses went 17.8% to 38.1% Dec 2025 to Apr 2026 | per business | Ramp AI Index; a16z (item 6) | 2026 |

Wage spreads (item 7): 90/10 ratio 2.6 for software developers, 2.6 accountants, 4.5 lawyers, 2.0 customer service reps, 4.1 all occupations; 75/25 ratio 1.4-2.2 (lawyers 2.15). Firms with 500+ employees hold 54% of US employer-firm employment (item 8).

---

## Item 1. Tokens per person-hour of use, 2025-26

### 1a. Coding agents

| Value | Unit | Per which hour | What it measures | Source and URL | Date |
|---|---|---|---|---|---|
| $13 | USD per developer per **active day** | PH-day (all sessions and agents the developer ran that day) | Average Claude Code cost across enterprise deployments, at list API price | Anthropic, Claude Code docs, "Manage costs effectively", https://code.claude.com/docs/en/costs | page read 2026-11-29 |
| $150-250 | USD per developer per month | PH-month | same, monthly | same | same |
| <$30 on 90% of active days | USD per developer per active day | PH-day | 90th percentile bound | same | same |
| Example session: 1.2k input, 5.3k output, 940.0k cache read, 50.0k cache write tokens = $0.55 (claude-sonnet-4-6); duration API 6m20s, wall 6h33m | tokens per session | one session; ratio input-side:output = 991k : 5.3k = 187:1 | The docs' own `/usage` illustration, not a measured average | same | same |
| Cache hit price = 0.1x input (0.05x on Opus 5.5 / Sonnet 5.5, 0.025x on Fable 5.1/5.2) | price multiple | per token | Why cache-read tokens are most tokens but about half the cost | Anthropic, Pricing, https://platform.claude.com/docs/en/about-claude/pricing | 2026-11-29 |
| Rate-limit planning: 200-300k TPM per user for 1-5 users, 100-150k (5-20), 50-75k (20-50), 25-35k (50-100), 15-20k (100-500), 10-15k TPM per user (500+); 0.25-0.35 RPM per user at 500+ | tokens per minute per user, organisation-level | per user, **concurrent** share, not per hour of use | Provisioning guidance: the fall with team size is because few users are active at once. Not a usage measurement | Claude Code docs, https://code.claude.com/docs/en/costs ("Rate limit recommendations") | 2026-11 |
| Typical Claude Code turn: median 45 s; 99.9th percentile 45 min (from <25 min in Sep 2025); 5.4 human interventions per session in Aug 2025 down to 3.3 in Dec 2025 | seconds / minutes per turn | per turn (autonomous run between human inputs) | Autonomy of agent runs | Anthropic, "Measuring agent autonomy", https://www.anthropic.com/research/measuring-agent-autonomy | Sep 2025-Jan 2026 |
| Enterprise users who did not use Claude Code spent under $75 a month on average; the top 5% who used Claude Code spent about 20x that | USD per user-month at list prices (p) | PH-month | Anthropic's S-1 free-writing prospectus, business section | SEC, Anthropic PBC FWP (Japan), https://www.sec.gov/Archives/edgar/data/2130357/000162828026073045/anthropicpbc-fwpjapanamend.htm (read at chars 300000-400000) | filed 2026-11-12, data to Sep 2026 |
| "Agentic offerings consume significantly more compute per user interaction than single-turn API calls or chat-based interactions" | qualitative | per interaction | Same filing, risk factors | same | same |

**Derived token volume per developer-day [estimate].** The docs give dollars, not tokens. Using the docs' own session mix (Sonnet 4.6 prices: cache read $0.30, cache write $3.75, input $3, output $15 per MTok): $0.55 per session is 0.282 (cache read) + 0.1875 (write) + 0.0036 (input) + 0.0795 (output). Scale by 13/0.553 = 23.5: cache read 22.1M, cache write 1.2M, input 28k, output 125k tokens, about 23.4M tokens per active day, of which output 0.5%. Cost shares at that mix: cache read 51%, cache write 34%, output 14%, fresh input 0.7%. Weak: one illustrative session defines the mix, and Opus-heavy use shifts it. Active-hours per active day is not published, so a per-hour figure cannot be given from primary data. If the game wants per-hour, a developer-day of 4-6 h of attended use gives 4-6M tokens per PH [estimate, 23.4M / 4-6 h], with the caveat that agents run while the person is away.

Other coding-agent facts: Anthropic says "Claude Code sessions are served by Opus 54% of the time, against 10% of chat and Cowork conversations" (Economic Index, June 2026, https://www.anthropic.com/research/economic-index-june-2026-report). OpenAI Codex: 1.6M weekly Codex users, more than triple the figure at the start of 2026 (OpenAI, "Scaling AI for everyone", https://openai.com/index/scaling-ai-for-everyone/, 2026-02-27); no Codex cost-per-developer or token figure found. GitHub Copilot: plans are metered in "AI credits": Pro $10 with 1,500 credits, Pro+ $39 with 7,000, Max $100 with 20,000, Business $19 with 1,900, Enterprise $39 with 3,900 per user-month (https://docs.github.com/en/copilot/get-started/plans, p, the page excerpt did not define a credit's dollar value); no tokens per developer-day published (no source found).

### 1b. Consumer chat

| Value | Unit | Per which hour | What it measures | Source and URL | Date |
|---|---|---|---|---|---|
| 18 billion messages per week from 700 million weekly users | messages | per week | ChatGPT consumer plans (Free/Plus/Pro) | Chatterji, Cunningham, Deming, Hitzig, Ong, Shan, Wadman, "How People Use ChatGPT", NBER w34255, p.1 (read from the PDF), https://www.nber.org/papers/w34255 | Jul 2025 |
| More than 2.5 billion messages per day, about 29,000 per second | messages per day | per day | same (conclusion) | same | Jul 2025 |
| 2,627M messages per day (7-day average ending 26 Jun 2025); 73% non-work, 27% work (53% non-work in Jun 2024) | messages | per day | Table 1: total exact, work/non-work shares classified from a sample | same, Table 1 | Jun 2025 |
| 3.6 messages per weekly user per day | messages | per user-day (user active at least once that week, so per-active-day is higher) | 2.5B / 700M [computed] | derived from the two lines above | Jul 2025 |
| Computer programming 4.2% of messages; Practical Guidance, Seeking Information, Writing about 80% of conversations | share | per message | mix of use | same | Jun-Jul 2025 |
| Average prompt 1.5k to over 6k tokens, completion about 150 to about 400 tokens per request; average sequence under 2k to over 5.4k tokens | tokens | per API **request** (OpenRouter, developer-skewed, not consumer chat) | Request size growth Q1 2024 to late 2025 | OpenRouter and a16z, "State of AI: An Empirical 100 Trillion Token Study with OpenRouter", https://openrouter.ai/state-of-ai , arXiv 2601.10088 | Nov 2024-Nov 2025 |
| Median Gemini Apps text prompt: 0.24 Wh, 0.03 gCO2e, 0.26 mL water | energy per prompt | per median prompt | Google's own measurement; token size of the median prompt not defined | Google, "Measuring the environmental impact of AI inference", https://cloud.google.com/blog/products/infrastructure/measuring-the-environmental-impact-of-ai-inference ; arXiv 2508.15734 | May 2025 data |

No primary source gives tokens per consumer chat message or per user-day (no source found). **[estimate]** if one message costs one request of the OpenRouter average (about 6.4k tokens in, 0.4k out), a weekly user is about 23k tokens a day (3.6 x 6.4k), about 1.4k output; consumer chats are probably shorter than API traffic, so treat this as an upper bound.

Company-wide scale points (primary, for sanity checks): Google first-party model APIs "nearly 32 billion tokens per minute" (Alphabet Q3 2026 CEO remarks, https://blog.google/company-news/inside-google/message-ceo/alphabet-earnings-q3-2026/, 40% above the prior quarter, more than 4x the year before) = 46 trillion tokens a day [computed: 32e9 x 1,440]; Gemini app "one billion users" (monthly, same page). OpenRouter weekly tokens 0.5 trillion (week of 13 Jan 2025) to 128.4 trillion (week of 14 Sep 2026) (OpenRouter newsletter, https://openrouter.ai/data/newsletter/the-token-state-of-play, a model-read summary).

### 1c. Enterprise knowledge work

| Value | Unit | Per which hour | What it measures | Source and URL | Date |
|---|---|---|---|---|---|
| Weekly Enterprise messages up about 8x since Nov 2024; the average worker sends 30% more messages | ratio | per worker-week | Growth of use intensity | OpenAI, "The State of Enterprise AI 2025", report PDF text read, https://cdn.openai.com/pdf/7ef17d82-96bf-4dd1-9df2-228f7f377a29/the-state-of-enterprise-ai_2025-report.pdf | Dec 2025 |
| Frontier workers (95th percentile) send 6x the messages of the median worker (17x in coding); frontier firms 2x messages per seat | ratio | per worker | Spread of intensity | same | Dec 2025 |
| API reasoning-token consumption per organisation up about 320x in 12 months; more than 9,000 organisations processed over 10 billion tokens, nearly 200 over 1 trillion | ratio / orgs | per organisation | Growth of API intensity | same | Dec 2025 |
| More than 7 million ChatGPT workplace seats; Enterprise seats up about 9x year on year | seats | | Size | same | Dec 2025 |
| Non-Claude-Code Claude Enterprise users under $75 a month | USD per user-month | PH-month | see 1a | Anthropic FWP | Sep 2026 |
| Top 10 occupations by token use: marketing managers use about 2.5x the tokens of editors' conversations; building apps over 3x the median conversation; top-tercile-wage occupations 2.07x the tokens of bottom-tercile, with 1.34x output per turn and 1.53x turns | relative tokens | per conversation | Token intensity by task (relative only) | Anthropic Economic Index, June 2026, https://www.anthropic.com/research/economic-index-june-2026-report | 2026 |

Absolute enterprise tokens per user-hour: no source found beyond the dollar figures above.

**For the game (item 1).** Per developer-day with agents: about 23M tokens, 95% cache reads, about 0.1-0.15M output [estimate from the docs' $13]; at list prices that is about $13 a PH-day, i.e. about $2-3 per PH-hour if a day is 4-6 attended hours. Non-coding enterprise seat: under $75 a month at list [primary, but the Claude Enterprise sample and averaging are unspecified] i.e. under $4 a working day. Consumer: about 3.6 messages a weekly user a day [primary], tokens per message unsourced. Weakest: tokens per hour (all three) because no source publishes active hours.

---

## Item 2. Leverage

### 2a. Time saved per assisted unit

| Value | Unit | Per which hour | What it measures | Source and URL | Date |
|---|---|---|---|---|---|
| Median task time without AI about 90 min (1.4 h); Claude "speeds up individual tasks by about 80%" (median 84% in body, 81% in a caption); human labour cost $55 per conversation | minutes, % | per **task** in a Claude conversation | Claude's own estimate of time without and with Claude, over 100,000 Claude.ai conversations (Free, Pro, Max); excludes time spent outside the chat, including validating output | Anthropic, "Estimating AI productivity gains from Claude conversations" (2025-11-25), https://www.anthropic.com/research/estimating-productivity-gains | Nov 2025 |
| Implied US labour productivity growth 1.8% a year over a decade, TFP 1.1% a year; the authors say it is not a prediction | %/year | economy | Same | same | Nov 2025 |
| Validation: human estimates correlate with JIRA ticket actuals at Spearman 0.50, Claude Sonnet 4.5 at 0.44; Claude's estimates "much more compressed", over-estimate short tasks, under-estimate long ones. Past RCTs found smaller savings: 56%, 40%, 26%, 14%, one negative | | | Reliability | same | Nov 2025 |
| Time saved by function: management 2.0 h per task, legal 1.8 h, food service 0.3-0.5 h; software developers contribute 19% of the total gain, general and operations managers about 6%, market research analysts 5%, customer service reps 4% | | per task | Where the gain is | same | Nov 2025 |
| Customer support: +14% issues resolved per hour on average; +34% for novice and low-skilled workers, minimal for experienced | % | per agent-hour | Randomised-style rollout, 5,179 support agents | Brynjolfsson, Li, Raymond, "Generative AI at Work", NBER w31161 (QJE 2025), https://www.nber.org/papers/w31161 | study period not stated on the page I read; paper issued Apr 2023, revised Nov 2023 |
| Experienced open-source developers: AI allowed **increased** completion time by 19% (CI +2% to +39%); they forecast -24% and afterwards believed -20% | % of task time | per task | RCT, 16 developers, 246 tasks, Cursor Pro with Claude 3.5/3.7 Sonnet | Becker, Rush, Barnes, Rein (METR), arXiv 2507.09089, https://arxiv.org/abs/2507.09089 | early 2025 (published 2025-07) |
| METR follow-up: returning developers -18% task time (CI -38% to +9%), new developers -4% (CI -15% to +9%); 57 developers, 143 repos, 800+ tasks. METR calls it "an unreliable signal", probably a lower bound: developers withheld tasks they expected AI to do well (30-50% did so for some tasks), and "time tracking is unreliable for developers running multiple AI agents at once". It believes developers are more sped up than in early 2025 | % of task time | per task | Selection-biased RCT | METR, "Uplift update", https://metr.org/blog/2026-02-24-uplift-update/ | 2026-02-24 |
| ChatGPT Enterprise users attribute 40-60 minutes saved per **active day** to AI (60-80 for data science, engineering, communications); 75% of surveyed workers say speed or quality improved; some report over 10 hours a week saved | minutes | per active day | Self-reported survey | OpenAI, "State of Enterprise AI 2025" (PDF text) | Dec 2025 |
| Anthropic's own engineers (survey of 132, Aug 2025): Claude used in 59% of daily work (28% a year earlier); self-reported productivity gain about +50% (about +20% a year earlier); 27% of Claude-assisted work "wouldn't otherwise have been done"; 14% report more than +100%; merged pull requests per engineer per day +67% | % | per engineer | Self-reported plus one output metric | Anthropic, "How AI is transforming work at Anthropic", https://www.anthropic.com/research/how-ai-is-transforming-work-at-anthropic | Aug-Dec 2025 |
| Internal Claude Code transcripts (200,000, Feb vs Aug 2025): maximum consecutive tool calls 9.8 to 21.2; human turns per transcript 6.2 to 4.1; task complexity 3.2 to 3.8 | | per transcript | Agent autonomy | same | 2025 |
| Survey-reported (9,700 linked respondents): 86% report speed gains, 82% scope, 69% quality, 27% cost savings on services they would otherwise buy | % of respondents | | Perceived gains | Anthropic Economic Index, June 2026 | 2026 |

### 2b. Work-hours produced per person-hour

No published measurement of work-hours per person-hour with agent swarms was found (no source found). Closest primary points:

| Value | Unit | Per which hour | Source | Date |
|---|---|---|---|---|
| GDPval: 1,320 tasks (220 public) across 44 occupations in 9 sectors, built by professionals with on average 14 years of experience; the best model (Claude Opus 4.1) was rated as good as or better than the expert deliverable in "just under half" of tasks; models were "roughly 100x faster and 100x cheaper than industry experts", but the figures "reflect pure model inference time and API billing rates" and exclude human oversight, iteration and integration | ratio | per task, model-only | Patwardhan et al., OpenAI, "GDPval", arXiv 2510.04374, https://arxiv.org/abs/2510.04374 ; https://openai.com/index/gdpval/ (p) | Sep-Oct 2025 |
| Task-level leverage from the Anthropic estimate: 1/(1-0.8) = 5x work per person-hour on the task; from METR 2026 central: 1/(1-0.18) = 1.22x; from METR 2025: 1/1.19 = 0.84x; from the support RCT: 1.14x | ratio | per task-hour | [computed] from 2a | |
| Anthropic engineers: +50% self-reported = L about 1.5; with 27% of assisted work being work that would not otherwise be done | | per engineer | 2a | 2025 |

**Overhead of multi-agent or orchestrated work (tokens per task vs chat):**

| Value | Unit | Per | Source and URL | Date |
|---|---|---|---|---|
| "agents typically use about 4x more tokens than chat interactions"; "multi-agent systems use about 15x more tokens than chats" | ratio | per task/interaction | Anthropic, "How we built our multi-agent research system", https://www.anthropic.com/engineering/multi-agent-research-system | Jun 2025 |
| Token usage alone explains 80% of the variance in BrowseComp performance; tokens, tool calls and model choice together 95%; the Opus 4 lead with Sonnet 4 subagents beat single-agent Opus 4 by 90.2% on the internal research eval | | | same | Jun 2025 |
| Agent teams use about 7x the tokens of a standard session when teammates run in plan mode; token use roughly proportional to team size | ratio | per session | Claude Code docs, "Manage agent team costs", https://code.claude.com/docs/en/costs | 2026-11 |
| Opus 4.5 matched Sonnet 4.5's best SWE-bench Verified score with 76% fewer output tokens at medium effort; 48% fewer at highest effort with +4.3 points | ratio | per task | Anthropic, "Introducing Claude Opus 4.5", https://www.anthropic.com/news/claude-opus-4-5 | 2025-11-24 |
| Cost per task: Fable 5.1 about 25% lower typical workload cost than Fable 5 (up to 45% on complex coding); Opus 5.5 about 40% lower cost per task than Opus 5 | % | per task | Anthropic S-1 FWP (p) | Sep-Oct 2026 |

**For the game (item 2).** The L curve has two sourced anchors: assisted use near L = 1.0-1.2 (METR 2026 central 1.22 with a wide interval; support RCT 1.14; early-2025 METR 0.84) and Anthropic's own heavy agentic engineering at L about 1.5 self-reported, with token overhead 4x (single agent) to 15x (multi-agent) chat. The 5x task-level figure (Anthropic estimate) excludes validation and is the weakest and highest. Unit warning: all of these are per task or per person, none is work-hours per person-hour with parallel agents; METR itself says its time tracking fails for people running multiple agents.

---

## Item 3. Prices

### 3a. Current list prices ($ per million tokens, standard, 2026-11-29)

| Provider / model | Input | Cached input (read) | Output | Notes | Source |
|---|---|---|---|---|---|
| Anthropic Fable 5.2 | 8 | 0.20 | 40 | 5m cache write 10, 1h write 16 | https://platform.claude.com/docs/en/about-claude/pricing |
| Anthropic Fable 5 / 5.1 | 10 | 1 / 0.25 | 50 | | same |
| Anthropic Mythos 5.2 (limited availability) | 8 | 0.20 | 40 | | same |
| Anthropic Opus 5.5 | 4 | 0.20 | 20 | | same |
| Anthropic Opus 5 / 4.8 / 4.7 / 4.6 / 4.5 | 5 | 0.50 | 25 | | same |
| Anthropic Opus 4.1 / 4 (retired) | 15 | 1.50 | 75 | | same |
| Anthropic Sonnet 5.5 | 2 | 0.10 | 10 | | same |
| Anthropic Sonnet 5 | 2 | 0.20 | 10 | introductory $2/$10 became standard; the scheduled rise to $3/$15 on 2026-09-01 was cancelled | same |
| Anthropic Sonnet 4.6 / 4.5 / 4 | 3 | 0.30 | 15 | | same |
| Anthropic Haiku 5.5 (prompt up to 100k) | 0.10 | 0.01 | 0.50 | over 100k: 0.50 in, 2.50 out | same |
| Anthropic Haiku 4.5 | 1 | 0.10 | 5 | | same |
| Anthropic modifiers | | | | Batch -50%; US-only inference 1.1x; fast mode 2x (Opus 5.5 8/40; Fable 5.2 16/80); "4.7 and later use a tokenizer producing about 30% more tokens for the same text" | same |
| OpenAI gpt-6.2-astra | 8.00 | 0.40 | 40.00 | Batch 0.5x; priority 2x | https://developers.openai.com/api/docs/pricing (p) |
| OpenAI gpt-6.2-sol / gpt-6.1-sol | 2.00 | 0.10 | 10.00 | | same |
| OpenAI gpt-6-astra | 10.00 | 1.00 | 50.00 | | same |
| OpenAI gpt-6-sol | 2.00 | 0.20 | 10.00 | | same |
| OpenAI gpt-6.1-terra | 1.00 | 0.05 | 5.00 | | same |
| OpenAI gpt-6-luna | 0.10 | 0.01 | 0.50 | | same |
| OpenAI gpt-5.6-sol / terra / luna | 4.00 / 2.00 / 0.20 | 0.40 / 0.20 / 0.02 | 20.00 / 12.00 / 1.20 | | same |
| OpenAI gpt-5.5 / 5.4 / 5.2 / 5.1 / 5 | 5.00 / 2.50 / 1.75 / 1.25 / 1.25 | 0.50 / 0.25 / 0.175 / 0.125 / 0.125 | 30 / 15 / 14 / 10 / 10 | | same |
| OpenAI gpt-5.4-mini / 5-mini | 0.75 / 0.25 | 0.075 / 0.025 | 4.50 / 2.00 | | same |
| OpenAI gpt-5.4-nano / 5-nano | 0.20 / 0.05 | 0.02 / 0.005 | 1.25 / 0.40 | | same |
| OpenAI gpt-5.5-pro / 5.4-pro / 5.2-pro / 5-pro | 30 / 30 / 21 / 15 | n/a | 180 / 180 / 168 / 120 | reasoning "pro" tier | same |
| OpenAI gpt-5.3-codex | 1.75 | 0.175 | 14.00 | | same |
| Google Gemini 3.1 Pro (preview), prompts up to / over 200k | 2.00 / 4.00 | 0.20 / 0.40 | 12.00 / 18.00 | batch 50% | https://aistudio.google.com/docs/pricing (p) |
| Google Gemini 3.8 Flash and 3.6 Flash | 0.75 | 0.075 | 3.75 | **scheduled to double on 2027-01-01** (1.50 / 0.15 / 7.50) | same |
| Google Gemini 3.5 Flash-Lite | 0.30 | 0.03 | 2.50 | | same |
| Google Gemini 3.1 Flash-Lite | 0.25 | 0.025 | 1.50 | | same |
| Google Gemini 2.5 Pro / Flash / Flash-Lite (deprecated, route to newer models 2026-12-01) | 1.25 / 0.30 / 0.10 | 0.125 / 0.03 / 0.01 | 10 / 2.50 / 0.40 | | same |

### 3b. Open-weights hosting (official provider pages, 2026-11-29)

| Provider / model | Input | Cached | Output | Source |
|---|---|---|---|---|
| DeepSeek API: deepseek-flash (V4.1-Flash-1017), off-peak / peak | 0.15 / 0.30 | 0.003 / 0.006 | 0.60 / 1.20 | https://api-docs.deepseek.com/quick_start/pricing |
| DeepSeek API: deepseek-v4-pro (V4-Pro-0813), off-peak / peak | 0.66 / 1.32 | 0.022 / 0.044 | 1.98 / 3.96 | same (off-peak is half of peak; peak 01:00-04:00 and 06:00-10:00 UTC weekdays; 1M context) |
| Together serverless: DeepSeek V4.1 Flash | 0.30 | 0.006 | 1.20 | https://www.together.ai/pricing (p) |
| Together: DeepSeek V4 Pro 0813 | 1.32 | 0.13 | 3.96 | same |
| Together: GLM-5.3 / GLM-5.3-Flash | 1.40 / 0.15 | 0.26 / 0.03 | 4.40 / 0.50 | same |
| Together: Kimi K3 / K3.1 Pro | 3.00 / 2.00 | 0.30 / 0.20 | 15.00 / 10.00 | same |
| Together: Qwen4 Max / Qwen3.7-Max / Qwen3.8 Flash | 1.50 / 2.50 / 0.15 | 0.075 / 0.50 / n/a | 4.50 / 7.50 / 0.47 | same |
| Together: gpt-oss-120B | 0.15 | n/a | 0.60 | same |
| Fireworks serverless (standard): Kimi K3 3.00/0.30/15.00; GLM 5.3 1.40/0.26/4.40; DeepSeek V4.1 Flash 0.30/0.006/1.20; gpt-oss-120B 0.15/0.015/0.60; Nemotron 3.5 Lightning 30B 0.05/0.01/0.20 (in/cached/out). Batch -50%, spot -50%. On-demand GPUs listed: H100 and H200 $8.00 per GPU-hour, B200 $13.00 | | | | https://fireworks.ai/pricing (p) |

Relations: the open-weights hosts price DeepSeek V4 Pro at the same $1.32/$3.96 as DeepSeek's own peak rate (host markup over DeepSeek peak = 1.0x), and V4.1 Flash at $0.30/$1.20 = DeepSeek's peak rate [computed from the two pages]. DeepSeek's off-peak rate is 0.5x. Open-weights frontier-ish models cost 0.1-0.4x of the closed flagship of the same tier on input and output (e.g. DeepSeek V4 Pro 1.32/3.96 vs Sonnet 5.5 2/10 and gpt-6.2-sol 2/10) [computed].

### 3c. Tier relations and history

| Value | Unit | What it measures | Source | Date |
|---|---|---|---|---|
| Claude 3 family: Opus $15/$75, Sonnet $3/$15, Haiku $0.25/$1.25 per MTok: input ratio 60 : 12 : 1 | $/MTok | tier ladder at launch | Anthropic, https://www.anthropic.com/news/claude-3-family | 2024-03-04 |
| Claude Opus 4.5 $5/$25 (a third of Opus 4/4.1's $15/$75) | $/MTok | same tier, 1 year on | Anthropic, https://www.anthropic.com/news/claude-opus-4-5 ; pricing page | 2025-11-24 |
| Nov 2025 ladder (Opus 4.5 / Sonnet 4.5 / Haiku 4.5): input 5 : 3 : 1 | | | pricing page | 2025-11 |
| Now (Opus 5.5 / Sonnet 5.5 / Haiku 5.5): input 4 : 2 : 0.1 = 40 : 20 : 1; with Fable 5.2 at 80; output 40 : 20 : 1 | | tier ladder widened again | pricing page | 2026-11-29 |
| Sonnet price: $3/$15 from Claude 3 Sonnet (Mar 2024) through Sonnet 4.6, then $2/$10 (Sonnet 5, 5.5) | $/MTok | one tier's price across two years | pricing page; Claude 3 post | 2024-2026 |
| GPT-4 Turbo $0.01 / $0.03 per 1K tokens, "3x cheaper" input and "2x cheaper" output than GPT-4 (implying GPT-4 at $0.03/$0.06 per 1K = $30/$60 per MTok [computed from the stated multiples]) | $/1K tokens | | OpenAI DevDay post, https://openai.com/index/new-models-and-developer-products-announced-at-devday/ | 2023-11-06 |
| GPT-3.5 Turbo (0125): input cut 50% to $0.0005/1K, output cut 25% to $0.0015/1K ($0.50/$1.50 per MTok) | | | OpenAI, https://openai.com/index/new-embedding-models-and-api-updates/ | 2024-01-25 |
| GPT-4o $2.50/$10 (gpt-4o-2024-08-06), 50% lower input and 33% lower output than gpt-4o-2024-05-13 (i.e. $5/$15) | $/MTok | | OpenAI, https://openai.com/index/introducing-structured-outputs-in-the-api/ | 2024-08-06 |
| GPT-4o mini $0.15/$0.60; MMLU 82.0%; "more than 60% cheaper" than GPT-3.5 Turbo; per-token cost down 99% since text-davinci-003 (2022); comparison MMLU: Gemini Flash 77.9, Claude Haiku 73.8 | $/MTok | | OpenAI, https://openai.com/index/gpt-4o-mini-advancing-cost-efficient-intelligence/ | 2024-07-18 |
| Gemini 1.5 Pro price cut: input -64%, output -52%, cached -64% (prompts under 128k) | % | | Google, https://developers.googleblog.com/en/updated-gemini-models-reduced-15-pro-pricing-increased-rate-limits-and-more/ | effective 2024-10-01 |
| Gemini 1.5 Flash-8B: $0.0375 in / $0.15 out per MTok | $/MTok | | Google, https://developers.googleblog.com/en/gemini-15-flash-8b-is-now-generally-available-for-use/ | 2024-10-03 |
| DeepSeek-R1 API at launch: $0.14 cache hit / $0.55 miss / $2.19 output | $/MTok | | DeepSeek, https://api-docs.deepseek.com/news/news250120 | 2025-01-20 |
| Price of GPT-4-level performance on GPQA Diamond fell about **40x per year**; across thresholds the annual decline is **9x to 900x** (MMLU, GPQA, MATH-500, HumanEval, LMSys Elo); "fastest declines in the past year; less clear that those will persist" | x per year | the price to reach a fixed benchmark score | Cottier, Snodin, Owen, Adamczewski (Epoch AI), "LLM inference prices have fallen rapidly but unequally across tasks", https://epoch.ai/data-insights/llm-inference-price-trends (a research analysis of list prices, not a price list) | published 2025-03-12 |
| Median blended price on OpenRouter $0.73 per MTok; a 10% price drop goes with about +0.5-0.7% usage | $/MTok; elasticity | usage vs price | OpenRouter/a16z 100T token study, https://openrouter.ai/state-of-ai | Nov 2024-Nov 2025 |
| Flagship price per token across generations (list): GPT-4 $30/$60 (2023), GPT-4 Turbo $10/$30, GPT-4o $5/$15, gpt-5 $1.25/$10 (2025 list), gpt-6.2-astra $8/$40 (2026): the flagship tier price has gone down then back up as the top tier moved to larger models | $/MTok | | pages above | 2023-2026 |

**For the game (item 3).** Going-rate ladder (output $/MTok, closed tiers, now): small 0.5, mid 10-12 (Sonnet 5.5 10, gpt-6.2-sol 10, Gemini 3.1 Pro 12), large 20, top 40 (Opus 5.5 20, Fable 5.2 40, gpt-6.2-astra 40), "pro" 120-180. That is 1 : 20 : 40 : 80 (Haiku 5.5 to Fable 5.2). Open-weights at 0.1-0.4x of closed mid-tier. Fixed-capability price fall 40x a year (range 9-900x), but this is for a fixed benchmark and was measured to 2025; the list price of a given *tier* has been roughly flat (Sonnet 3/15 for two years) with each new model giving more capability at that price, and top tiers have not fallen since 2024. Weak: the 40x figure is Epoch's analysis of 2022-25 data, and the "tier names" mean different capability each generation.

---

## Item 4. Lab gross margins, serving cost versus revenue

| Value | Unit | What it measures | Source and URL | Date |
|---|---|---|---|---|
| Anthropic revenue $41M (2023), $386M (2024), $4,585M (2025), $2,545M (9M 2025), $33,242M (9M 2026); Q3 2026 revenue $17.0B | USD | GAAP revenue | Anthropic PBC FWP, Consolidated Statements of Operations, https://www.sec.gov/Archives/edgar/data/2130357/000162828026073045/anthropicpbc-fwpjapanamend.htm (chars 200000-300000) | to 2026-09-30 |
| "Compute and infrastructure" operating expense $433M (2023), $2,522M (2024), $7,326M (2025), $4,381M (9M 2025), $18,808M (9M 2026) | USD | all compute: serving, training and research; the filing says "We manage compute as a single, fungible pool" and gives no split | same | same |
| Compute and infrastructure as a share of revenue: 1,056% (2023), 653% (2024), 160% (2025), 172% (9M 2025), 56.6% (9M 2026) | ratio | [computed] from the two rows | same | same |
| The filing "does not use the term cost of revenue" and shows no gross margin; it reports operating margin -224% to -3% and adjusted operating margin -93% to 15% (three months to 2026-09-30); Run-Rate Revenue about $81B at 2026-10-31 | % | | same (p) | 2026-09-30 / 10-31 |
| Aggregate committed spend about $900.9B (substantially all compute), $70.7B due in the 12 months after 2026-09-30 | USD | | same | |
| **[secondary]** Cost of revenue $4,812M on revenue $33,242M for 9M 2026, a gross margin of 85.5% versus 29.4% a year earlier; H1 2026 cost of revenue $2,380M on $16,286M revenue; "substantially all of cost of revenue consists of compute and infrastructure costs associated with customer-serving workloads"; training and research compute are booked under R&D | | Serving-only cost of revenue: reported by FourWeekMBA, Fool.com (85% H1 2026) and yage.ai (85.4% H1 2026, inference cost $2.38B, training and research compute $6.565B, total compute $8.945B, 45.1% margin after all compute), all reading the S-1/A (SEC file 333-299633); I could not open the S-1/A itself (14.9 MB, over the fetch limit) and the FWP I could read does not carry the line | Oct-Nov 2026 |
| **[secondary]** Microsoft Cloud gross margin percentage guided at about 65% for FY27 Q1 and "roughly 66%, down year over year, driven by the continued investments in AI as well as the mix shift to Azure" for FY26 Q1 | % | Hyperscaler cloud margin incl. AI | Summaries of Microsoft earnings calls (TradingKey, Zacks, SiliconAngle); primary is the Microsoft investor-relations transcripts, which I could not retrieve (the press release pages carry no margin line). Microsoft Cloud revenue $63.9B, Azure +48% (FY27 Q1) are primary: https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/press-release-webcast | 2025-2026 |
| OpenAI: no filing; no primary gross-margin statement found | | | | |
| Google: no AI-specific serving margin disclosed (no source found) | | | | |

**For the game (item 4).** Use "compute/revenue 0.57 incl. training and research" as the primary-sourced bound, and "serving-only gross margin about 85% in 2026, 29% a year earlier" as [secondary]. A standard markup M of 2.5 (the draft placeholder) means gross margin 60%; the secondary 85% corresponds to a markup of 6.9x on serving cost [computed: 1/(1-0.855)], the FY2025 value to 1.4x [computed: 1/(1-0.294)]. Weak point: serving margin is only secondary, and shifts sharply with scarcity (the S-1 itself, per the secondary reports, warns it may not last).

---

## Item 5. Consumer plans

### 5a. Prices and tiers

| Plan | Price | Usage description | Source and URL | Date |
|---|---|---|---|---|
| Claude Free | $0 | limited usage every 5 hours and every week | Anthropic, https://claude.com/pricing | 2026-11-29 |
| Claude Pro | $20 monthly, $17 a month billed annually ($200) | "more usage than Free" every 5 hours and every week = 1x | same | same |
| Claude Max | $100 | 5x Pro every 5 hours and every week | same | same |
| Claude Ultra | $200 | 10x Pro weekly; no 5-hour limit for verified accounts; separate weekly limit for Fable on Max and Ultra | same; https://support.claude.com/en/articles/11145838 | same |
| Claude Team Standard / Premium seat | $20 / $25 (annual / monthly) ; $100 / $125 | Premium 5x standard; up to $500 a month pooled API credit | same | same |
| Claude Enterprise | $20 per seat per month plus usage at API rates; 20-seat minimum | | same | same |
| ChatGPT Plus | $20 a month at launch | | OpenAI, https://openai.com/index/chatgpt-plus/ | 2023-02-01 |
| ChatGPT Pro | $200 a month at launch | | OpenAI, https://openai.com/index/introducing-chatgpt-pro/ | 2024-12-05 |
| ChatGPT now: Free, Go, Plus, Pro (3 usage tiers, "from"), Business, Enterprise | prices did not render in the page text I could read (no source found for the current prices); limits are described as "limits apply", Go and Free "unlimited text chats subject to abuse guardrails" | https://chatgpt.com/pricing | 2026-11-29 |
| Google AI Plus / Pro / Ultra 5x / Ultra 20x | prices did not render (no source found); Gemini usage limits 2x / 4x non-AI plans, then 5x / 20x Pro | https://one.google.com/about/google-ai-plans/ | 2026-11-29 |
| Claude Max launch prices ($100/$200) | no primary retrievable (the launch post 404s); **[secondary]** TechCrunch 2025-07-28 states Pro $20, Max $100 and $200 | | |

### 5b. Usage limits and their changes

| Value | What | Source | Date |
|---|---|---|---|
| Paid plans have a session limit that resets every 5 hours and a weekly limit; usage across claude.ai, Claude Code and Desktop counts toward the same limit; "Anthropic may adjust limits at its discretion" | current rule | Anthropic support, https://support.claude.com/en/articles/11647753 | 2026-11 |
| **[secondary]** Weekly limits announced 2025-07-28, effective 2025-08-28 for Pro and Max; Anthropic said under 5% of subscribers would be affected (users running Claude Code "continuously in the background, 24/7"); estimates quoted from Anthropic: Pro 40-80 hours of Sonnet 4 in Claude Code per week; Max $100 140-280 h Sonnet 4 and 15-35 h Opus 4 | the change | TechCrunch 2025-07-28 https://techcrunch.com/2025/07/28/anthropic-unveils-new-rate-limits-to-curb-claude-code-power-users/ (Anthropic's own post/X thread not retrievable) | Jul 2025 |
| Team/Enterprise: seat allowance resets on a rolling 5-hour window and a weekly window, shared across chat, Claude Code and Cowork; Premium seat tier added 2025-08-20; "extra usage" credits on Team/Enterprise 2025-08-20; Max and Team plans got monthly API credits 2026-10-07 | | Anthropic, https://code.claude.com/docs/en/costs ; release notes https://support.claude.com/en/articles/12138966-release-notes | 2025-2026 |
| Anthropic S-1: "We have also changed, and may in the future change, usage limits, rate limits, or model and product capabilities" | | Anthropic FWP (p) | 2026-11 |
| Claude Code subscription limit units: the plan allowance is expressed as hours of a model, not tokens; no token allowance is published per plan (no source found) | | | |

### 5c. Paid share of weekly users

| Value | Unit | What | Source | Date |
|---|---|---|---|---|
| ChatGPT more than 900M weekly active users; more than 50M consumer subscribers; more than 9M paying business users; 1.6M weekly Codex users | | | OpenAI, "Scaling AI for everyone", https://openai.com/index/scaling-ai-for-everyone/ | 2026-02-27 |
| Paid consumer share = 50/900 = **5.6%** of weekly users | % | [computed]; a ceiling on the rate, since "more than" both | | Feb 2026 |
| ChatGPT 700M WAU (Jul 2025) and, from other OpenAI posts, 1 billion weekly users and 2.5 million businesses at 2026-09-08 | | https://openai.com/index/the-work-now-within-reach/ (helper agent; not re-checked) | | |
| Gemini app one billion monthly users; no paid-subscriber count published (no source found) | | Alphabet Q3 2026 remarks | | 2026-10 |
| Claude consumer subscriber count: not published in the S-1 FWP text I read (only "prosumers subscribe to Claude Pro, Max and Ultra", no count) | | | | |
| Plan revenue vs consumption: Anthropic says consumption-based revenue "represents the substantial majority of our revenue"; Run-Rate Revenue is computed as 13 x trailing-28-day consumption fees + 12 x monthly subscription fees | | Anthropic FWP | | 2026 |

**For the game (item 5).** Plan ladder $20 / $100 / $200 with 1x / 5x / 10x usage is primary for Claude; ChatGPT's $20/$200 is primary at launch. Paid share about 5-6% of weekly users (OpenAI, Feb 2026). The weekly-limit story: limits were set in hours-of-model terms, affected under 5% of subscribers (secondary), and the structure (5-hour + weekly) remains in 2026. Weak: no primary for Gemini subscribers, current ChatGPT/Google prices, or tokens per plan.

---

## Item 6. Multi-homing and vendor shares

*(Collected by a helper agent from the primary pages; not re-opened by me. Where the helper flagged a restated series, it is noted.)*

### 6a. Enterprise vendor shares (survey authors' own reports)

| Edition | Sample | Shares | Source |
|---|---|---|---|
| Menlo Ventures, Mid-Year LLM Market Update | fielded 2025-06-30 to 07-10, n=150 technical decision-makers (enterprises 5,000+ employees, startups with $5M+ raised) | share of **production usage**: Anthropic 32%, OpenAI 25% (50% at end-2023), Google 20%, Meta 9%, DeepSeek 1% (sum 87%); open source 13% (19% before). Claude 42% of developer code generation, OpenAI 21%. 66% upgraded within their provider, 23% neither, **11% switched vendor**. Enterprise LLM API spend $3.5B (Nov 2024) to $8.4B | https://menlovc.com/perspective/2025-mid-year-llm-market-update/ (2025-07-31) |
| Menlo, 2025 State of Generative AI in the Enterprise | fielded 2025-11-07 to 11-25, n=495 US enterprise AI decision-makers | enterprise LLM API **spend**: Anthropic 40% (24% in 2024, 12% in 2023), OpenAI 27% (50% in 2023), Google 21% (7% in 2023), others 12%; open source 11%; coding: Anthropic 54%, OpenAI 21%. Total enterprise gen-AI spend $37B (from $11.5B); foundation-model APIs $12.5B | https://menlovc.com/perspective/2025-the-state-of-generative-ai-in-the-enterprise/ (2025-12-09) |
| Menlo, The State of Enterprise AI 2026 | fielded 2026-09-08 to 09-26 by Morning Consult, nearly 400 US decision-makers | spend: Anthropic 55%, OpenAI 31%, Google 9%, others under 5%; open source 4% of spend, 19% of tokens | https://menlovc.com/perspective/2026-the-state-of-enterprise-ai/ (Nov 2026) |
| Menlo note | Menlo is an Anthropic investor; mid-2025 is usage, the later two spend; no edition reports providers per firm or a 2025-26 switching rate beyond the 11% | | |

### 6b. Ramp AI Index (US businesses on Ramp with a positive paid transaction; FRED restated series, last update 2026-11-11)

| Month | Anthropic % of businesses | OpenAI % |
|---|---|---|
| Jan 2025 | 10.57 | 33.73 |
| Jul 2025 | 14.86 | 39.98 |
| Dec 2025 | 17.76 | 40.94 |
| Jan 2026 | 21.07 | 40.79 |
| Feb 2026 | 26.89 | 40.84 |
| Mar 2026 | 33.64 | 40.00 |
| Apr 2026 | 38.12 | 39.36 |
| May 2026 | 40.61 | 39.28 |
| Jun 2026 | 41.99 | 39.12 |
| Sep 2026 | 43.69 | 40.61 |
| Oct 2026 | 44.78 | 40.56 |

Source: Ramp AI Index via FRED (RAMPAIANTHROPIC, RAMPAIOPENAI), https://fred.stlouisfed.org/data/RAMPAIANTHROPIC , https://ramp.com/data/ai-index . Sample: "more than 85,000 American businesses" (Oct 2026). The FRED series appears restated after Ramp's June 2026 methodology change; do not mix with the older monthly posts (Apr 2026 34.4 vs 32.3 in the original post).
- Anthropic gained +20.4 points in four months (Dec 2025 to Apr 2026) while OpenAI lost 1.6 points [computed from the table]: a vendor share moved about 5 points a month at the fastest, in the window around Claude Code demand; Ramp's posts do not tie it to a particular release.
- Multi-homing (Ramp, Feb 2026): "about 79% of Anthropic's customers also pay for OpenAI"; 16% of businesses pay both (8% a year earlier) https://ramp.com/data/ai-index-february-2026. May 2026: "52% of customers that use Anthropic or OpenAI use both" https://ramp.com/leading-indicators/the-ai-race-has-a-new-frontrunner-but-no-clear-winner. Monthly churn about 4% of businesses cancel a month for both. Overall AI adoption 56.8% of businesses (Oct 2026). Other providers Oct 2026: xAI 6.3%, DeepSeek 0.2%, Mistral 0.2%; Google about 4.5-4.7% (Jan-Feb 2026, undercounted, bundled in Workspace).
- Token spend share (Ramp, week ending 2026-11-15): Anthropic 58.7%, OpenAI 37.2%, xAI 2.4%, Google 1.4%.

### 6c. How many providers per firm

| Value | Sample | Source |
|---|---|---|
| 81% of respondents use 3+ model families in testing or production (68% under a year earlier); OpenAI in production at 78%, Anthropic 44% (63% incl. testing) | 100 verified VPs/C-level at Global 2000 firms (88% over $1B revenue); screened, not random; a16z is an OpenAI investor | a16z, https://a16z.com/leaders-gainers-and-unexpected-winners-in-the-enterprise-ai-arms-race/ (2026-01-30) |
| 37% use 5+ models (29% a year before) | 100 CIOs, 15 industries | a16z, https://a16z.com/ai-enterprise-2025/ (2025-06-10) |
| Models used per organisation per month: 9 (Oct 2025) to 12 (Sep 2026) for AI-native startups; large orgs 9-12; median about 6; top model takes 66-68% of requests; 48-57% of orgs change top model month to month; about 2/3 to 3/4 of those changes cross to a different lab | request counts per OpenRouter org account, developer-skewed | OpenRouter, https://openrouter.ai/data/newsletter/model-portfolios (2026-10-15; a model-read summary of charts) |
| Anthropic S-1: "preference for multi-vendor AI strategies in order to limit dependence on any single provider"; "Many of our customer contracts allow customers to reduce usage or terminate with limited or no notice"; top five customers about 25% of revenue, none above 10%; marketplace share of revenue 44% (9M 2026) | | Anthropic FWP |
| Average number of providers per firm: no source found | | |

### 6d. Share movement after releases

| Value | Source |
|---|---|
| Within one month of its release Claude 4 Sonnet was 45% of Anthropic's users in Menlo's sample while Sonnet 3.5 fell from 83% to 16% (within-vendor upgrade) | Menlo mid-year 2025 |
| OpenRouter, 2026: combined OpenAI+Anthropic spend share of OpenAI went from the low-to-mid 20s % (H1 2026) to just over 50% (week of 2026-09-07) after GPT-5.6 (July) and GPT-6 (September); GPT 5.6 Luna (launched early July 2026) was 47% of the pair's token volume in the week of 2026-09-14; Grok Code Fast 1 overtook Gemini 2.5 Pro within weeks | OpenRouter newsletter https://openrouter.ai/data/newsletter/the-token-state-of-play ; arXiv 2601.10088 |
| Cohorts: Claude 4 Sonnet (May 2025) and Gemini 2.5 Pro (Jun 2025) retain about 40% of users at month 5 | arXiv 2601.10088 |
| Open-weight share of OpenRouter tokens: about one third by late 2025; above 50% from April 2026, peak 79% July 2026 | OpenRouter |

### 6e. Business AI adoption (Census BTOS)

Share of firms using AI in any business function: 19.8% nationally (2026-05-03), 37% at 250+ employees, 32% at 100-249, under 20% at 4 or fewer; information 39.7%, finance and insurance 33.9%, retail about 14%. Source: Census, "Large Firms With at Least 20 Employees Biggest AI Users", https://census.gov/library/stories/2026/05/ai-use-businesses.html . The question wording changed in Nov 2025 (series break). Sample size not stated; exact sizes 1-99 are in an image (not retrieved).

**For the game (item 6).** Providers per firm: about half of businesses that buy either Anthropic or OpenAI buy both (Ramp, May 2026), 81% of Global-2000 execs use 3+ model families (n=100), developers use about 6 (median) to 12 models a month. The draft's "each US buyer reaches about half the labs" is within the range, as an upper-middle value. Speed of share movement: fastest primary observation is Anthropic +5 points of Ramp businesses per month over four months; the 11% vendor-switch rate per year (Menlo, mid-2025) is the opposite end (slow) for production workloads. Weak: vendor share definitions differ across sources (usage, spend, share of businesses with a transaction).

---

## Item 7. Value of an hour by skill level (BLS OEWS, May 2025 national estimates)

Source: BLS, "OEWS May 2025 National data", `oesm25nat/national_M2025_dl.xlsx` in https://www.bls.gov/oes/special-requests/oesm25nat.zip , parent page https://www.bls.gov/oes/tables.htm ; reference date May 2025, released spring 2026. The file has no top-coded "#" cells in May 2025, so the 90th percentiles above $115 are real values (helper agent's check). All wages are USD per hour; ratios are [computed] as p90/p10 and p75/p25.

| Occupation (SOC) | Employment | Mean | p10 | p25 | Median | p75 | p90 | 90/10 | 75/25 |
|---|---|---|---|---|---|---|---|---|---|
| Software Developers (15-1252) | 1,687,890 | 71.20 | 39.64 | 50.58 | 65.38 | 82.68 | 103.21 | 2.60 | 1.63 |
| Accountants and Auditors (13-2011) | 1,449,500 | 45.56 | 26.93 | 32.22 | 40.23 | 52.80 | 69.27 | 2.57 | 1.64 |
| Lawyers (23-1011) | 754,500 | 89.35 | 37.67 | 49.51 | 76.76 | 106.43 | 169.04 | 4.49 | 2.15 |
| Customer Service Representatives (43-4051) | 2,595,750 | 22.40 | 15.27 | 17.72 | 21.53 | 24.89 | 30.57 | 2.00 | 1.40 |
| Paralegals and Legal Assistants (23-2011) | 392,880 | 33.51 | 21.51 | 24.20 | 30.24 | 38.50 | 48.80 | 2.27 | 1.59 |
| Financial and Investment Analysts (13-2051) | 361,980 | 56.15 | 30.64 | 38.12 | 49.40 | 64.11 | 86.95 | 2.84 | 1.68 |
| Computer User Support Specialists (15-1232) | 717,190 | 32.37 | 19.70 | 23.56 | 29.74 | 38.00 | 48.34 | 2.45 | 1.61 |
| Market Research Analysts and Marketing Specialists (13-1161) | 899,580 | 43.03 | 20.86 | 28.05 | 37.87 | 52.07 | 74.75 | 3.58 | 1.86 |
| Writers and Authors (27-3043) | 47,940 | 41.39 | 21.31 | 28.00 | 36.98 | 49.01 | 67.25 | 3.16 | 1.75 |
| Registered Nurses (29-1141) | 3,379,720 | 48.76 | 33.14 | 38.62 | 46.90 | 54.02 | 66.09 | 1.99 | 1.40 |
| Secretaries and Administrative Assistants, ex legal/medical/exec (43-6014) | 1,706,790 | 23.73 | 16.00 | 18.67 | 22.86 | 27.89 | 31.90 | 1.99 | 1.49 |
| Management Analysts (13-1111) | 898,280 | 54.71 | 29.15 | 37.48 | 48.97 | 64.12 | 82.52 | 2.83 | 1.71 |
| Data Scientists (15-2051) | 262,440 | 60.96 | 32.33 | 41.18 | 57.80 | 76.39 | 95.74 | 2.96 | 1.86 |
| Computer and Information Research Scientists (15-1221) | 37,200 | 74.00 | 39.52 | 49.79 | 67.45 | 90.72 | 110.88 | 2.81 | 1.82 |
| Physicians, broad group (29-1210) | 754,760 | 133.30 | 36.43 | 66.30 | 130.33 | 186.26 | 229.80 | 6.31 | 2.81 |
| Physicians, All Other (29-1229) | 342,720 | 125.98 | 33.26 | 49.48 | 127.85 | 182.10 | 217.48 | 6.54 | 3.68 |
| All occupations (00-0000) | 155,495,730 | 33.54 | 15.00 | 18.07 | 24.51 | 38.71 | 61.81 | 4.12 | 2.14 |

(Per hour of a worker's time; this is the "value of an hour" proxy by pay, not output value. Wages exclude benefits.)

Derived [computed], for the "value rises with level" curve g: if hourly pay within an occupation is lognormal, sigma = ln(p90/p10) / 2.563 (z at 90% minus z at 10%): software developers 0.37, accountants 0.37, lawyers 0.59, customer service reps 0.27, nurses 0.27, market researchers 0.50, all occupations 0.55; the 75/25 version, sigma = ln(p75/p25) / 1.349, agrees (software 0.36, lawyers 0.57), so a lognormal fits. In log10 units (OOM) that is a spread of about 0.12-0.26 OOM per standard deviation of rank within an occupation, so the pay of the 90th-percentile professional is 1.4-2.2x the median professional's (p90/median: software 1.58, accountants 1.72, lawyers 2.20, customer service 1.42, all occupations 2.52 [computed]). The mapping from "level" in OOM of capability to a percentile is the game's own, so the placeholder g = 1.3 per OOM cannot be checked from these numbers; they only say the spread of pay between the median and top-decile professional is a factor of 1.4-2.2 (up to 3x or more for physicians, 6.3x 90/10).

**For the game (item 7).** Use 90/10 about 2.6 and 75/25 about 1.65 for knowledge occupations (software, accountants, analysts), 2.0 / 1.4 for routine service (customer service, secretaries, nurses), 4.5 / 2.15 for lawyers, 6.3 / 2.8 for physicians. Weak: pay percentiles measure the wage of the people, not the output value of harder hours; OEWS excludes the self-employed.

---

## Item 8. Buyer market sizes

*(Collected by a helper agent from the primary files.)*

### 8a. US employment by firm size, Census SUSB 2022

Source: Census Bureau, SUSB, "The Number of Firms and Establishments, Employment, Annual Payroll, and Receipts by State, Industry, and Enterprise Employment Size: 2022" (release 2025-04-10), `https://www2.census.gov/programs-surveys/susb/tables/2022/us_state_naics_detailedsizes_2022.xlsx`, state 00 United States, NAICS sector rows. The 2023 file was not found (404). Employer firms only, government and self-employed excluded; all-sector employment 135,748,407. Enterprise size is the whole firm's employment. "500+" = sum of size classes 500 and above [computed]; "20-499" = (<500) - (<20) [computed]. The data carry Census noise infusion.

| Sector (NAICS) | Total employment | <20 employees | 20-499 | **500+** | 5,000+ |
|---|---|---|---|---|---|
| All sectors | 135,748,407 | 16.2% | 29.7% | **54.1%** | 49,310,128 jobs (36.3%) |
| 51 Information | 3,634,012 | 7.0% | 19.8% | **73.2%** | 1,859,656 |
| 52 Finance and insurance | 6,831,897 | 10.2% | 17.4% | **72.5%** | 3,548,966 |
| 54 Professional, scientific, technical | 10,152,104 | 23.4% | 32.0% | **44.6%** | 2,720,796 |
| 62 Health care and social assistance | 21,171,232 | 12.9% | 30.9% | **56.3%** | 7,426,836 |
| 44-45 Retail trade | 15,922,438 | 15.5% | 18.7% | **65.8%** | 9,250,879 |
| 31-33 Manufacturing | 12,188,330 | 7.9% | 33.0% | **59.1%** | 4,025,877 |
| 61 Educational services | 3,743,840 | 9.9% | 37.4% | **52.7%** | 898,217 |
| 56 Administrative and support | 13,578,709 | 8.6% | 20.1% | **71.3%** | 6,849,761 |
| 23 Construction | 7,361,847 | 35.0% | 45.7% | **19.3%** | 546,917 |
| 72 Accommodation and food | 13,793,478 | 19.7% | 43.0% | **37.2%** | 3,084,443 |
| 42 Wholesale trade | 6,143,230 | 15.7% | 36.6% | **47.7%** | 1,740,526 |
| 48-49 Transportation and warehousing | 6,108,121 | 10.3% | 22.9% | **66.8%** | 3,318,088 |

All sectors: 6,395,635 firms, 21,041 of them with 500+ employees [computed from size-class firm counts]. Also, Census BTOS (6e): AI use is 37% at 250+ employees, 32% at 100-249, under 20% at 4 or fewer.

### 8b. Government share of employment

Source: BLS Current Employment Statistics, Table B-1, https://www.bls.gov/news.release/empsit.t17.htm , Employment Situation for **October 2026** (September and October preliminary), thousands, seasonally adjusted: total nonfarm 159,293; total private 135,961; **government 23,332 = 14.65%** [computed]; federal 2,677 (1.68%); state 5,479 (3.44%); local 15,176 (9.53%); state + local education 10,820 (6.8%) [computed]. Not seasonally adjusted: government 23,653 of 160,277 (14.76%).

Public share of whole industries (BLS QCEW, annual average 2025, national, https://data.bls.gov/cew/data/api/2025/a/area/US000.csv, ownership by establishment owner, helper's reading by column position, which should be re-checked against the header): education (NAICS 61) 75.6% public (10.08M of 13.33M); health care and social assistance (62) 8.4% public (2.11M of 25.10M); hospitals (622) 21.5% public (1.53M of 7.10M).

**For the game (item 8).** Large firms (500+) hold 54% of employer-firm jobs overall and 73% in information, 72.5% in finance, 45% in professional services, 56% in health care; government is 14.7% of all nonfarm jobs (75.6% of education, 8.4% of health care). Weak: SUSB size is the whole enterprise, so "large firm" includes the large firms' small establishments; SUSB is 2022 and excludes government and the self-employed.

---

## Gaps (searched, not found)

- Tokens per consumer chat message and per consumer user-day; active hours per developer-day (so no per-hour token number from primary data).
- Work-hours per person-hour for parallel-agent work (no measurement; METR says its timing breaks).
- OpenAI, Google serving gross margins; Anthropic's S-1 cost-of-revenue line (the S-1/A is over the fetch limit; only secondary readings); Microsoft Cloud gross margin percentage primary transcript.
- Current ChatGPT and Google AI plan prices from their own pages; Gemini and Claude paid-subscriber counts; Anthropic's own weekly-limits announcement text (only the secondary report).
- Average number of AI providers per firm (closest: a16z 81% use 3+ families; Ramp 16%/52% overlap; OpenRouter 6-12 models per org).
- Census SUSB 2023; BTOS exact size classes below 100 employees.
- Codex and Copilot tokens or cost per developer-day.
