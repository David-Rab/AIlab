# Input review (architecture stage S2)

**What this is.** Every link where one part of the simulation reads or writes another part's numbers, recorded from
the game itself (ARCHITECTURE.md S1; raw list in INPUT-MAP.md). The aim is that each part can later be calibrated on
its own, with stand-ins for the rest (S5). For that, each part's inputs must be the ones the model intends.

**How to use it.** Section 1: confirm the units. Section 2: confirm one principle (and the theft case). Section 3:
decide the rows under "Please decide". The "I think intended" list is for skimming, so change anything you disagree
with. Section 4 is for information only. Write answers inline (e.g. `→ yes`, `→ accidental`) or tell the lead in
session.

**Recorded on** the day-400 and day-900 saves, 100 days each, plus every available player action once (2026-11-29).
Links that only occur in other situations (early game, crises) aren't in it. The S1 check flags them when they appear.

---

## 1. The units (the parts that should be calibratable alone)

These follow your outside-world ranking (four markets, the actors, your lab). The code's own ten groups follow the UI
tabs instead, and they mix units. For example, the product market for *all* labs sits in the player's "products" tab
group, and rivals, governments and security share "relations".

| Unit | What it is | Engine systems in it today |
|---|---|---|
| **Your lab** | Everything you decide and own | all player actions; compute coming online, production, research, engineering builds, safety (framework, research, traits, incidents), training runs, milestones, auto-split, security, products, hiring, payroll, operating costs, data-centre sites, board, copyright |
| **Product market** | Who buys AI from whom, prices, sales, for every lab | revenue |
| **Compute market** | Chip supply, prices, orders, supply shocks | chip market, compute history, Taiwan/Korea shocks |
| **Finance market** | Investors, hype, the money pool, credit | capital market |
| **Labour market** | Hiring, wages, the talent pool | *none of its own*: it runs inside your lab's weekly hiring |
| **Rival labs** | The NPC labs, China's included | rivals and China (daily), NPC finance (quarterly) |
| **US government** | | US government (daily), the laws table |
| **China government** | | China government (daily) |
| **Public** | | public concern and approval (daily) |
| **Economy** | Sectors, unemployment, robots, technologies | economy (monthly), world effects (daily) |
| *(wiring, not a unit)* | The clock, event director, endings, recorder | |

Three things don't fit:
- **Labour market:** it has no system of its own, so it can't be calibrated alone until it's separated from your
  lab's hiring.
- **Power:** you listed it with the compute markets, but today your lab's sites own it (chip power draw).
- **Interest rates:** they move in the daily clock, not in the finance market. (I'll move this; see §4.)

> **Q1.** Are these the units you want to be able to calibrate alone? Should the labour market become its own unit
> (its own system), and should power belong to the compute market? → **Designer 2026-11-29: the labour market becomes
> its own unit; power becomes part of the compute market.**

## 2. Numbers written by more than one unit (9)

When two units write the same number, neither can be calibrated alone: each one's output is mixed into it. My
proposed principle:

> **Markets make offers and record their own results; each lab owns its own books, products and models. An actor
> changes another unit only by sending it something (an offer, an order, an event) that the owner applies.**

| Number | Written today by | Proposed owner (and how the other side gets in) |
|---|---|---|
| Your cash and finance working state | your lab (costs, payroll, raises, chip sales) + finance market | **your lab**. The finance market makes offers, and your lab books them. |
| Money promised to arrive later (tranches) | finance market + your partner deals | **your lab** (contracts in your books), created from accepted offers |
| Your valuation | finance market + partner deals | **finance market** (it's the market's price of you). A deal reports its price to it. |
| The investor pool you took this quarter | finance market + your raise action | **finance market**. Your raise is a request to it. |
| Rivals' money | finance market + rival labs | **rival labs**, paid through the same offer route as yours |
| Chip orders of all labs | compute market + rival labs | **compute market** (the order book). Rivals order through it the way you do. |
| China's lab state | rival labs + your security system (theft) | **rival labs**. A theft is an event your security reports and China's lab applies. |
| Your deployments | your lab + product market | **your lab**. The product market records users and revenue in its own numbers, which you read. |
| World technologies (moonshots) | economy + your moonshot action | **economy**. Your moonshot spending is an input to it. |

> **Q2.** Agree with the principle? Is theft (your model stolen to China) a channel you intend? I assume yes, so
> only who applies it changes. →

## 3. Links between units

### Please decide

| # | Link | What happens today | My suggestion |
|---|---|---|---|
| D1 | Public, US and China governments read rivals' **internal (unreleased) models** and their moving state (lag, compute plans). China's lab likewise. | Your spec (OUTSIDE-WORLD R1) says outsiders read public facts only. The "frontier" the actors see picks the leader by *internal* capability. | **Accidental.** They read public models and reported figures. Intelligence only through theft or briefing. |
| D2 | Public and both governments read **your engineers' pay** and the **chip rental price**. | They recompute your milestones on the spot ("AI work cheaper than an engineer" and similar) from your pay and the rental price. | **Accidental.** Your lab computes each milestone once (milestone days already exist) and actors read the result. |
| D3 | Outsiders (investors, public, governments, rivals, economy) read **your model versions, including true skill** (hidden even from you). | Most filter to deployed versions, but they read the full record, and nothing stops a true value leaking. | **Rule:** outsiders see deployed versions' public numbers only, through the public-facts layer. |
| D4 | The economy reads **published safety findings**. | | **Unsure.** Why would the economy depend on safety papers? |
| D5 | The economy reads **rivals' race pressure** and **rivals' money**. | | Pressure: **accidental**. Money: unsure (AI investment counted in GDP?). |
| D6 | The compute market reads **investor hype** directly. | | **Accidental.** Hype reaches chip demand through labs' money and orders. |
| D7 | The product market reads **your ownership, books and partner deals**. | Revenue is split to a parent or partners inside the market. | **Accidental.** The market reports your revenue; your finance splits it. |
| D8 | The compute market reads **your finance working state**. | | **Accidental.** It should read your orders and contracts only. |
| D9 | Rival labs read **your partner deals**. | | **Unsure.** Do rivals react to your deals? |
| D10 | Rival labs read **public approval of you**. | | **Unsure.** |
| D11 | **Nothing reads the US or China government's numbers** in the recorded windows. They act only through events and laws. | Your spec gives each actor "a few output channels into the lab". | Check: intended (events only) or missing channels? |

### I think intended (skim)

- **Compute market → your lab:** chip cost, list price, shortage premium, rental price (your buy, rent and partner
  actions, and production's compute cost).
- **Finance market → your lab:** your share of the investor pool, your borrowing spread, your credit rating.
- **Economy →** product market, public, governments, rivals: AI chat reach, paying users, robots, US unemployment and
  its history.
- **Product market →** economy, public, US government, rivals: market shares (who buys from whom), plan margins,
  sector reach, revenue spilled to others.
- **Public →** product market (approval affects demand), your hiring (approval), US government (concern).
- **Rival labs →** product market, your lab, public, governments: their public models and cheaper line-ups, openly
  released capability.
- **Rival labs' shared record →** your lab (production, runs, milestones, incidents, security), the markets, the
  actors: compute online, staff, status. *(Your lab reads rivals for knowledge spread and the frontier. I'll check
  each use in S5.)*
- **Your lab → compute market and finance market:** compute online, sites, power, chip orders, cloud contracts, your
  contract ledger (investors and credit look at your obligations).
- **Your lab → US government:** your signed commitments, your milestone days (seen through briefing), your briefing
  level.
- **Your lab → economy:** your transition fund.
- **Your lab → everyone:** your deployments (live products are public), your incidents *(only the public ones should
  count; I'll check in S5)*.

## 4. For information (the lead handles these, no decision needed)

- **Layer slip found by the guard:** the laws data table imports a date helper from the engine. It will be fixed in S4.
- **Interest rates move in the daily clock.** They move into the finance market (S3).
- **Numbers shared inside your lab** (the engineering build queue; teams vs research assignments; model evals; safety
  disagreements) get one owner each inside the lab. They don't block calibrating units, so this is lower priority (S3).
- **The public-facts layer already exists** (`world/observe.ts`, from your outside-world spec). For the actors, S5
  means making it the only way in. It is the natural pattern for the other units too.
- After your answers, the S1 check will group by these units instead of the UI tabs, and the code folder order
  will follow the units (S4).
