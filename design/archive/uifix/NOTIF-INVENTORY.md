# Notification inventory (AI27 v2), 2026-11-29

Sources read: ui/v2/shell/{watch.ts, AlertQueue.tsx, Nav.tsx, TopStrip.tsx, Onboarding.tsx}, ui/v2/store.ts, ui/v2/kit.tsx, panels/*.tsx, engine/v2/core/loop.ts, and every `ctx.log(` / `ctx.headline(` call site in src/engine/v2.

## 0. The channels in one place
- The engine writes `s.log` (LogEntry: day, kind, text, severity 1-5 default 1, ref; capped 600) via `ctx.log` (core/loop.ts:57) and `s.headlines` (id, text, sector; capped 200) via `ctx.headline` (loop.ts:65). Nothing else pushes to either (grep verified).
- The UI has NO log/history view. The log is visible only through:
  (a) the alert chip (`alertGroups`, AlertQueue.tsx:34): log entries of the last 30 d with severity >= 2, grouped by route within 7 d. Chip text "N to watch . M alerts". Right-click or Clear dismisses (local React state, resets on remount).
  (b) the headline ticker (`heads`, AlertQueue.tsx:60): last 12 `s.headlines` plus last 8 log entries with severity <= 1 AND kind != 'company', dedup, newest first. Only the newest line is shown; the rest on hover.
  (c) the flash after a player action (store.act flashes the last log line the action wrote, 6 s), plus stop-reason flashes and save/error flashes (store.say).
  (d) notices: only log entries with ref === 'ending' (severity 5), blocking.
- So severity-1 `company` entries (the default severity) are visible nowhere except as the flash of the player's own action. Severity-1 entries of other kinds appear only as the ticker's newest line.
- Watch items (`watchItems`, watch.ts) are computed from live state, not from the log. They feed the Overview nav badge, the alert chip ("N to watch") and its list.
- Decisions (`s.events.pending`) feed: decision chips in the bottom bar (ring timer), nav badges per panel (EVENT_PANEL by event icon), auto-pause, and crisis decisions auto-open a modal.

## 1. Log entries (every call site, 180 sites)
Severity: a number = literal last argument; no number = default 1 (below the alert-chip threshold of 2, and hidden from the ticker when kind is 'company'). The route of "Open" is by kind (KIND_PANEL). Dynamic severities: rivals.ts:130 (sev>=3 ? 3 : 2), incidents.ts:321/344 (the incident's severity 1-5), incidents.ts:377 (min(5, sev+1)), findings.ts:261 (3 for DISC/NEG else 2), investigations.ts:330 (3 confirmed/discovery else 2), parent.ts:103 (met ? 1 : 2), promises.ts:243 (missed ? 2 : 1), deployments.ts:123 (open-weights channel 3 else 1), chinagov.ts:127 and usgov.ts say() (3 or 4), worldfx/headlines.ts:66 (only headline rows with severity 3 also log, at 3), umodes.ts:117 (4 if the failure mode is in our models else 2), suites.ts:226, validation.ts:205 (sev 1).

| file:line | kind | call (kind, text template, severity = last numeric arg; none = default 1) |
|---|---|---|
| actors/commitments.ts:178 | company | `'company', `Commitment signed: ${title}.`, 1, c.id);` |
| actors/commitments.ts:192 | company | `'company', `You broke a commitment: ${c.title}.`, 3, c.id);` |
| actors/commitments.ts:224 | gov | `'gov', 'Regulators fine you for a late incident report.', 3);` |
| actors/daily.ts:16 | gov | `'gov', l.text, 2);` |
| actors/daily.ts:20 | gov | `'gov', `US chip export policy toward China: ${exp === 'strict' ? 'strict denial' : exp === 'open' ? 'open' : 'case-by-case (the frontier chips stay barred)'}.`, 2);` |
| actors/rivals.ts:130 | (next line) | `r.core.kind === 'china' ? 'china' : 'rival', `${r.core.name}: ${misuse ? 'misuse' : 'model'} incident (severity ${sev}) made public.`, sev >= 3 ? 3 : 2, id);` |
| actors/rivals.ts:149 | world | `'world', `New open-weights frontier model released (${id === 'player' ? 'by you' : (labOf(s, id)?.core.name ?? id)}).`, 2);` |
| actors/rivals.ts:161 | rival | `'rival', text ?? (status === 'merged' ? `${r.core.name} is absorbed${into ? ` into ${into === 'player' ? s.player.name : (labOf(s, into)?.core.name ?? 'another lab')}` : ` |
| actors/rivals.ts:209 | rival | `'rival', `${r.core.name} relaxes its safety framework under race pressure.`, 2, r.core.id);` |
| compute/market.ts:178 | alert | `'alert', `Taiwan crisis: ${(lost / 1e6).toFixed(2)}M H100e in transit lost.`, 5);` |
| compute/market.ts:279 | news | `'news', 'Foundry converts older lines to the leading node to meet AI demand.');` |
| compute/market.ts:423 | finance | `'finance', `${cl.provider}: chips short, cancellable cloud starts at ${(c.got / 1e3).toFixed(0)}k of ${(cl.h100e / 1e3).toFixed(0)}k H100e.`, 2);` |
| compute/market.ts:499 | finance | `'finance', `${LESSOR} pays $${pay.toFixed(1)}B for delivered chips; lease $${(pay * crf(o.leaseRate, years)).toFixed(2)}B a year for ${years} years.`);` |
| compute/market.ts:548 | world | `'world', 'Taiwan shipping normalises.', 2);` |
| compute/market.ts:556 | world | `'world', 'Taiwan crisis: chip shipments from TSMC are disrupted.', 4);` |
| compute/orders.ts:117 | finance | `'finance', `Signed ${qt.quarters} quarters of ${opts.payee ? `${opts.payee} ` : ''}chip supply: ${(qty / 1e6).toFixed(2)}M H100e a quarter at $${qt.prices![0].toFixed(1)}` |
| compute/orders.ts:190 | finance | `'finance', `${provider}: ${(h100e / 1e6).toFixed(2)}M H100e for ${n} quarters from $${((first * 4 * 1e6) / Math.max(1, h100e)).toFixed(1)}K/H100e-yr${firm ? '' : ' (cance` |
| compute/sites.ts:239 | company | `'company', `${site.name}: ${n > 1 ? `${n} × ${fmtMW(bmw)} ` : `${(mw / 1000).toFixed(1)} GW `}${SOURCE_LABEL[o.path]}${n > 1 ? ' campus' : ''} started${extras ? ` (${extr` |
| compute/sites.ts:300 | company | `'company', `${site.name} is live: ${(site.mw / 1000).toFixed(1)} GW.`);` |
| compute/sites.ts:315 | finance | `'finance', `${site.name}: ${n > 1 ? `building ${k + 1} of ${n}: ` : ''}lease to ${LESSOR} starts, $${perYear.toFixed(2)}B a year for ${years} years (funded $${L.byBuildin` |
| compute/sites.ts:344 | company | `'company', `${site.name}: building ${live} of ${n} live (${fmtMW(siteLiveMW(site, day))} of ${fmtMW(site.mw)}).`);` |
| compute/sites.ts:374 | alert | `'alert', `${site.name} blocked by local opposition. ${(site.capexPaid).toFixed(1)}B spent is lost.`, 3);` |
| compute/sites.ts:383 | company | `'company', `${site.name}: permits delayed ${d} quarter${d > 1 ? 's' : ''} by local opposition.`);` |
| departments/agentActions.ts:307 | company | `'company', `${AGENT_USE_DEF[use].name} agents: control layer ${c.control ? 'on' : 'off'}.`, 1);` |
| departments/agentActions.ts:311 | company | `'company', `${AGENT_USE_DEF[use].name} agents: ${v?.name ?? 'none'}${mon ? `, monitored by ${mon.id === v?.id ? 'a copy of itself' : mon.name}${s.player.agents[use].monit` |
| departments/agentActions.ts:338 | company | `'company', `Safety agents started on ${Math.round(SAFETY_AGENT_DEFAULT_SHARE * 100)}% of the safety research line.`, 1);` |
| departments/agentActions.ts:341 | company | `'company', `Trusted to AI: ${Math.round(t * 100)}% of safety work.`, 1);` |
| departments/agentActions.ts:389 | company | `'company', `Monitoring budget: ${(s.player.split.monitors * 100).toFixed(1)}% of compute (coverage ${Math.round(monitorBudget(s).coverage * 100)}%).`, 1);` |
| departments/agentActions.ts:443 | company | `'company', `Engineers start building ${t.name} for the internal agents.`, 1, id);` |
| departments/autoSplit.ts:63 | company | `'company', `Auto-split moved ${(moved * 100).toFixed(1)}% of compute (idle) to ${pol.to.map((k) => SPLIT_LABEL[k].toLowerCase()).join(', ')}.`);` |
| departments/build.ts:226 | research | `'research', `Engineers finished setting up ${r.name}: training started.`, 1, r.id);` |
| departments/build.ts:230 | company | `'company', `Engineers finished building ${TOOL_BY_ID[it.ref as ToolId]?.name ?? it.ref}: the internal agents use it now.`, 1, it.ref);` |
| departments/build.ts:234 | company | `'company', `Engineers finished building ${PRODUCT_TOOL_BY_ID[it.ref as ProductToolId]?.name ?? it.ref}: switch it on for your products.`, 1, it.ref);` |
| departments/build.ts:244 | company | `'company', `The ${l.channel} launch is built but cannot go live: ${d}.`, 2);` |
| departments/market.ts:258 | company | `'company', `A new ${teamLabel(t)} team joins.`, 1);` |
| departments/stars.ts:69 | company | `'company', `${star!.name}, a star researcher, joins.`, 1);` |
| endings/endings.ts:45 | alert | `'alert', `${title}.`, 5, 'ending'); // the one notice that blocks the game (ui store)` |
| endings/endings.ts:118 | alert | `'alert', 'The escaped copy was found and shut down.', 4);` |
| endings/endings.ts:125 | alert | `'alert', 'The escaped copy went quiet. Nobody knows where it is.', 3);` |
| events/catalog/gov.ts:60 | finance | `'finance', `The consolidation did not go through: ${no}.`, 2);` |
| events/catalog/partners.ts:29 | finance | `'finance', `The ${p} renewal did not go through: ${err}.`, 2);` |
| events/catalog/rivals.ts:50 | finance | `'finance', `The ${r.core.name} deal did not go through: ${no}.`, 2);` |
| events/catalog/safety.ts:116 | alert | `'alert', 'The escaped copy was found and shut down.', 4);` |
| events/coverups.ts:33 | alert | `'alert', `A cover-up is exposed: ${c.what}.`, 4);` |
| events/director.ts:44 | alert | `'alert', `No decision on "${def.title}": default applied (${c.label}).`, 2);` |
| finance/acquire.ts:146 | finance | `'finance', `Took on ${name}'s obligations: ${o.perQ > 0 ? `contracts at ${$(o.perQ)} a quarter for ${o.termQ} quarters` : 'no contracts'}${o.debt > 0 ? ` and ${$(o.debt)}` |
| finance/acquire.ts:166 | finance | `'finance', `Bought ${t.name} for ${pay === 'cash' ? `${$(t.price)} in cash` : `${(t.stockFrac * 100).toFixed(1)}% of the company in new shares`}.`, 3);` |
| finance/actions.ts:358 | finance | `'finance', err, 2);` |
| finance/actions.ts:382 | finance | `'finance', err, 2);` |
| finance/actions.ts:499 | finance | `'finance', 'Recapitalisation begun: about four quarters of Attorney General review.');` |
| finance/actions.ts:657 | finance | `'finance', `Spot rental: ${(got / 1e3).toFixed(0)}k H100e for a quarter at $${s.market.rental.toFixed(2)}/h.`);` |
| finance/actions.ts:797 | finance | `'finance', `Suppliers accept a ${Math.round(RENEGOTIATE.defer * 100)}% deferral of the next ${RENEGOTIATE.quarters} quarters' firm payments ($${ds.reduce((a, d) => a + d.` |
| finance/actions.ts:863 | finance | `'finance', `Cancelled ${l.payee} (ends after ${notice} quarter${notice > 1 ? 's' : ''} notice).`);` |
| finance/actions.ts:873 | finance | `'finance', `Cancelled chip order ${o.id}; the $${o.deposit.toFixed(1)}B deposit is forfeit.`);` |
| finance/board.ts:141 | finance | `'finance', `You forced "${vote.label}" past the board (${vote.yes} of ${vote.total} votes): board confidence −${VOTE.forceCost}.`, 2);` |
| finance/board.ts:184 | alert | `'alert', `Financial distress: ${r.q.toFixed(1)} quarters of runway${breach ? ' and a covenant breach' : ''}. Revolver frozen; only rescue capital.`, 4);` |
| finance/board.ts:188 | finance | `'finance', 'Out of distress.');` |
| finance/board.ts:352 | finance | `'finance', `${x.holder} joins the board: ${c.why}. Board confidence +${CRITICS.gain}; the board now leans ${c.side === 'mission' ? 'toward caution' : 'toward speed'} for ` |
| finance/board.ts:396 | alert | `'alert', `The board is losing confidence (${b.confidence.toFixed(0)}). Below ${OUSTER_BC} directors vote on removing you at quarterly reviews. Results restore it; below $` |
| finance/board.ts:399 | finance | `'finance', 'The board has steadied: no more talk of a leadership change.');` |
| finance/board.ts:408 | alert | `'alert', `The board has voted to remove the CEO (${ov.yes} of ${ov.total} votes).`, 5);` |
| finance/board.ts:410 | alert | `'alert', `The board voted on removing you and fell short (${ov.yes} of ${ov.total} votes). It votes again at every review while confidence is below ${OUSTER_BC}.`, 4);` |
| finance/cashflow.ts:41 | alert | `'alert', `Insolvent: cash has been negative for ${INSOLVENCY_GRACE_DAYS} days with no options left.`, 5);` |
| finance/deals.ts:428 | alert | `'alert', `${partner} rescues the company: $${t.equityNow.toFixed(0)}B for ${Math.round(stakeOf(s, partner) * 100)}% held now and exclusivity${ipWords}; its stake now vote` |
| finance/deals.ts:429 | finance | `'finance', `Deal signed with ${partner}: $${t.equityNow.toFixed(1)}B now${deal.equityLater > 0 ? `, $${deal.equityLater.toFixed(1)}B in tranches` : ''}${t.supply ? `, ${S` |
| finance/deals.ts:518 | finance | `'finance', `Follow-on with ${partner}: $${t.equityNow.toFixed(1)}B more equity for $${(t.supply?.total ?? 0).toFixed(1)}B more of ${SUPPLY_LABEL[t.supply?.kind ?? 'cloud'` |
| finance/debt.ts:126 | finance | `'finance', `Credit line re-sized $${rv.principal.toFixed(1)}B → $${next.toFixed(1)}B at the ${why} (${head.why}).`);` |
| finance/equity.ts:77 | finance | `'finance', `${label}: ${partner}'s stake is capped at ${Math.round(stakeCap * 100)}%; $${(amount - amt).toFixed(1)}B of it lapses.`, 2);` |
| finance/equity.ts:151 | finance | `'finance', `Raising $${ask.toFixed(1)}B${opts.ipo ? ` (IPO${opts.dualClass ? ', dual-class' : ''})` : ''}; closes next quarter.`);` |
| finance/equity.ts:265 | finance | `'finance', `The $${r.ask.toFixed(0)}B round failed to close: the ask was ${(over * 100).toFixed(0)}% above what investors would take.`, 2);` |
| finance/equity.ts:281 | finance | `'finance', `Repriced to today's lower mark, the round buys the ${(d0 * 100).toFixed(1)}% stake signed: $${cap.toFixed(1)}B of the $${r.ask.toFixed(1)}B asked.`, 2);` |
| finance/equity.ts:292 | alert | `'alert', `Investors repriced the $${r.ask.toFixed(0)}B round to $${pre.toFixed(0)}B pre-money, below the last round's $${rr.lastPost.toFixed(0)}B. Accept the down round o` |
| finance/equity.ts:309 | finance | `'finance', `The IPO sells at most ${Math.round(dMax(true) * 100)}% of the company: at $${r.pre.toFixed(0)}B pre-money it raises $${r.ask.toFixed(1)}B of the $${r0.ask.toF` |
| finance/equity.ts:318 | finance | `'finance', `${r.ipo ? 'IPO' : 'Round'} closed: $${r.ask.toFixed(1)}B ($${now.toFixed(1)}B now) at $${r.pre.toFixed(0)}B pre-money${r.ipo && r.dualClass ? ', dual-class sh` |
| finance/equity.ts:337 | finance | `'finance', `The repriced $${r.ask.toFixed(0)}B round is off: ${why}.`, 2);` |
| finance/investors.ts:56 | finance | `'finance', `Investor sentiment hit (${kind}): hype ${H0.toFixed(2)} → ${c.hype.toFixed(2)}.`, 2);` |
| finance/investors.ts:113 | finance | `'finance', `${t.source}: it would give ${t.partner} more than half of all votes, a sale of control no vote approved at signing; $${t.amount.toFixed(1)}B lapses.`, 2);` |
| finance/investors.ts:128 | finance | `'finance', `${t.source}: recapitalisation missed; the investor cuts the tranche to $10B.`, 2);` |
| finance/investors.ts:131 | finance | `'finance', `${t.source}: condition (${t.condition}) not met; $${t.amount.toFixed(1)}B lapses.`, 2);` |
| finance/investors.ts:134 | finance | `'finance', `${t.source}: the unpaid investors' shares are cancelled (${(c * 100).toFixed(1)}% of the company).`, 2);` |
| finance/investors.ts:209 | alert | `'alert', `AI investment bust: the pool for lab equity collapses and credit spreads widen (X = ${c.bubbleX.toFixed(1)}).`, 4);` |
| finance/investors.ts:217 | finance | `'finance', 'Recapitalisation complete: the profit cap is lifted; the mission body keeps its seats. Conditional tranches are freed.');` |
| finance/investors.ts:253 | alert | `'alert', 'Covenant breach: lenders can call the debt.', 4);` |
| finance/observe.ts:174 | company | `'company', `Authors and publishers sued over ${Math.round(lit.tokensT)}T tokens of unlicensed training data; you settled for ${lit.settlement.toFixed(1)}B. Licensing the ` |
| finance/parent.ts:76 | finance | `'finance', `The parent sets this year's goals: ${goals.map((g) => g.type).join(', ')} on your trend, judged at the next review.`);` |
| finance/parent.ts:103 | finance | `'finance', `Government goal ${c.met ? 'met' : 'missed'}: ${c.label} (${c.detail}).`, c.met ? 1 : 2);` |
| finance/parent.ts:146 | finance | `'finance', `The owner budget starts: $${d.budget.toFixed(1)}B this year (your last four quarters' spending, $${spend.toFixed(1)}B, × ${Math.round(d.factor * 100)}% at con` |
| finance/parent.ts:165 | alert | `'alert', `${who} now ${verb} ${s.player.name}: more than half of all votes.`, 4);` |
| finance/parent.ts:167 | alert | `'alert', `No single holder controls ${s.player.name} any more: the board runs by vote.`, 3);` |
| finance/parent.ts:171 | finance | `'finance', 'The owner budget stops: the company funds itself again.', 2);` |
| finance/parent.ts:212 | finance | `'finance', `${govCtl ? 'Government' : 'Parent'} review: goals ${goals.met} met, ${goals.missed} missed${over > 0 ? `; it is covering $${over.toFixed(1)}B of overspend (co` |
| finance/parent.ts:216 | finance | `'finance', `The government sets this year's goals: ${GOV_GOALS.map((id) => govGoalCheck(s, id, s.time.day).label.toLowerCase()).join('; ')}. Judged at the next review.`);` |
| finance/promises.ts:222 | finance | `'finance', `Promised investors ${describeTarget(p)} by ${new Date(Date.parse(s.time.startDate) + p.deadline * 864e5).toISOString().slice(0, 10)} (${p.pitch} pitch).`);` |
| finance/promises.ts:243 | finance | `'finance', `${goal ? 'Parent goal' : 'Investor promise'} ${outcome === 'met' ? 'met' : outcome === 'missed' ? 'missed' : 'nearly met (no effect)'}: ${what}.`, outcome ===` |
| finance/rivalFinance.ts:117 | rival | `'rival', `${r.core.name}'s investors pull back in the bust: it is looking for a buyer.`, 2, r.core.id);` |
| models/actions.ts:296 | research | `'research', `Eval suite queued on ${v.name}.`, 1, v.id);` |
| models/actions.ts:393 | company | `'company', pol.on ? `Auto-split on: idle compute moves to ${pol.to.map((k) => SPLIT_LABEL[k].toLowerCase()).join(', ')} each day.` : 'Auto-split off: idle compute stays i` |
| models/actions.ts:424 | company | `'company', on ? 'Idle training compute is lent to research experiments; it returns when a run launches.' : 'Idle training compute is no longer lent: it stays idle.');` |
| models/capability.ts:472 | milestone | `'milestone', `${MILESTONE_NAMES[i]}: your evaluations show the criterion met (${MILESTONE_CRITERIA[i]}).`, 3);` |
| models/certs.ts:57 | company | `'company', `${t.name} on this product: ${name} certification started (${CERT_DAYS} days, $${CERT_CASH}B).`, 1, d.id);` |
| models/cheapTier.ts:60 | research | `'research', `Auto cheap tier: distilling a 1/6-size ${t.name} for its lineup (${r.flopNeeded.toExponential(1)} FLOP, ETA ${r.predicted.etaDays} d).`, 1, r.id);` |
| models/cheapTier.ts:81 | company | `'company', `${v.name} joins a product lineup (auto cheap tier).`, 1, d.id);` |
| models/deployments.ts:123 | company | `'company', `${v.name} launched on ${p.channel}.`, p.channel === 'open' ? 3 : 1, d.id);` |
| models/evals.ts:200 | research | `'research', `${EVAL_DEPTHS[t.depth].label} eval suite on ${v.name} finished${t.by === 'self' ? '' : ' (external evaluators)'}.`, 1, v.id);` |
| models/productOps.ts:155 | company | `'company', `${PRODUCT_DEFS[d.channel]?.name ?? d.channel} updated (live).`, 1, d.id);` |
| models/productOps.ts:288 | company | `'company', `Engineers start building the ${PRODUCT_DEFS[ch]?.name ?? ch} launch (live in ${wait}).`, 1);` |
| models/productOps.ts:369 | company | `'company', `${PRODUCT_DEFS[d.channel]?.name ?? d.channel} retired.`, 1, d.id);` |
| models/productOps.ts:420 | company | `'company', `Engineers start building ${f.name}.`, 1, id);` |
| models/productOps.ts:483 | company | `'company', 'Product policies updated.', 1);` |
| models/research.ts:877 | research | `'research', giveUpText(n.name, why, attemptOdds(n, spec), attemptOdds(n, spec + 1)), 2, n.id);` |
| models/research.ts:914 | research | `'research', `${n.name} is built into the lab's recipe.`, 2, id);` |
| models/research.ts:966 | research | `'research', `${n.name} is built into the lab's recipe.`, 2, id);` |
| models/research.ts:1255 | research | `'research', `${n.name} works. The engineers are building it in.`, 2, n.id);` |
| models/research.ts:1261 | research | `'research', `${n.name}: the test showed it does not work (this attempt's chance was ${pc(attemptOdds(n, spec))}). Reopening as speculative tries again at ${pc(attemptOdds` |
| models/research.ts:1335 | research | `'research', `${n.name} works: estimated ${fmtEst(n, est, estSd)}. The engineers are building it in.`, 2, n.id);` |
| models/runs.ts:803 | research | `'research', `Run launched: ${run.name} (ETA ${plan.etaDays} d).`, 1, run.id);` |
| models/runs.ts:902 | research | `'research', `Base model ${b.name} finished pretraining.`, 2, b.id);` |
| models/runs.ts:903 | research | `'research', `Continued pretraining: ${b.name}.`, 1, b.id);` |
| models/runs.ts:955 | research | `'research', `${v.name} finished training (evaluating).`, 2, v.id);` |
| models/suites.ts:226 | research | `'research', first` |
| models/suites.ts:233 | research | `'research', `Engineers finished hardening the ${RL_FAMILY_LABEL[r.family]} environments: exploitable ${(before * 100).toFixed(1)}% → ${(x.exploit * 100).toFixed(1)}% of t` |
| models/suites.ts:306 | research | `'research', `Engineers start ${work === 'build' ? 'building out' : 'hardening'} the ${RL_FAMILY_LABEL[f]} environments.`, 1, f);` |
| production/data.ts:330 | research | `'research', `Licensed data delivered: ${fmtT(d.asset.tokensT)} of ${d.asset.domain ?? 'mixed'} data at quality ${d.asset.quality}.`, 1, d.asset.domain);` |
| production/dataActions.ts:77 | company | `'company', 'You licensed the crawled web text from publishers and authors: no more copyright suits over it.', 2);` |
| production/dataActions.ts:81 | company | `'company', `Data licence signed: ${fmtTok(t.tokensT)} tokens of ${t.domain} data (${LICENCE_TIERS[t.tier].label.toLowerCase()}), delivered in ${LICENCE_DELIVERY_DAYS} day` |
| production/dataActions.ts:126 | research | `'research', 'Data generation goes back to the default teacher.', 1);` |
| production/dataActions.ts:131 | research | `'research', `${Math.round(j.share * 100)}% of data generation compute writes data with ${j.teacher.name} for ${j.days} days.`, 1, j.teacher.id);` |
| production/dataActions.ts:171 | company | `'company', `Usage-data policy: ${USAGE_LEVELS[lvl].label.toLowerCase()} (${Math.round(USAGE_LEVELS[lvl].share * 100)}% of eligible chats kept for training).`, 1);` |
| safety/actions.ts:424 | company | `'company', `Safety publication policy: ${pol}.`, 1);` |
| safety/actions.ts:446 | company | `'company', 'We pledge to keep reasoning legible: no latent reasoning, no CoT pressure.', 3);` |
| safety/actions.ts:492 | company | `'company', `Safety framework: ${fw.evalDepth === 'none' ? 'no' : fw.evalDepth} evals before release${fw.externalReview ? ', external review' : ''}.`, 1);` |
| safety/actions.ts:528 | company | `'company', `Safety framework rule edited: ${frameworkOf(s).rules.find((r) => r.id === id)?.label ?? id}.`, 1);` |
| safety/actions.ts:589 | company | `'company', `${PACKAGE_LABEL} added to ${d!.channel === 'internal' ? 'AI staff' : PRODUCT_DEFS[d!.channel]?.name ?? 'a product'}.`, 1, d!.id);` |
| safety/actions.ts:628 | company | `'company', `Control protocol: ${CONTROL_SETTINGS[labControlSetting(s)].label.toLowerCase()}.`, 1);` |
| safety/actions.ts:684 | research | `'research', `Validation queued: ${tools.length} ${what}${tools.length === 1 ? '' : 's'} on ${versionById(s, model)?.name ?? model}.`, 1);` |
| safety/actions.ts:710 | company | `'company', `Validate methods on each new model: ${p.methods ? 'on' : 'off'}.`, 1);` |
| safety/actions.ts:713 | company | `'company', `Validate instruments on each new model: ${p.on !== false ? 'on' : 'off'}.`, 1);` |
| safety/actions.ts:746 | company | `'company', `Spot-checks of AI safety work: ${q > 0 ? `${Math.round(q * 100)}%` : 'none'}.`, 1);` |
| safety/actions.ts:766 | company | `'company', `Use all known methods in new run plans: ${p.on !== false ? 'on' : 'off'}.`, 1);` |
| safety/findings.ts:113 | research | `'research', `New tool: ${TECHNIQUES.find((t) => t.id === a)?.name ?? a}.`, 2, a);` |
| safety/findings.ts:207 | research | `'research', `We were wrong: a validated ${AGENDA_BY_ID[t.agenda].name} tool was masking, not detecting.`, 4, techniqueId);` |
| safety/findings.ts:261 | research | `'research', `${AGENDA_BY_ID[agenda].name}: ${title}.`, type === 'DISC' // type === 'NEG' ? 3 : 2, id);` |
| safety/findings.ts:308 | research | `'research', `New tool: ${TECHNIQUE_BY_ID[tech].name}.`, 2, tech);` |
| safety/footholdDetection.ts:132 | alert | `'alert', `Suspected foothold (${FOOTHOLD_NAME[f.kind].toLowerCase()}): ${symptom}.`, 3, f.id);` |
| safety/footholdDetection.ts:140 | alert | `'alert', `Foothold located by ${how}: ${FOOTHOLD_NAME[f.kind].toLowerCase()}. Remove it on Safety › Footholds.`, 4, f.id);` |
| safety/footholdDetection.ts:246 | company | `'company', `Foothold removed: ${FOOTHOLD_NAME[f.kind].toLowerCase()}.`, 3, f.id);` |
| safety/footholds.ts:157 | alert | `'alert', `Suspected foothold: ${f.symptom} (${FOOTHOLD_NAME[kind]}).`, 3, f.id);` |
| safety/framework.ts:211 | alert | `'alert', `Safety framework hold (${label(h.ruleId)}): ${h.target === 'training' ? 'frontier training on hold' : `${depName(s, h.depId)} on hold`}; needs ${h.missing.join(` |
| safety/framework.ts:212 | company | `'company', `Safety framework hold released (${label(h.ruleId)}${h.depId ? `, ${depName(s, h.depId)}` : ''}).`, 1, h.versionId);` |
| safety/framework.ts:242 | company | `'company', `Safety framework overridden: "${rule.label}" for ${s.player.models.versions.find((v) => v.id === versionId)?.name ?? versionId}.`, 2, versionId);` |
| safety/incidents.ts:321 | incident | `'incident', `${source} incident (severity ${severity}) on ${v.name}, internal: ${what}.`, severity, inc.id);` |
| safety/incidents.ts:344 | incident | `'incident', `${label} (severity ${sev}) on ${v.name}, ${d.channel}${caught ? ': caught by its monitor before customers saw it' : ''}.`, sev, inc.id);` |
| safety/incidents.ts:372 | alert | `'alert', `Cover-up exposed: the incident on ${versionById(s, inc.versionId)?.name ?? 'a model'} leaks.`, 4, inc.id);` |
| safety/incidents.ts:377 | alert | `'alert', `The incident on ${versionById(s, inc.versionId)?.name ?? 'a model'} goes public.`, Math.min(5, inc.severity + 1) as 1 / 2 / 3 / 4 / 5, inc.id);` |
| safety/investigations.ts:131 | research | `'research', `Case opened: ${traits.length === 1 ? TRAIT_BY_ID[traits[0]]?.name ?? traits[0] : 'unexplained behaviour'}.`, 2, inv.id);` |
| safety/investigations.ts:330 | research | `'research', `Case on ${v.name} closed: ${OUTCOME_WORD[outcome] ?? outcome}${moved ? `; best guess: ${moved}` : '; no belief moved'}; evidence: ${ev.join('; ')}.`, outcome` |
| safety/packages.ts:191 | company | `'company', `Your Safety framework applied "${PACKAGE_LABEL}" to ${isInternal(d) ? 'AI staff' : PRODUCT_DEFS[d.channel]?.name ?? 'a product'}: ${todo.map((x) => x.label).j` |
| safety/responses.ts:257 | company | `'company', `${RESPONSE_INFO[kind].title}: ${v.name}${inc ? ' (after an incident)' : ''}, ${TRAIT_BY_ID[trait]?.name ?? trait}.`, 2, inc?.id ?? v.id);` |
| safety/responses.ts:288 | company | `'company', `Incident on ${incModel(s, inc)} withheld: a cover-up under the incident-reporting laws (California, New York).`, 3, inc.id);` |
| safety/responses.ts:299 | company | `'company', `Incident on ${incModel(s, inc)} disclosed to government and evaluators.`, 2, inc.id);` |
| safety/responses.ts:311 | company | `'company', `Incident on ${incModel(s, inc)} not reported (${inc.disclose === 'no' ? 'you withheld it' : 'disclosure policy: none'}): a cover-up under the incident-reporti` |
| safety/umodes.ts:117 | (next line) | `` |
| safety/validation.ts:205 | research | `'research', isMethod(j.tool)` |
| security/security.ts:115 | alert | `'alert', `A copy of ${v.name} has escaped your servers.`, 5, v.id);` |
| security/security.ts:129 | company | `'company', 'An employee raised a safety concern through the whistleblower channel; it was handled internally.', 2);` |
| security/theft.ts:112 | alert | `'alert', `Security detects that the weights of ${v.name} were stolen.`, 5, v.id);` |
| security/theft.ts:121 | rival | `'rival', `${r.core.name} reports that its model weights were stolen.`, 4, victim);` |
| world/chinagov.ts:127 | world | `'world', text, sev);` |
| world/chinagov.ts:139 | world | `'world', `Tension with China eases: ${TENSION_NAMES[t].toLowerCase()}.`, 2);` |
| world/public.ts:84 | public | `'public', 'Protesters march against AI in several cities.', 2);` |
| world/usgov.ts:168 | gov | `'gov', text, 3);` |
| world/usgov.ts:216 | gov | `'gov', `The government takes control of your lab: it holds two thirds of the votes, funds the company and sets its goals. Board confidence starts at ${STATE_CONTROL_CONFI` |
| world/usgov.ts:221 | gov | `'gov', 'The government folds your lab into the national project.', 5);` |
| world/usgov.ts:249 | gov | `'gov', `Under the Defense Production Act, the American labs pool their compute and ${plan.heads.toLocaleString('en-US')} staff (${teams} teams) into your lab, and two gov` |
| world/usgov.ts:279 | gov | `'gov', `New US law: ${row.name}.`, 2);` |
| world/usgov.ts:282 | gov | `'gov', `US law repealed: ${row.name}.`, 2);` |
| worldfx/actions.ts:54 | company | `'company', `Transition fund set to ${amount.toFixed(0)}B/yr.`);` |
| worldfx/actions.ts:131 | company | `'company', `Moonshot on ${TECH_BY_ID[techId].name} wound down.`);` |
| worldfx/actions.ts:139 | company | `'company', `Moonshot on ${TECH_BY_ID[techId].name}: ${(st.playerProject.computeShare * 100).toFixed(1)}% of compute${blocked ? ` (gate: ${blocked}, needs our internal mod` |
| worldfx/headlines.ts:66 | world | `'world', text, 3, h.id);` |

### 1b. Aggregate of what fired in the sample game (kind, severity)
| kind sev | 2025 | 2026 | 2027 (to d823) | total |
|---|---|---|---|---|
| research sev1 | 28 | 64 | 59 | 151 |
| research sev2 | 13 | 28 | 18 | 59 |
| company sev1 | 17 | 26 | 13 | 56 |
| finance sev- | 3 | 4 | 5 | 12 |
| world sev2 | 2 | 4 | 3 | 9 |
| company sev- | 0 | 3 | 6 | 9 |
| alert sev4 | 0 | 1 | 5 | 6 |
| gov sev2 | 1 | 3 | 1 | 5 |
| rival sev2 | 0 | 2 | 3 | 5 |
| finance sev2 | 0 | 1 | 3 | 4 |
| alert sev3 | 0 | 1 | 1 | 2 |
| research sev3 | 0 | 0 | 2 | 2 |
| alert sev5 | 0 | 0 | 2 | 2 |
| world sev3 | 1 | 0 | 0 | 1 |
| incident sev2 | 0 | 1 | 0 | 1 |
| finance sev1 | 0 | 1 | 0 | 1 |
| company sev3 | 0 | 1 | 0 | 1 |
| incident sev1 | 0 | 1 | 0 | 1 |
| rival sev3 | 0 | 0 | 1 | 1 |
| research sev4 | 0 | 0 | 1 | 1 |

## 2. Headline sources (ctx.headline)
| file:line | what |
|---|---|
| actors/commitments.ts:202 | player quietly rewrites its safety pledge |
| actors/rivals.ts:208 | a rival publishes a weaker safety framework |
| compute/market.ts:180, 188 | Taiwan strait closed / Korean memory fabs disrupted (shocks) |
| compute/market.ts:557 | Taiwan crisis: TSMC shipments disrupted |
| compute/sites.ts:375 | town votes down the player's data centre |
| events/coverups.ts:34 | report that the player hid something (cover-up exposed) |
| finance/board.ts:185 | player scrambles for cash (distress) |
| finance/board.ts:353 | player adds a director to quiet its board |
| finance/board.ts:409 | board ousts the CEO |
| finance/cashflow.ts:42 | player runs out of money |
| finance/equity.ts:242 | player raises at a lower valuation (down round) |
| finance/investors.ts:210 | AI stocks crash (bust) |
| finance/parent.ts:166 | a holder now controls the player |
| models/benchmarks.ts:227 | a benchmark is saturated, a new one released |
| world/chinagov.ts:128 | China tension stage (say(): log sev 3/4 plus headline) |
| world/public.ts:85 | protests against AI grow |
| world/usgov.ts:169 | Washington stage 1-4 (log sev 3 plus headline) |
| world/usgov.ts:217 | government takes control of the lab |
| worldfx/headlines.ts:65 | the HEADLINES table (sector/world headlines, cooldowns; severity-3 rows also log) |
| worldfx/techtree.ts:148 | a world technology is reached |

No headline exists for: a training run finishing, an eval result, a research project, a site or building going live, chip delivery, a product launch, or the player's model release.

Headlines in the sample game:
| headline | 2025 | 2026 | 2027 (to d823) | total |
|---|---|---|---|---|
| goalposts-zorvane / Zorvane publishes a weaker safety framework (v#). | 0 | 1 | 2 | 3 |
| distress / OpenBrain scrambles for cash as compute bills mount | 0 | 1 | 1 | 2 |
| chinaTension# / Beijing orders a push to acquire chips and AI know-how by any means. | 1 | 0 | 0 | 1 |
| goalposts-lanternworks / Lanternworks publishes a weaker safety framework (v#). | 0 | 1 | 0 | 1 |
| bench-grad-# / GradExam is saturated. Evaluators release GradExam II. | 0 | 1 | 0 | 1 |
| down-round / OpenBrain raises at a lower valuation | 0 | 1 | 0 | 1 |
| bust / AI stocks crash as investors question trillion-dollar compute bets | 0 | 0 | 1 | 1 |
| H# / Junior dev postings collapse | 0 | 0 | 1 | 1 |
| ouster / OpenBrain board ousts its chief executive | 0 | 0 | 1 | 1 |

## 3. Badges
### 3a. Left nav badges (`navBadges`, watch.ts:123; drawn in Nav.tsx:49; hidden after the game ended)
| nav id | condition | counts | tone | stock or new |
|---|---|---|---|---|
| overview | `watchItems(s).length > 0` | live Watch items: idle chips, idle serving, products capped, unseen traits, runway flips, what we owe, board, morale, incident within 14 d of going public | bad if any item sev >= 3.5 else warn | STOCK (state conditions, clear only when fixed). `idleServing` alone was on in 100% of sampled weeks |
| per decision icon: finance / lab / safety / powers / world / models | each pending decision, panel from `EVENT_PANEL[eventDef(id).icon]` (default 'overview', skipped) | pending decisions | warn | NEEDS YOU. The 'alert' icon maps to 'risk', which is not a nav id any more (Risk moved to World), so those decisions get no badge |
| powers | plus `blockingCommitments(s).length` (binding pledge awaiting Honour/Amend/Break) | decisions + pledges | warn | needs you |
| safety | findings of the last 30 d, only if no decision badge there | count | info | NEW (30 d window) |
| research | `idleTeams(s).length`: science teams with no project | teams | warn | STOCK (idle state) |
| lab | `idleShares(s).total > 0.05` shows 'idle'; else a safety research-engineer need short >= 1 shows 'short'; only when no decision badge | word | warn | STOCK |
| compute | watch item 'idle' present (idle chips over 5%), only if no other badge | '!' | warn | STOCK |
| products | watch item 'capped' present | '!' | warn | STOCK |
No nav badge ever exists for: Training (blueprint), Models, Finance (except decisions), World (except decisions), Codex. Nothing marks a finished run, a new model, an eval result, a launch or a new site.

### 3b. Tab (sub-tab) badges (kit.tsx:42/50: any badge not 0, '' or undefined renders as `tab2-badge`; one colour, no tone)
| tab | file:line | counts | stock or new |
|---|---|---|---|
| Finance > What we owe | panels/Finance.tsx:938 (`oweBadge`, 919) | promises behind plus covenants near/breached (same as Watch 'owe') | STOCK |
| Models > Evals | panels/Models.tsx:91 | `s.player.models.evals.length` = queued/in-progress eval tasks, NOT finished results | STOCK (queue length) |
| Safety > Safeguards | panels/Safety.tsx:31 | footholds suspected + located | STOCK |
| Safety > Incidents & cases | panels/Safety.tsx:32 | open/investigating incidents + open cases | STOCK |
| Training > Runs | panels/Training.tsx:158 | runs with status running or paused | STOCK (every active run, always on while training) |
There are no other `badge:` uses in panels/*.tsx.

## 4. Auto-pause and fast-forward stops (store.ts)
`sig(s)` (store.ts:36) is taken before and after each tick: pending decision count; player incidents with severity >= 3 (count); done runs (all runs, including the auto cheap-tier distills); runway rank (healthy 0, tight 1, distress 2, insolvent 3; 0 for owner-funded divisions); findings of type DISC/NEG or revealed false; other-lab milestones (rivals + China, count of milestoneDays keys); statutes in force; detected thefts; player milestones; quarter index.

### Speeds 1-4 (`tickOnce`, store.ts:~395; first match pauses; the flash shows the reason)
Before these, at any speed: game over returns 'Game over'; with tutorial on, at each new quarter with no crisis pending the 'Quarter recap' modal pauses (Onboarding.tsx:117; about 4 a year while the tutorial is on).
1. `store.modal` set -> 'Crisis'. A crisis decision queued this tick opens the modal at once. Not a pref.
2. pref pauseOnDecision (default on): pending count increased -> 'New decision'.
3. pref pauseOnMilestone (default on): player milestone count increased -> 'Milestone'.
4. pref pauseOnIncident (default on; menu label "Incident / alert >= 3"): incidents>=3 count increased, OR any log entry written this tick with severity >= 3 and kind != 'milestone' -> 'Alert'. This includes any open-weights launch (sev 3), every sev 3-5 entry (finding DISC/NEG, case confirmed, suspected foothold, lawsuit settlement, board and finance alerts, gov/China stage lines, severity-3 world headlines, thefts, incident public, down-round reprice, etc.).
5. a fresh log entry with ref 'ending' -> 'Alert'. No pref.
The prefs menu is TopStrip.tsx:219-222; stored in localStorage `ai27.v2.prefs`. At speeds 1-4 nothing pauses for: run done, runway worsening, new law (unless its log line is sev 3), rival milestone, key finding (unless sev 3), new quarter (unless the tutorial recap).

### Fast-forward (speed 5, `stopReason`, store.ts:55; first match; ignores the prefs)
1. pending increased -> 'New decision'
2. incidents>=3 count increased -> 'Incident >= 3'
3. done-run count increased -> 'Run complete'
4. runway rank increased and >= 1 -> 'Runway tight'
5. findings (DISC/NEG/revealed false) increased -> 'Key finding'
6. other-lab milestone count increased -> 'Rival milestone'
7. statutes increased -> 'New law'
8. detected thefts increased -> 'Theft'
9. player milestone increased -> 'Milestone'
10. target 'quarter' and quarter index increased -> 'New quarter'
11. target 'day' and day >= target -> 'Date reached'
Fast-forward does NOT stop for sev>=3 log entries (so open-weights launch, site blocked, board vote lost, etc. do not stop it) nor for the Crisis modal except through rule 1. `stop()` flashes the reason and autosaves. `step(n)` and the "+1 d" ignore all rules.

## 5. Specific events: what notification exists
| event | log | badge | pause | headline | code |
|---|---|---|---|---|---|
| Pretraining run finishes | 'Base model X finished pretraining.' research sev2 (continued pretraining: sev1) | Training > Runs tab count drops by one; no nav badge | speeds 1-4: none. FF: 'Run complete' | none | models/runs.ts:902-903 |
| Post-training / distill / IDA run finishes | '<model> finished training (evaluating).' research sev2 | same; nothing flags the new model | speeds 1-4: none. FF: 'Run complete' | none | runs.ts:955 (afterVersion called at 873, 924, 935) |
| Auto cheap-tier distill | start sev1 research; 'joins a product lineup' company sev1 (invisible); finished sev2; each also a FF 'Run complete' | none | FF only | none | cheapTier.ts:60, 81 |
| First eval result on a model | NONE for the automatic release suite (`finishEval` logs only `why === 'order'`: '<depth> eval suite on X finished', research sev1 = ticker only). Results are recorded silently (runEvalSuite). | Models > Evals counts queued tasks, not results | none | none | models/evals.ts:196-201 |
| Safety validation finished | 'Validation (...): <tool> found n of m planted' research sev1, one per tool per model | none | none | none | safety/validation.ts:205 |
| Research project (capability) completes | two entries: '<name> works. The engineers are building it in.' sev2, then '<name> is built into the lab's recipe.' sev2. Failure: '...does not work on this attempt' sev2 | none (Research nav badge is only idle teams) | none | none | models/research.ts:1255, 1261, 1335 (works), 914, 966 (built in) |
| Safety tool / finding | 'New tool: X' sev2; finding sev2, DISC/NEG sev3 | Safety nav 'info' badge for 30 d | DISC/NEG via sev3 'Alert'; FF 'Key finding' | none | safety/findings.ts:113, 261, 308 |
| Data centre site started | '<site>: ... started' company default sev1 (invisible) | none | none | none | compute/sites.ts:239 |
| One building of a site goes live | '<site>: building k of n live' company default sev1 (invisible) | none | none | none | sites.ts:344 |
| Whole site live | '<site> is live: x GW' company default sev1 (invisible) | none | none | none | sites.ts:300 |
| Site blocked / permits delayed | blocked: alert sev3 plus headline; delayed: company default sev1 | none | blocked: 'Alert' pause (not FF) | blocked only | sites.ts:374-383 |
| Chip order delivered | NONE for cash or loan-paid orders (`deliver()` only books cash and inventory). Financing-lease orders: finance default sev1 'lessor pays $x for delivered chips' (ticker only). Signing an order logs finance sev1 | none (compute nav badge only if the chips end up idle) | none | none | compute/market.ts:482-515; orders.ts:117, 190 |
| Chips delivered but dark | Watch item 'idle' | compute '!' and overview count | none | none | watch.ts item 1 |
| Product launches | '<model> launched on <channel>.' company sev1 (invisible); open weights sev3 | none | only open weights ('Alert') | none | models/deployments.ts:123 |
| Product built / updated / retired | company sev1 (invisible) | none | none | none | build.ts:230-244; productOps.ts:155, 288, 369 |
| Hiring | 'A new X team joins.' company sev1; star researcher sev1 | none | none | none | departments/market.ts:258; stars.ts:69 |
| Capability milestone | 'X: your evaluations show the criterion met' milestone sev3 | none | pauseOnMilestone | none | models/capability.ts:472 |

## 6. Frequency in a game
CAVEAT: the harness bots lose early. I ran the `ref` bot (seed 10000, tl-central, medium alignment, leader start); it was ousted on day 823 (2027-03; the game starts 2025), so the sample covers only about 2.25 game years. A `mixed`-bot game was run first as a probe and also ended in 2027; further runs were blocked and not pursued (the brief asked for one game). Later game years (more models, products, sites, rivals, laws, incidents) will be much busier, and the bot resolves decisions the same tick, so decision counts are far below a human's. Script: C:/tmp/notif-inv/run.mts; raw data: result.json.

Totals: 329 log entries and 12 headlines in 823 days (about 146 log entries and 5 headlines per game-year). Weeks sampled per year: {'2025': 26, '2026': 52, '2027': 39}. Average entries (sev >= 2, last 30 d) behind the alert chip before grouping, per year: {'2025': 2.9, '2026': 3.4, '2027': 3.8}.

### 6a. Log entries per year (kind / severity / template, numbers stripped)
| kind / sev / template | 2025 | 2026 | 2027 (to d823) | total |
|---|---|---|---|---|
| research / sev1 / Validation (AI-assisted): Model organisms found # of # planted on Agent## (reliability #). | 5 | 9 | 7 | 21 |
| research / sev1 / Validation (AI-assisted): CoT monitor found # of # planted on Agent## (reliability #). | 5 | 9 | 7 | 21 |
| research / sev2 / Agent## finished training (evaluating). | 5 | 9 | 7 | 21 |
| research / sev1 / Validation (AI-assisted): Linear probes found # of # planted on Agent## (reliability #). | 5 | 8 | 7 | 20 |
| research / sev1 / Validation (AI-assisted): Noise-injection elicitation found # of # planted on Agent## (reliability #). | 4 | 9 | 7 | 20 |
| research / sev1 / Validation (AI-assisted): Propensity evals found # of # planted on Agent## (reliability #). | 4 | 9 | 7 | 20 |
| company / sev1 / A new research-engineering (capabilities) team joins. | 4 | 7 | 5 | 16 |
| company / sev1 / Agent##-micro joins a product lineup (auto cheap tier). | 0 | 12 | 3 | 15 |
| research / sev1 / Validation (AI-assisted): Realistic honeypots found # of # planted on Agent## (reliability #). | 0 | 6 | 7 | 13 |
| research / sev1 / Run launched: Distil run # (ETA # d). | 1 | 6 | 3 | 10 |
| research / sev1 / Auto cheap tier: distilling a #/#-size Agent## for its lineup (# FLOP, ETA # d). | 1 | 6 | 3 | 10 |
| research / sev2 / Agent##-micro finished training (evaluating). | 1 | 5 | 4 | 10 |
| research / sev1 / Validation (AI-assisted): Auditing agents found # of # planted on Agent## (reliability #). | 0 | 2 | 7 | 9 |
| world / sev2 / New open-weights frontier model released (Xuanmu Lab). | 1 | 3 | 3 | 7 |
| company / sev- / Site #: building # of # live (# GW of # GW). | 0 | 0 | 5 | 5 |
| finance / sev- / Site #: building # of #: lease to Keystone Capital starts, # a year for # years (funded # at #). | 0 | 0 | 5 | 5 |
| company / sev1 / A new Systems science team joins. | 1 | 2 | 1 | 4 |
| company / sev1 / A new Pretraining science team joins. | 1 | 1 | 2 | 4 |
| company / sev1 / A new engineering team joins. | 1 | 2 | 1 | 4 |
| research / sev1 / Validation (AI-assisted): Control evaluation found # of # planted on Agent## (reliability #). | 0 | 0 | 4 | 4 |
| company / sev1 / A new Interpretability science team joins. | 3 | 0 | 0 | 3 |
| research / sev2 / Base model Agent## finished pretraining. | 1 | 1 | 1 | 3 |
| company / sev1 / A new Post-training science team joins. | 1 | 1 | 1 | 3 |
| research / sev2 / Applied interp: Deception probe: does not work on this attempt. | 0 | 2 | 1 | 3 |
| rival / sev2 / Zorvane relaxes its safety framework under race pressure. | 0 | 1 | 2 | 3 |
| company / sev1 / A new Evals & control science team joins. | 2 | 0 | 0 | 2 |
| company / sev1 / A new Alignment science team joins. | 2 | 0 | 0 | 2 |
| finance / sev- / Round closed: # (# now) at # pre-money. | 1 | 1 | 0 | 2 |
| finance / sev2 / Repriced to today's lower mark, the round buys the # stake signed: # of the # asked. | 0 | 1 | 1 | 2 |
| alert / sev3 / Investors repriced the # round to # pre-money, below the last round's #. Accept the down round or pull it in F | 0 | 1 | 1 | 2 |
| alert / sev4 / Financial distress: # quarters of runway. Revolver frozen; only rescue capital. | 0 | 1 | 1 | 2 |
| company / sev- / Hall # is live: # GW. | 0 | 1 | 1 | 2 |
| finance / sev2 / Investor promise missed: a #/yr revenue run-rate (# of the promised gain, weight #). | 0 | 0 | 2 | 2 |
| research / sev2 / Training-signal design: Tools sharpened (+# strength). | 0 | 0 | 2 | 2 |
| alert / sev4 / The board voted on removing you and fell short (# of # votes). It votes again at every review while confidence | 0 | 0 | 2 | 2 |
| company / sev1 / Research agent on this product: Finance, insurance, accounting certification started (# days, #). | 1 | 0 | 0 | 1 |
| research / sev1 / Validation (human-run): Linear probes found # of # planted on Agent## (reliability #). | 1 | 0 | 0 | 1 |
| research / sev1 / Validation (human-run): Noise-injection elicitation found # of # planted on Agent## (reliability #). | 1 | 0 | 0 | 1 |
| research / sev1 / Validation (human-run): Propensity evals found # of # planted on Agent## (reliability #). | 1 | 0 | 0 | 1 |
| research / sev2 / Long context + memory works. The engineers are building it in. | 1 | 0 | 0 | 1 |
| research / sev2 / Long context + memory is built into the lab's recipe. | 1 | 0 | 0 | 1 |
| gov / sev2 / EU AI Act obligations for general-purpose AI models apply. | 1 | 0 | 0 | 1 |
| research / sev2 / Multi-agent orchestration works. The engineers are building it in. | 1 | 0 | 0 | 1 |
| research / sev2 / Multi-agent orchestration is built into the lab's recipe. | 1 | 0 | 0 | 1 |
| world / sev2 / New open-weights frontier model released (Zorvane). | 1 | 0 | 0 | 1 |
| company / sev1 / Your Safety framework applied "…" to AI staff: Control protocol: Defer # to trusted (# H# control compute, slo | 1 | 0 | 0 | 1 |
| world / sev3 / Beijing orders a push to acquire chips and AI know-how by any means. | 1 | 0 | 0 | 1 |
| finance / sev- / Credit line re-sized # → # at the equity round (# of valuation, cap #). | 1 | 0 | 0 | 1 |
| finance / sev- / Promised investors # H# online (owned or firm) by ### (base pitch). | 1 | 0 | 0 | 1 |
| research / sev2 / New tool: Honesty & confession training. | 1 | 0 | 0 | 1 |
| research / sev2 / Training-signal design: Honesty & confession training validated. | 1 | 0 | 0 | 1 |
| gov / sev2 / California SB # takes effect: frontier frameworks and #-day incident reports. | 0 | 1 | 0 | 1 |
| gov / sev2 / California SB # takes effect: companion chatbots restricted for minors. | 0 | 1 | 0 | 1 |
| company / sev- / Site #: permits delayed # quarters by local opposition. | 0 | 1 | 0 | 1 |
| rival / sev2 / Lanternworks relaxes its safety framework under race pressure. | 0 | 1 | 0 | 1 |
| gov / sev2 / US chip export policy toward China: case-by-case (the frontier chips stay barred). | 0 | 1 | 0 | 1 |
| research / sev2 / New tool: Realistic honeypots. | 0 | 1 | 0 | 1 |
| research / sev2 / Model organisms & evals: Realistic honeypots lower eval awareness. | 0 | 1 | 0 | 1 |
| company / sev- / Lone Pine is live: # GW. | 0 | 1 | 0 | 1 |
| incident / sev2 / Unexplained behaviour (severity #) on Agent## internal. | 0 | 1 | 0 | 1 |
| research / sev2 / New tool: Resample protocols. | 0 | 1 | 0 | 1 |
| research / sev2 / AI control: Resampling protocols (Ctrl-Z). | 0 | 1 | 0 | 1 |
| research / sev2 / New tool: Anti-scheming training. | 0 | 1 | 0 | 1 |
| research / sev2 / Training-signal design: Anti-scheming spec training. | 0 | 1 | 0 | 1 |
| company / sev1 / Engineers finished building Agent mode: switch it on for your products. | 0 | 1 | 0 | 1 |
| finance / sev- / Out of distress. | 0 | 1 | 0 | 1 |
| world / sev2 / Tension with China eases: competition. | 0 | 1 | 0 | 1 |
| research / sev2 / New tool: Auditing agents. | 0 | 1 | 0 | 1 |
| research / sev2 / Model organisms & evals: Auditing agents validated. | 0 | 1 | 0 | 1 |
| finance / sev- / Recapitalisation complete: the profit cap is lifted; the mission body keeps its seats. Conditional tranches ar | 0 | 1 | 0 | 1 |
| finance / sev1 / Investor promise met: # H# online (owned or firm) (# of the promised gain, weight #). | 0 | 1 | 0 | 1 |
| finance / sev- / Promised investors a #/yr revenue run-rate by ### (base pitch). | 0 | 1 | 0 | 1 |
| company / sev3 / Authors and publishers sued over # tokens of unlicensed training data; you settled for #. Licensing the data s | 0 | 1 | 0 | 1 |
| research / sev2 / AI control: Control evaluation: does not work on this attempt. | 0 | 1 | 0 | 1 |
| research / sev2 / New tool: Inoculation prompting. | 0 | 1 | 0 | 1 |
| research / sev2 / Training-signal design: Inoculation prompting. | 0 | 1 | 0 | 1 |
| incident / sev1 / Unexplained behaviour (severity #) on Agent##-nano, consumer. | 0 | 1 | 0 | 1 |
| gov / sev2 / New York RAISE Act takes effect: #-hour incident reports. | 0 | 0 | 1 | 1 |
| alert / sev4 / AI investment bust: the pool for lab equity collapses and credit spreads widen (X = #). | 0 | 0 | 1 | 1 |
| alert / sev4 / The board is losing confidence (#). Below # directors vote on removing you at quarterly reviews. Results resto | 0 | 0 | 1 | 1 |
| rival / sev2 / Lanternworks's investors pull back in the bust: it is looking for a buyer. | 0 | 0 | 1 | 1 |
| research / sev3 / Model organisms & evals: Production reward hacking → sabotage and faking. | 0 | 0 | 1 | 1 |
| research / sev2 / New tool: Control evaluation. | 0 | 0 | 1 | 1 |
| research / sev2 / AI control: Control evaluation with a red-team model. | 0 | 0 | 1 | 1 |
| rival / sev3 / Tarnwick licenses Lanternworks's models and hires most of its team; its compute moves to Tarnwick. Lanternwork | 0 | 0 | 1 | 1 |
| research / sev4 / Discovery: RM-sycophancy generalization. It is in our models. | 0 | 0 | 1 | 1 |
| research / sev3 / Model organisms & evals: RM-sycophancy generalization. | 0 | 0 | 1 | 1 |
| research / sev2 / AI control: Comms lockdown: does not work on this attempt. | 0 | 0 | 1 | 1 |
| alert / sev5 / The board has voted to remove the CEO (# of # votes). | 0 | 0 | 1 | 1 |
| alert / sev5 / Ousted. | 0 | 0 | 1 | 1 |

### 6b. Auto-pause rule firings, speeds 1-4 (ticks on which each condition held)
| rule | 2025 | 2026 | 2027 (to d823) | total |
|---|---|---|---|---|
| ANY pause tick (total) | 1 | 3 | 8 | 12 |
| Alert (incident>=3 or fresh log sev>=3 non-milestone) | 1 | 2 | 7 | 10 |
| FIRST-MATCH Alert (ticks that pause) | 1 | 2 | 6 | 9 |
| New decision | 0 | 0 | 2 | 2 |
| FIRST-MATCH New decision (ticks that pause) | 0 | 0 | 2 | 2 |
| Milestone | 0 | 1 | 0 | 1 |
| FIRST-MATCH Milestone (ticks that pause) | 0 | 1 | 0 | 1 |
| Ending notice | 0 | 0 | 1 | 1 |

### 6c. Fast-forward stop conditions (ticks on which each raw condition held, counted independently)
| FF rule | 2025 | 2026 | 2027 (to d823) | total |
|---|---|---|---|---|
| Run complete | 7 | 15 | 10 | 32 |
| New quarter (ff quarter target) | 1 | 4 | 4 | 9 |
| Rival milestone | 0 | 4 | 1 | 5 |
| New law | 1 | 1 | 1 | 3 |
| Runway tight+ | 0 | 1 | 1 | 2 |
| New decision | 0 | 0 | 2 | 2 |
| Key finding | 0 | 0 | 2 | 2 |
| Player milestone | 0 | 1 | 0 | 1 |

### 6d. Nav badge presence (weeks sampled, by id:tone)
| nav badge | 2025 | 2026 | 2027 (to d823) | total |
|---|---|---|---|---|
| lab:warn | 26 | 52 | 39 | 117 |
| overview:bad | 8 | 22 | 39 | 69 |
| safety:info | 4 | 26 | 20 | 50 |
| overview:warn | 18 | 30 | 0 | 48 |
| compute:warn | 13 | 13 | 0 | 26 |
| research:warn | 10 | 4 | 4 | 18 |

### 6e. Watch items present (weeks sampled)
| watch item | 2025 | 2026 | 2027 (to d823) | total |
|---|---|---|---|---|
| idleServing | 26 | 52 | 39 | 117 |
| owe | 0 | 39 | 39 | 78 |
| runway | 26 | 32 | 0 | 58 |
| board | 0 | 0 | 39 | 39 |
| idle | 13 | 13 | 0 | 26 |
| unseen | 0 | 2 | 0 | 2 |
