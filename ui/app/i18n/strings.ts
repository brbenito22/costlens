export type Lang = "en" | "pt";

/**
 * Translatable EXPLANATORY text only (subtitles, info overlays, notes).
 * Capability names, units (GiB-hours, pod-hours), KPI titles and structural
 * labels stay in English — they mirror Dynatrace's official billing terms.
 * Use {var} placeholders; pass values via the second arg of t().
 */
export const STRINGS = {
  // ── Billing subtitle ──────────────────────────────────────────────────────
  "billing.subtitle": {
    en: "End-to-end cost over the last {window}, priced with the {source}. Currency: {currency}.",
    pt: "Custo de ponta a ponta nos últimos {window}, precificado com o {source}. Moeda: {currency}.",
  },
  "billing.source.account": { en: "Account rate card", pt: "rate card da conta" },
  "billing.source.default": { en: "Default rate card", pt: "rate card padrão" },

  // ── Official cost explanatory note (below the KPIs) ────────────────────────
  "billing.officialNote": {
    en: '"Dynatrace Official Cost" is the authoritative amount Dynatrace itself bills for the subscription (from the Platform Subscription API), covering its own billing period — so it is NOT comparable to "Cost (last {window})", which is only the selected window. The per-capability and per-offender figures are derived from Grail consumption × rate card to give granular attribution the billing API does not expose; we validated those quantities against Dynatrace\'s metering.',
    pt: 'O "Dynatrace Official Cost" é o valor autoritativo que o próprio Dynatrace fatura pela subscription (vindo da Platform Subscription API), cobrindo o período de faturamento dele — por isso NÃO é comparável ao "Cost (last {window})", que é apenas a janela selecionada. Os valores por capability e por ofensor vêm do consumo no Grail × rate card, dando a atribuição granular que a API de faturamento não expõe; validamos essas quantidades contra o metering do Dynatrace.',
  },

  // ── Budget strip (mirrors Account Management's Budget summary) ────────────
  "budget.title": { en: "Budget summary", pt: "Resumo do budget" },
  "budget.commitment": { en: "Annual commitment", pt: "Commitment anual" },
  "budget.used": { en: "Used (official cost)", pt: "Usado (custo oficial)" },
  "budget.daysLeft": { en: "Days remaining", pt: "Dias restantes" },
  "budget.reachedOn": { en: "Commitment reached ≈ {date}", pt: "Commitment atingido ≈ {date}" },
  "budget.notReached": { en: "commitment not reached yet", pt: "commitment ainda não atingido" },
  "budget.overText": {
    en: "The annual commitment has been exceeded — additional usage is billed on-demand at rate-card prices (no surcharge).",
    pt: "O commitment anual foi ultrapassado — o uso adicional é cobrado on-demand pelos preços do rate card (sem surcharge).",
  },
  "weekly.collapse": {
    en: "Sharp drop — check whether ingestion actually stopped before reading this as a saving.",
    pt: "Queda acentuada — verifique se a ingestão parou antes de ler isso como economia.",
  },
  "budget.scaleSuspect": {
    en: "Check this value: the annual run-rate is {ratio}× the commitment, which usually means a MONTHLY figure was entered in the annual field. If that is the case, the annual commitment would be {annual} and this budget is not actually exceeded. Correct it under Configure rate card.",
    pt: "Confira este valor: o run-rate anual é {ratio}× o commitment, o que normalmente indica que um valor MENSAL foi informado no campo anual. Se for o caso, o commitment anual seria {annual} e este budget não está de fato estourado. Corrija em Configure rate card.",
  },
  "budget.sourceSettings": {
    en: "Commitment entered manually in Configure rate card.",
    pt: "Commitment informado manualmente no Configure rate card.",
  },
  "budget.periodLabel": { en: "commitment period", pt: "período do commitment" },

  // ── Reconciliation vs official cost ────────────────────────────────────────
  "billing.recon": {
    en: "The ≈ {pct} gap vs the Official Cost is expected: Grail query discounts (skipped bytes are ~98% discounted) and contract allowances are not modeled in the estimate — the estimate is intentionally conservative.",
    pt: "A diferença de ≈ {pct} vs o Official Cost é esperada: descontos de query do Grail (bytes ignorados têm ~98% de desconto) e allowances do contrato não são modelados na estimativa — a estimativa é propositalmente conservadora.",
  },
  "billing.vsOfficial": { en: "vs Official", pt: "vs Official" },
  "billing.officialCaps": {
    en: "Per-capability values are read DIRECTLY from the Subscription API — the same source as Account Management, so they match it exactly. Trends, quantities and drill-downs remain Grail-based estimates for attribution.",
    pt: "Os valores por capability são lidos DIRETO da Subscription API — a mesma fonte do Account Management, então batem exatamente. Tendências, quantidades e drill-downs continuam sendo estimativas via Grail para atribuição.",
  },

  // ── 30d comparison + view controls ─────────────────────────────────────────
  "billing.delta30": { en: "last 30d vs previous 30d", pt: "últimos 30d vs 30d anteriores" },
  "billing.last30": { en: "Last 30d", pt: "Últimos 30d" },
  "delta.new": { en: "new", pt: "novo" },
  "billing.view.cards": { en: "Cards", pt: "Cards" },
  "billing.view.table": { en: "Table", pt: "Tabela" },
  "billing.exportCsv": { en: "Download CSV", pt: "Baixar CSV" },

  // ── Fixed billing window (aligned with Account Management) ────────────────
  "billing.periodAligned": {
    en: "Fixed window aligned with Account Management: {from} → today (billing period to date). The timeframe selector does not apply to this tab — one window, zero divergence from the official Cost & Usage view.",
    pt: "Janela fixa alinhada ao Account Management: {from} → hoje (período de faturamento até agora). O seletor de tempo não se aplica a esta aba — uma janela só, zero divergência da visão oficial de Cost & Usage.",
  },
  "billing.periodFallback": {
    en: "Fixed window: last 30 days — Account Management's default view. Configure the account rate card to anchor this tab to your exact billing period.",
    pt: "Janela fixa: últimos 30 dias — a visão padrão do Account Management. Configure o rate card da conta para ancorar esta aba no seu período de faturamento exato.",
  },

  // ── Cost over time + period comparison (Billing tab) ──────────────────────
  "billing.trend.title": { en: "Cost over time", pt: "Custo ao longo do tempo" },
  "billing.trend.subtitle": {
    en: "Total estimated cost per {bin} across all priced capabilities. Click any capability in the comparison below for its own trend.",
    pt: "Custo total estimado por {bin} somando todas as capabilities precificadas. Clique em qualquer card de capability abaixo para ver a tendência e a comparação de período dela.",
  },
  "billing.trend.vsPrev": { en: "vs previous {window}", pt: "vs {window} anteriores" },
  "billing.trend.deltaSub": {
    en: "previous period: {prev}",
    pt: "período anterior: {prev}",
  },
  "billing.trend.noPrev": { en: "no data in previous period", pt: "sem dados no período anterior" },
  "billing.why.title": {
    en: "Reduced ingest but cost didn't drop?",
    pt: "Reduziu o ingest mas o custo não caiu?",
  },
  "billing.why.p1": {
    en: "Ingest is only one of several billed quantities. Host capabilities (Full-Stack, Infrastructure) bill by GiB-hours / host-hours — they don't change when you cut trace or log volume. Retain bills the volume already stored (GiB-days), so it reacts slowly, only as old data ages out of retention.",
    pt: "Ingest é só uma das quantidades cobradas. Capabilities de host (Full-Stack, Infrastructure) cobram por GiB-hora / host-hora — elas não mudam quando você corta volume de trace ou log. Retain cobra o volume já armazenado (GiB-dias), então reage devagar, apenas conforme o dado antigo expira da retenção.",
  },
  "billing.why.p2": {
    en: "Use the per-capability trend (click a row in the comparison) to see WHERE cost actually moved: an ingest cut shows in \"… - Ingest & Process\" within hours, while host and retain lines stay flat. If the total didn't move, the savings were real but small relative to host-based cost.",
    pt: "Use a tendência por capability (clique num card) para ver ONDE o custo realmente se moveu: um corte de ingest aparece em \"… - Ingest & Process\" em horas, enquanto as linhas de host e retain ficam estáveis. Se o total não se moveu, a economia foi real, mas pequena em relação ao custo de host.",
  },
  "billing.cards.hint": {
    en: "Click a capability for its cost trend and period comparison.",
    pt: "Clique em uma capability para ver a tendência de custo e a comparação de período.",
  },

  // ── Cost Allocation tab ────────────────────────────────────────────────────
  "alloc.title": { en: "Cost Allocation", pt: "Alocação de Custo" },
  "alloc.subtitle": {
    en: "Cost attributed by cost center (who pays) and by product (what consumes), read from the dt.cost.costcenter / dt.cost.product tags on billing usage events. Billing-period window, calibrated to the official cost basis.",
    pt: "Custo atribuído por centro de custo (quem paga) e por produto (o que consome), lido das tags dt.cost.costcenter / dt.cost.product dos eventos de billing. Janela do período de faturamento, calibrado à base oficial de custo.",
  },
  "alloc.byCostCenter": { en: "By cost center", pt: "Por centro de custo" },
  "alloc.byProduct": { en: "By product", pt: "Por produto" },
  "alloc.coverage": { en: "Allocation coverage", pt: "Cobertura de alocação" },
  "alloc.allocated": { en: "allocated", pt: "alocado" },
  "alloc.unassigned": { en: "unassigned", pt: "não alocado" },
  "alloc.teamCapabilities": { en: "Capabilities", pt: "Capabilities" },
  "alloc.pctOfAllocated": { en: "of allocated cost", pt: "do custo alocado" },
  "alloc.pctOfTotal": { en: "of total cost", pt: "do custo total" },

  // ── Cost Allocation — not-configured empty state ───────────────────────────
  "alloc.empty.title": { en: "Cost Allocation is not configured yet", pt: "A Alocação de Custo ainda não está configurada" },
  "alloc.empty.p1": {
    en: "Every billing usage event in this environment is currently \"unassigned\" — no cost center or product tags are set, so consumption can't be attributed to a team or workload.",
    pt: "Todos os eventos de billing deste ambiente estão como \"unassigned\" — nenhuma tag de centro de custo ou produto está definida, então o consumo não pode ser atribuído a um time ou workload.",
  },
  "alloc.empty.p2": {
    en: "Two steps enable it (not retroactive — only future usage is tagged):",
    pt: "Dois passos habilitam (não é retroativo — só o uso futuro é taggeado):",
  },
  "alloc.empty.step1": {
    en: "Allow-list the cost centers and products: Account Management → Subscription → Cost management → Cost allocation (max 250 each).",
    pt: "Cadastrar (allow-list) os centros de custo e produtos: Account Management → Subscription → Cost management → Cost allocation (máx. 250 de cada).",
  },
  "alloc.empty.step2": {
    en: "Tag the sources: OneAgent host tag (dt.cost.costcenter=X), Kubernetes namespace label + metadata enrichment, OpenPipeline \"Cost allocation\" stage, or OTEL_RESOURCE_ATTRIBUTES for OTLP.",
    pt: "Taggear as fontes: host tag do OneAgent (dt.cost.costcenter=X), label de namespace Kubernetes + metadata enrichment, stage \"Cost allocation\" do OpenPipeline, ou OTEL_RESOURCE_ATTRIBUTES para OTLP.",
  },
  "alloc.empty.note": {
    en: "Once tagging starts, teams appear here automatically — this tab detects allocation directly from the billing events, no app configuration needed.",
    pt: "Assim que o tagueamento começar, os times aparecem aqui automaticamente — esta aba detecta a alocação direto dos eventos de billing, sem configurar nada no app.",
  },
  "alloc.health.title": { en: "Cost allocation", pt: "Alocação de custo" },
  "alloc.health.notConfigured": { en: "not configured", pt: "não configurada" },

  // ── On-demand top-offender panels (billable scan gate) ─────────────────────
  "gate.note": {
    en: "Ranking the top contributors scans raw data in Grail (billable GiB, ~6h window). It only runs when you ask for it.",
    pt: "Ranquear os maiores ofensores escaneia dado bruto no Grail (GiB cobrável, janela de ~6h). Só roda quando você pedir.",
  },
  "gate.cta": { en: "Load top contributors", pt: "Carregar maiores ofensores" },

  // ── Query Cost ─────────────────────────────────────────────────────────────
  "query.title": { en: "Query Cost", pt: "Custo de Query" },
  "query.subtitle": {
    en: "Grail query spend broken down by who ran the query and which app it came from — read from user.email and client.application_context on the billing usage events. Account Management reports this as a single lump per capability. Billing-period window, same calibrated cost basis as every other tab.",
    pt: "Gasto com query no Grail detalhado por quem rodou e de qual app veio — lido de user.email e client.application_context nos eventos de billing. O Account Management mostra isso como um valor único por capability. Janela do período de faturamento, mesma base calibrada das demais abas.",
  },
  "query.total": { en: "Query cost", pt: "Custo de query" },
  "query.scanned": { en: "Scanned", pt: "Escaneado" },
  "query.count": { en: "Queries", pt: "Queries" },
  "query.avg": { en: "Avg per query", pt: "Média por query" },
  "query.biggest": { en: "Largest single query", pt: "Maior query única" },
  "query.byUser": { en: "By user", pt: "Por usuário" },
  "query.byApp": { en: "By app", pt: "Por app" },
  "query.byDashboard": { en: "By dashboard", pt: "Por dashboard" },
  "query.dashboard": { en: "Dashboard", pt: "Dashboard" },
  "query.viewers": { en: "Viewers", pt: "Usuários" },
  "query.dash.note": {
    en: "Dashboards are the usual driver of query spend: every tile re-runs its query on open and on auto-refresh, multiplied by every person with it open. The id links straight to the dashboard — narrow the tile's timeframe or add an early filter there.",
    pt: "Dashboards costumam dominar o gasto de query: cada tile re-executa sua query ao abrir e a cada auto-refresh, multiplicado por cada pessoa com ele aberto. O id abre direto o dashboard — reduza o timeframe do tile ou adicione filter cedo por lá.",
  },
  "query.dash.none": { en: "No dashboard-driven queries in this period.", pt: "Nenhuma query vinda de dashboard neste período." },
  "query.ai": { en: "AI-generated", pt: "Gerado por IA" },
  "query.user": { en: "User", pt: "Usuário" },
  "query.app": { en: "App", pt: "App" },
  "query.cost": { en: "Cost", pt: "Custo" },
  "query.share": { en: "% of query cost", pt: "% do custo de query" },

  // ── Query Cost — repeated-query waste ──────────────────────────────────────
  "query.waste.title": { en: "Recoverable: identical queries re-run mechanically", pt: "Recuperável: queries idênticas re-executadas mecanicamente" },
  "query.waste.body": {
    en: "These queries repeat with a byte-identical scan. A person writing DQL never reproduces a byte count to the digit — this is an auto-refreshing dashboard tile or an automation loop re-running one costly query. Only the repeats beyond the first are counted below: that spend bought no new data.",
    pt: "Estas queries se repetem com scan idêntico byte a byte. Quem escreve DQL na mão nunca reproduz a contagem exata de bytes — isso é tile de dashboard com auto-refresh ou loop de automação re-executando uma query cara. Abaixo contamos só as repetições além da primeira: esse gasto não trouxe nenhum dado novo.",
  },
  "query.waste.kpi": { en: "Wasted on repeats", pt: "Desperdiçado em repetição" },
  "query.waste.fix": {
    en: "Fix: open the dashboard or workflow behind the app below, narrow the tile's timeframe, add a filter early in the DQL, or lower the auto-refresh interval.",
    pt: "Correção: abra o dashboard ou workflow por trás do app abaixo, reduza o timeframe do tile, adicione filter cedo no DQL, ou aumente o intervalo de auto-refresh.",
  },
  "query.waste.repeats": { en: "Repeats", pt: "Repetições" },
  "query.waste.each": { en: "Each", pt: "Cada" },
  "query.waste.wasted": { en: "Wasted", pt: "Desperdiçado" },
  "query.waste.window": { en: "Window", pt: "Janela" },
  "query.waste.none": { en: "No mechanically repeated queries detected in this period.", pt: "Nenhuma query repetida mecanicamente detectada neste período." },
  "query.waste.topNote": {
    en: "The table lists the 25 worst offenders; the total above covers every repeat group in the period.",
    pt: "A tabela lista os 25 piores ofensores; o total acima cobre todos os grupos de repetição do período.",
  },
  "query.official": { en: "Official (Account Mgmt)", pt: "Oficial (Account Mgmt)" },
  "query.recon.match": { en: "matches Account Management", pt: "bate com o Account Management" },
  "query.recon.off": { en: "vs official", pt: "vs oficial" },
  "query.empty": { en: "No query billing events in this period.", pt: "Nenhum evento de billing de query neste período." },
  "query.privacy": {
    en: "Attribution comes from the billing usage events themselves and is visible to anyone with billing access — treat it as a cost signal for fixing queries, not as individual performance monitoring.",
    pt: "A atribuição vem dos próprios eventos de billing e é visível a quem tem acesso de billing — trate como sinal de custo para corrigir queries, não como monitoramento individual de desempenho.",
  },

  // ── Per-tab capability cost panel ──────────────────────────────────────────
  "costpanel.title": { en: "Where the money goes", pt: "Para onde vai o dinheiro" },
  "costpanel.subtitle": {
    en: "Estimated cost per capability in the selected window, with the change vs the previous equal period. Click a card for the trend, interval-by-interval comparison and what drives that cost.",
    pt: "Custo estimado por capability na janela selecionada, com a variação vs o período anterior de mesmo tamanho. Clique em um card para ver a tendência, a comparação intervalo a intervalo e o que puxa esse custo.",
  },
  "costpanel.groupTotal": { en: "Total (this view)", pt: "Total (desta visão)" },
  "costpanel.windowAligned": {
    en: "Window: billing period ({from} → today), same basis as Account Management — the timeframe selector does not affect cost figures.",
    pt: "Janela: período de faturamento ({from} → hoje), mesma base do Account Management — o seletor de tempo não afeta os valores de custo.",
  },
  "costpanel.windowFallback": {
    en: "Window: last 30 days, same basis as Account Management's default view — the timeframe selector does not affect cost figures.",
    pt: "Janela: últimos 30 dias, mesma base da visão padrão do Account Management — o seletor de tempo não afeta os valores de custo.",
  },
  "costpanel.ofGroup": { en: "of this view", pt: "desta visão" },

  // ── Capability detail sheet ────────────────────────────────────────────────
  "capsheet.close": { en: "Close", pt: "Fechar" },
  "capsheet.costWindow": { en: "Cost (selected window)", pt: "Custo (janela selecionada)" },
  "capsheet.quantity": { en: "Billed quantity", pt: "Quantidade cobrada" },
  "capsheet.price": { en: "Rate card price", pt: "Preço do rate card" },
  "capsheet.costOverTime": { en: "Cost over time", pt: "Custo ao longo do tempo" },
  "capsheet.qtyOverTime": { en: "Billed quantity over time", pt: "Quantidade cobrada ao longo do tempo" },
  "capsheet.binTable": { en: "Per-interval comparison", pt: "Comparação por intervalo" },
  "capsheet.note": {
    en: "Values are Grail consumption × your rate card — an estimate for attribution, not an invoice. The previous-period delta compares two windows of identical length ending now and at the start of the current window.",
    pt: "Os valores são consumo do Grail × seu rate card — uma estimativa para atribuição, não uma fatura. O delta de período compara duas janelas de mesmo tamanho: a atual e a imediatamente anterior.",
  },
  "capsheet.colInterval": { en: "Interval", pt: "Intervalo" },
  "capsheet.colCost": { en: "Cost", pt: "Custo" },
  "capsheet.colQty": { en: "Quantity", pt: "Quantidade" },
  "capsheet.colDelta": { en: "Δ vs previous interval", pt: "Δ vs intervalo anterior" },

  // ── Projection info overlay ────────────────────────────────────────────────
  "info.projection.titleMonthly": {
    en: "How the monthly projection is calculated",
    pt: "Como a projeção mensal é calculada",
  },
  "info.projection.titleAnnual": {
    en: "How the annual projection is calculated",
    pt: "Como a projeção anual é calculada",
  },
  "info.projection.monthlyP1": {
    en: "The Monthly projection is your current run-rate: the real consumption cost over the last 30 days, normalized to a calendar month (730 hours).",
    pt: "A Monthly projection é o seu run-rate atual: o custo real de consumo nos últimos 30 dias, normalizado para um mês (730 horas).",
  },
  "info.projection.annualP1": {
    en: "The Annual projection is that monthly run-rate × 12 — your yearly spend if consumption stays at the level of the last 30 days.",
    pt: "A Annual projection é esse run-rate mensal × 12 — o gasto anual se o consumo se mantiver no nível dos últimos 30 dias.",
  },
  "info.projection.p2": {
    en: "It is a forward-looking estimate of spend if consumption stays at the recent level. Because it uses a fixed 30-day basis, it does not change when you switch the timeframe selector — only “Cost (last …)” reflects the selected window.",
    pt: "É uma estimativa futura de gasto se o consumo se mantiver no nível recente. Como usa uma base fixa de 30 dias, ela não muda quando você troca o timeframe — apenas “Cost (last …)” reflete a janela selecionada.",
  },
  "info.projection.p3": {
    en: "Estimate derived from Grail consumption × your account rate card — not a Dynatrace quote.",
    pt: "Estimativa derivada do consumo no Grail × o rate card da sua conta — não é uma cotação do Dynatrace.",
  },

  // ── Official cost info overlay ─────────────────────────────────────────────
  "info.official.title": {
    en: "What “Dynatrace Official Cost” means",
    pt: "O que é o “Dynatrace Official Cost”",
  },
  "info.official.p1": {
    en: "This is the authoritative cost Dynatrace itself computes and bills for your subscription, read directly from the Platform Subscription API (in {currency}).",
    pt: "É o custo autoritativo que o próprio Dynatrace calcula e fatura pela sua subscription, lido diretamente da Platform Subscription API (em {currency}).",
  },
  "info.official.p2": {
    en: "It covers Dynatrace’s own billing period{period}, which is not the timeframe you selected above. So it is not directly comparable to “Cost (last …)”, which only reflects the window you are viewing — compare them on the same number of days.",
    pt: "Ele cobre o período de faturamento do próprio Dynatrace{period}, que não é o timeframe que você selecionou acima. Por isso não é diretamente comparável ao “Cost (last …)”, que reflete apenas a janela que você está vendo — compare os dois na mesma quantidade de dias.",
  },
  "info.official.p3": {
    en: "Use this as the source of truth for what Dynatrace charges. The per-capability cards below break that spend down by capability, host and namespace — granularity the billing API does not expose — and their quantities were validated against Dynatrace’s own metering.",
    pt: "Use isto como fonte da verdade para o que o Dynatrace cobra. Os cards por capability abaixo detalham esse gasto por capability, host e namespace — granularidade que a API de faturamento não expõe — e suas quantidades foram validadas contra o próprio metering do Dynatrace.",
  },

  // ── KPI information overlays (per-capability ingest / consumption) ──────────
  // Observability — Logs
  "kpi.logRecords.title": { en: "Log Records", pt: "Log Records" },
  "kpi.logRecords.body": {
    en: "Number of log records ingested in the window. Logs are billed by ingested volume (GiB) under “Log Management & Analytics – Ingest & Process”, not by record count — see Log Ingest Volume for the billed amount.",
    pt: "Quantidade de registros de log ingeridos na janela. Logs são cobrados por volume ingerido (GiB) em “Log Management & Analytics – Ingest & Process”, não por número de registros — veja o Log Ingest Volume para o valor cobrado.",
  },
  "kpi.logIngestVolume.title": { en: "Log Ingest Volume", pt: "Log Ingest Volume" },
  "kpi.logIngestVolume.body": {
    en: "Billed log ingest volume (GiB). This is the quantity that “Log Management & Analytics – Ingest & Process” is priced on (price per GiB on your rate card).",
    pt: "Volume de ingestão de logs cobrado (GiB). É sobre esta quantidade que o “Log Management & Analytics – Ingest & Process” é precificado (preço por GiB no seu rate card).",
  },
  "kpi.logBillingCost.title": { en: "Log Billing Cost", pt: "Custo de Billing de Logs" },
  "kpi.logBillingCost.body": {
    en: "Combined log cost in the window: ingest (GiB) + query (GiB scanned) + retain (GiB-days), each priced with your account rate card.",
    pt: "Custo total de logs na janela: ingest (GiB) + query (GiB varridos) + retain (GiB-dias), cada um precificado com o rate card da sua conta.",
  },
  // Observability — Traces
  "kpi.spansIngested.title": { en: "Spans Ingested", pt: "Spans Ingested" },
  "kpi.spansIngested.body": {
    en: "Number of trace spans ingested. Tracing is billed by ingested volume (GiB) under “Traces – Ingest & Process”, not by span count.",
    pt: "Quantidade de spans de trace ingeridos. Tracing é cobrado por volume ingerido (GiB) em “Traces – Ingest & Process”, não por número de spans.",
  },
  "kpi.traceQueryVolume.title": { en: "Trace Query Volume", pt: "Trace Query Volume" },
  "kpi.traceQueryVolume.body": {
    en: "Volume of trace data scanned by queries (GiB), billed under “Traces – Query” (price per GiB scanned).",
    pt: "Volume de dados de trace varridos por consultas (GiB), cobrado em “Traces – Query” (preço por GiB varrido).",
  },
  "kpi.traceBillingCost.title": { en: "Trace Billing Cost", pt: "Custo de Billing de Traces" },
  "kpi.traceBillingCost.body": {
    en: "Combined tracing cost: ingest (GiB) + query (GiB scanned), priced with your account rate card.",
    pt: "Custo total de tracing: ingest (GiB) + query (GiB varridos), precificado com o rate card da sua conta.",
  },
  // Observability — Events
  "kpi.events.title": { en: "Events", pt: "Events" },
  "kpi.events.body": {
    en: "Number of events ingested in the window. Billed by ingested volume under “Events – Ingest & Process”.",
    pt: "Quantidade de eventos ingeridos na janela. Cobrado por volume ingerido em “Events – Ingest & Process”.",
  },
  "kpi.eventsBillingCost.title": { en: "Events Billing Cost", pt: "Custo de Billing de Events" },
  "kpi.eventsBillingCost.body": {
    en: "Combined events cost: ingest + query + retain, priced with your account rate card.",
    pt: "Custo total de eventos: ingest + query + retain, precificado com o rate card da sua conta.",
  },
  "kpi.businessEvents.title": { en: "Business Events", pt: "Business Events" },
  "kpi.businessEvents.body": {
    en: "Number of business events (bizevents) ingested in the window.",
    pt: "Quantidade de business events (bizevents) ingeridos na janela.",
  },
  // Applications
  "kpi.rumCost.title": { en: "RUM Cost", pt: "Custo de RUM" },
  "kpi.rumCost.body": {
    en: "Real User Monitoring cost — billed per user session under “Real User Monitoring”.",
    pt: "Custo de Real User Monitoring — cobrado por sessão de usuário em “Real User Monitoring”.",
  },
  "kpi.syntheticCost.title": { en: "Synthetic Cost", pt: "Custo de Synthetic" },
  "kpi.syntheticCost.body": {
    en: "Synthetic monitoring cost — billed per synthetic action (Browser Monitor / Clickpath).",
    pt: "Custo de monitoramento sintético — cobrado por ação sintética (Browser Monitor / Clickpath).",
  },
  "kpi.appEngineCost.title": { en: "AppEngine Cost", pt: "Custo de AppEngine" },
  "kpi.appEngineCost.body": {
    en: "AppEngine Functions cost — billed per function invocation.",
    pt: "Custo de AppEngine Functions — cobrado por invocação de função.",
  },
  // Infrastructure
  "kpi.totalHosts.title": { en: "Total Monitored Hosts", pt: "Total de Hosts Monitorados" },
  "kpi.totalHosts.body": {
    en: "Hosts monitored by OneAgent (Full-Stack + Infrastructure modes).",
    pt: "Hosts monitorados pelo OneAgent (modos Full-Stack + Infrastructure).",
  },
  "kpi.fullStackHosts.title": { en: "Full Stack Monitoring", pt: "Full Stack Monitoring" },
  "kpi.fullStackHosts.body": {
    en: "Hosts with Full-Stack monitoring — billed per memory-gibibyte-hour under “Full-Stack Monitoring”.",
    pt: "Hosts com monitoramento Full-Stack — cobrados por memory-gibibyte-hour em “Full-Stack Monitoring”.",
  },
  "kpi.infraHosts.title": { en: "Infrastructure Monitoring", pt: "Infrastructure Monitoring" },
  "kpi.infraHosts.body": {
    en: "Hosts with Infrastructure-only monitoring — billed per host-hour under “Infrastructure Monitoring”.",
    pt: "Hosts com monitoramento apenas de Infraestrutura — cobrados por host-hour em “Infrastructure Monitoring”.",
  },
  "kpi.fleetCpu.title": { en: "Fleet Avg CPU", pt: "CPU Média da Frota" },
  "kpi.fleetCpu.body": {
    en: "Average CPU utilization across hosts reporting in the window. An efficiency signal (rightsizing) — it is not billed.",
    pt: "Utilização média de CPU entre os hosts que reportaram na janela. Indicador de eficiência (rightsizing) — não é cobrado.",
  },
  "kpi.hostLicenseCost.title": { en: "Host License Cost", pt: "Custo de Licença de Hosts" },
  "kpi.hostLicenseCost.body": {
    en: "Host monitoring license cost: Full-Stack (GiB-hours) + Infrastructure (host-hours), priced with your rate card.",
    pt: "Custo de licença de monitoramento de hosts: Full-Stack (GiB-hours) + Infrastructure (host-hours), precificado com o seu rate card.",
  },
  "kpi.virtualMachines.title": { en: "Virtual Machines", pt: "Máquinas Virtuais" },
  "kpi.virtualMachines.body": {
    en: "Hypervisor-managed virtual machines detected in the environment.",
    pt: "Máquinas virtuais gerenciadas por hypervisor detectadas no ambiente.",
  },
  "kpi.k8sClusters.title": { en: "Kubernetes Clusters", pt: "Clusters Kubernetes" },
  "kpi.k8sClusters.body": {
    en: "Monitored Kubernetes clusters. Cluster nodes are billed as Full-Stack hosts.",
    pt: "Clusters Kubernetes monitorados. Os nodes do cluster são cobrados como hosts Full-Stack.",
  },
  "kpi.k8sNodes.title": { en: "Nodes", pt: "Nodes" },
  "kpi.k8sNodes.body": {
    en: "Cluster nodes. Each node is a host billed under “Full-Stack Monitoring” (memory-GiB-hours).",
    pt: "Nodes do cluster. Cada node é um host cobrado em “Full-Stack Monitoring” (memory-GiB-hours).",
  },
  "kpi.k8sPods.title": { en: "Pods", pt: "Pods" },
  "kpi.k8sPods.body": {
    en: "Running pods. Pods on Full-Stack nodes are already covered; only pods outside Full-Stack accrue pod-hours under “Kubernetes Platform Monitoring”.",
    pt: "Pods em execução. Pods em nodes Full-Stack já estão cobertos; apenas pods fora de Full-Stack geram pod-hours em “Kubernetes Platform Monitoring”.",
  },
  "kpi.k8sWorkloads.title": { en: "Workloads", pt: "Workloads" },
  "kpi.k8sWorkloads.body": {
    en: "Workloads (deployments, statefulsets, etc.). Not billed directly — covered by their nodes’ Full-Stack license.",
    pt: "Workloads (deployments, statefulsets, etc.). Não são cobrados diretamente — cobertos pela licença Full-Stack dos seus nodes.",
  },
  "kpi.k8sNamespaces.title": { en: "Namespaces", pt: "Namespaces" },
  "kpi.k8sNamespaces.body": {
    en: "Kubernetes namespaces. Not billed directly; used here to attribute node cost by pod share.",
    pt: "Namespaces do Kubernetes. Não são cobrados diretamente; usados aqui para atribuir o custo dos nodes pela fração de pods.",
  },
  "kpi.nodeLicenseCost.title": { en: "Node License Cost", pt: "Custo de Licença dos Nodes" },
  "kpi.nodeLicenseCost.body": {
    en: "This is the Full-Stack Monitoring SKU applied to the EC2/VM hosts that back Kubernetes cluster nodes — cost = billed_gibibyte_hours × Full-Stack rate. It is a SEPARATE line from the Kubernetes Platform Monitoring SKU shown on the Billing tab (that one prices pod-hours × K8s Platform rate, a few reais/dollars). Both appear on the Dynatrace invoice and are additive; there is no double-billing — one covers the node's host license, the other the K8s data-plane data collection.",
    pt: "Este é o SKU Full-Stack Monitoring aplicado aos hosts EC2/VM que sustentam os nodes do cluster Kubernetes — custo = billed_gibibyte_hours × rate Full-Stack. É uma linha SEPARADA do SKU Kubernetes Platform Monitoring mostrado na aba Billing (aquele precifica pod-hours × rate K8s Platform, poucos reais/dólares). Os dois aparecem na fatura do Dynatrace e se somam; não há dupla cobrança — um cobre a licença do host node, o outro a coleta de dados do data-plane K8s.",
  },
  // Cloud tab — page subtitle
  "cloud.subtitle": {
    en: "Cloud provider footprint and managed services monitored by Dynatrace. Host and Kubernetes license cost is in the Hosts and Kubernetes sections above.",
    pt: "Footprint dos provedores de cloud e serviços gerenciados monitorados pelo Dynatrace. Custo de licença de host e Kubernetes vive na aba Infrastructure & K8s.",
  },
  // Cloud integration section (legacy — kept for compat with any other consumer)
  "cloud.integrationTitle": { en: "Cloud Integration Consumption & Cost", pt: "Consumo e Custo da Integração de Cloud" },
  "cloud.serviceMetricTitle": { en: "Cloud Service Metric Consumption (DDU) by service", pt: "Consumo de Métricas de Serviços de Cloud (DDU) por serviço" },
  "cloud.costNote": {
    en: "This section covers the direct cloud integration (AWS CloudWatch / Azure Monitor / Google Cloud). Connected cloud services (RDS, Lambda, S3, etc.) carry no OneAgent and are billed by the metric data points they ingest — there is no per-service billing SKU. Cloud VMs/hosts that run OneAgent (EC2 / Azure VM / GCE) are NOT shown here to avoid double counting: their Full-Stack / Infrastructure cost is in the Hosts section.",
    pt: "Esta aba cobre a integração direta de cloud (AWS CloudWatch / Azure Monitor / Google Cloud). Os serviços de cloud conectados (RDS, Lambda, S3, etc.) não têm OneAgent e são cobrados pelos data points de métrica que ingerem — não existe SKU de billing por serviço. VMs/hosts de cloud que rodam OneAgent (EC2 / Azure VM / GCE) NÃO aparecem aqui para evitar dupla contagem: o custo Full-Stack / Infrastructure deles está na aba Infrastructure & K8s.",
  },
  // Cloud metrics (DPS billing) section — new
  "cloud.metricsTitle": {
    en: "Cloud metrics — billed as “Metrics - Ingest & Process”",
    pt: "Métricas de cloud — cobradas como “Metrics - Ingest & Process”",
  },
  "cloud.metricsNote": {
    en: "In DPS-priced tenants, cloud-service metric consumption (CloudWatch, Azure Monitor, Google Cloud) is billed via “Metrics - Ingest & Process” (data_points) — not via DDU. This aggregate is the direct cost signal for the integration; per-cloud-service attribution requires integration-side dimensions that billing does not expose. Cloud host cost (OneAgent Full-Stack / Infrastructure) remains attributed in the Hosts section.",
    pt: "Em tenants DPS, o consumo de métricas dos serviços de cloud (CloudWatch, Azure Monitor, Google Cloud) é cobrado via “Metrics - Ingest & Process” (data_points) — não via DDU. Esse agregado é o sinal direto de custo da integração; atribuição por serviço de cloud requer dimensões da integração que o billing não expõe. O custo de host de cloud (OneAgent Full-Stack / Infrastructure) continua atribuído na aba Infrastructure & K8s.",
  },
  // Existing empty-state note (kept for compat) — shown when NO providers show inventory
  "cloud.noIntegration": {
    en: "No cloud integration is connected yet. Connect AWS CloudWatch, Azure Monitor or Google Cloud and the monitored services and their metric consumption will populate here automatically. Cloud host (OneAgent) cost stays in the Hosts section.",
    pt: "Nenhuma integração de cloud conectada ainda. Conecte AWS CloudWatch, Azure Monitor ou Google Cloud e os serviços monitorados e seu consumo de métricas vão popular aqui automaticamente. O custo de host de cloud (OneAgent) permanece na aba Infrastructure & K8s.",
  },
  // Root-level empty state (shown at top of Cloud tab, above metrics section)
  "cloud.noIntegrationRoot": {
    en: "No cloud provider integration is currently active in this environment. Connect AWS (CloudWatch / metric streams), Azure Monitor or Google Cloud, or deploy OneAgent on cloud hosts, and their instances, services and consumption will populate automatically.",
    pt: "Nenhuma integração de provedor de cloud está ativa neste ambiente. Conecte AWS (CloudWatch / metric streams), Azure Monitor ou Google Cloud, ou instale OneAgent em hosts de cloud, e as instâncias, serviços e consumo aparecerão automaticamente.",
  },
  // ── Cloud service drill-down sheet ────────────────────────────────────────
  "cloud.sheet.entities": { en: "Entities", pt: "Entidades" },
  "cloud.sheet.close":    { en: "Close",    pt: "Fechar"    },
  "cloud.sheet.empty": {
    en: "No entities for this service in the current tenant.",
    pt: "Sem entidades para este serviço no tenant atual.",
  },
  "cloud.sheet.errorLoading": {
    en: "Could not load entities for this service.",
    pt: "Não foi possível carregar as entidades deste serviço.",
  },
  "cloud.sheet.noteHostBacked": {
    en: "Hosts backed by OneAgent (EC2 / Azure VM / GCE), priced by their per-host billing (Full-Stack GiB-hours or Infrastructure host-hours × rate card). This is the SAME cost already attributed in the Hosts section, shown here per cloud service — it is not an additional charge, so do not add the two together.",
    pt: "Hosts com OneAgent (EC2 / Azure VM / GCE), precificados pelo billing por host (Full-Stack GiB-horas ou Infrastructure host-horas × rate card). Este é o MESMO custo já atribuído na aba Infrastructure & K8s, exibido aqui por serviço de cloud — não é uma cobrança adicional, portanto não some os dois.",
  },
  "cloud.sheet.noteManaged": {
    en: "Managed service monitored via the cloud provider integration (CloudWatch / Azure Monitor / Google Cloud). There is no per-service billing SKU: metric consumption is billed as “Metrics - Ingest & Process” aggregate — see the Cloud metrics section above for the total.",
    pt: "Serviço gerenciado monitorado pela integração do provedor (CloudWatch / Azure Monitor / Google Cloud). Não existe SKU de billing por serviço: o consumo de métricas é cobrado como agregado “Metrics - Ingest & Process” — veja a seção de Cloud metrics acima para o total.",
  },
  "cloud.sheet.totalCost":  { en: "Total (window)",  pt: "Total (janela)"    },
  "cloud.sheet.entityOne":  { en: "entity",          pt: "entidade"          },
  "cloud.sheet.entityMany": { en: "entities",        pt: "entidades"         },
  "cloud.sheet.rateMissing": {
    en: "Full-Stack or Infrastructure rate is missing from the rate card — per-host cost cannot be computed for this service.",
    pt: "Rate de Full-Stack ou Infrastructure ausente no rate card — o custo por host não pode ser calculado para este serviço.",
  },
  "cloud.sheet.zeroBilling": {
    en: "Hosts are present but the window has no BILLING_USAGE_EVENT contributions — either the timeframe is too short for a snapshot to have arrived, or these hosts are not on a billed monitoring mode (Full-Stack / Infrastructure / Foundation & Discovery / Runtime Vulnerability / Kubernetes Platform).",
    pt: "Hosts existem mas a janela não tem eventos BILLING_USAGE_EVENT contribuindo — ou o timeframe é curto demais para ter um snapshot, ou estes hosts não estão em um modo de monitoramento cobrado (Full-Stack / Infrastructure / Foundation & Discovery / Runtime Vulnerability / Kubernetes Platform).",
  },

  // ── Billing tab — bottom safeguard + app-cost callout ─────────────────────
  "billing.disclaimerTitle": {
    en: "About these figures",
    pt: "Sobre estes valores",
  },
  "billing.disclaimer": {
    en: "The cost shown on this tab is reconstructed from Dynatrace's own metering (BILLING_USAGE_EVENT) × your contract rate card to give per-capability, per-host, per-namespace and per-offender granularity the billing API does not expose. Differences of about 1%/day against the Dynatrace Official Cost are expected: the time windows are not identical (the official value covers Dynatrace's billing period, not the timeframe selected here) and metering aggregates in snapshots. This app is an analysis and attribution tool — it does not replace the official invoice. For financial decisions, always cross-check with Dynatrace Cost Management.",
    pt: "O custo mostrado nesta aba é reconstruído a partir do metering do Dynatrace (BILLING_USAGE_EVENT) × o rate card do contrato para dar granularidade por capability, host, namespace e ofensor que a API de faturamento não expõe. Divergências de ~1%/dia em relação ao Dynatrace Official Cost são esperadas: as janelas de tempo não são idênticas (o valor oficial cobre o período de faturamento do Dynatrace, não o timeframe selecionado aqui) e o metering agrega em snapshots. Este app é uma ferramenta de análise e atribuição — não substitui a fatura oficial. Para decisões financeiras, valide sempre contra o Cost Management do Dynatrace.",
  },
  "billing.appCostTitle": {
    en: "Cost Center — annual running cost",
    pt: "Cost Center — custo anual do app",
  },
  "billing.appCostNote": {
    en: "Rough estimate: ~5 GiB scanned per full user session (after v1.51.0 — logs/events counts moved to BILLING_USAGE_EVENT, top-offender window narrowed to 6h, session cache 10 min), priced with Log Management & Analytics – Query. Real cost varies with tenant data volume and usage frequency.",
    pt: "Estimativa aproximada: ~5 GiB escaneados por sessão completa (após v1.51.0 — contagens de logs/events migradas para BILLING_USAGE_EVENT, janela de top-offenders reduzida para 6h, session cache de 10 min), precificados com Log Management & Analytics – Query. O custo real varia com o volume de dados do tenant e a frequência de uso.",
  },
  "billing.appCostSingle": { en: "single user, daily use",       pt: "um usuário, uso diário"    },
  "billing.appCostTeam":   { en: "team of 10 users, daily use",   pt: "time de 10 usuários, uso diário" },
  "billing.appCostPerYear": { en: "/ year",                        pt: "/ ano"                   },
  "billing.appCostSourceAccount": {
    en: "Priced with your account rate card — reflects your real contract prices.",
    pt: "Precificado com o rate card da sua conta — reflete os preços reais do contrato.",
  },
  "billing.appCostSourceDefault": {
    en: "Priced with the default rate card (list price). Configure your account rate card at the top of this tab to see the real contract number.",
    pt: "Precificado com o rate card padrão (list price). Configure o rate card da sua conta no topo desta aba para ver o número real do contrato.",
  },
  // Cloud
  "kpi.totalCloudInstances.title": { en: "Total Cloud Instances", pt: "Total de Instâncias Cloud" },
  "kpi.totalCloudInstances.body": {
    en: "Compute instances monitored across AWS, Azure and GCP. Cloud hosts are billed by their host monitoring mode (Full-Stack / Infrastructure).",
    pt: "Instâncias de compute monitoradas em AWS, Azure e GCP. Hosts de cloud são cobrados pelo modo de monitoramento (Full-Stack / Infrastructure).",
  },
  "kpi.awsInstances.title": { en: "AWS Instances", pt: "Instâncias AWS" },
  "kpi.awsInstances.body": {
    en: "Amazon EC2 instances monitored. Billing follows each host’s monitoring mode.",
    pt: "Instâncias Amazon EC2 monitoradas. A cobrança segue o modo de monitoramento de cada host.",
  },
  "kpi.azureVms.title": { en: "Azure VMs", pt: "VMs Azure" },
  "kpi.azureVms.body": {
    en: "Microsoft Azure virtual machines monitored. Billing follows each host’s monitoring mode.",
    pt: "Máquinas virtuais Microsoft Azure monitoradas. A cobrança segue o modo de monitoramento de cada host.",
  },
  "kpi.gcpInstances.title": { en: "GCP Instances", pt: "Instâncias GCP" },
  "kpi.gcpInstances.body": {
    en: "Google Cloud compute instances monitored. Billing follows each host’s monitoring mode.",
    pt: "Instâncias de compute do Google Cloud monitoradas. A cobrança segue o modo de monitoramento de cada host.",
  },
  // Overview (rates)
  "kpi.logRecordsPerHour.title": { en: "Log Records / Hour", pt: "Log Records / Hora" },
  "kpi.logRecordsPerHour.body": {
    en: "Average log records ingested per hour. Logs are billed by ingested volume (GiB), not record count.",
    pt: "Média de registros de log ingeridos por hora. Logs são cobrados por volume ingerido (GiB), não por número de registros.",
  },
  "kpi.spansPerHour.title": { en: "Trace Spans / Hour", pt: "Trace Spans / Hora" },
  "kpi.spansPerHour.body": {
    en: "Average trace spans ingested per hour. Tracing is billed by ingested volume (GiB).",
    pt: "Média de spans de trace ingeridos por hora. Tracing é cobrado por volume ingerido (GiB).",
  },
  "kpi.eventsPerHour.title": { en: "Events / Hour", pt: "Events / Hora" },
  "kpi.eventsPerHour.body": {
    en: "Average events ingested per hour. Billed by ingested volume.",
    pt: "Média de eventos ingeridos por hora. Cobrado por volume ingerido.",
  },
  "kpi.bizPerHour.title": { en: "Business Events / Hour", pt: "Business Events / Hora" },
  "kpi.bizPerHour.body": {
    en: "Average business events (bizevents) ingested per hour.",
    pt: "Média de business events (bizevents) ingeridos por hora.",
  },
  "kpi.monitoredHosts.title": { en: "Monitored Hosts", pt: "Hosts Monitorados" },
  "kpi.monitoredHosts.body": {
    en: "Hosts monitored by OneAgent. Billed per host by monitoring mode (Full-Stack / Infrastructure).",
    pt: "Hosts monitorados pelo OneAgent. Cobrados por host conforme o modo (Full-Stack / Infrastructure).",
  },
  "kpi.monitoredServices.title": { en: "Monitored Services", pt: "Serviços Monitorados" },
  "kpi.monitoredServices.body": {
    en: "Detected services. Services are not billed directly — their underlying hosts and tracing volume are.",
    pt: "Serviços detectados. Serviços não são cobrados diretamente — o que é cobrado são os hosts subjacentes e o volume de tracing.",
  },
  // ── Cost Cockpit (landing view) ───────────────────────────────────────────
  "cockpit.title": { en: "Cost Cockpit", pt: "Cockpit de Custos" },
  "cockpit.subtitle": {
    en: "How much you spend, what changed, and exactly where the money goes — in one screen.",
    pt: "Quanto você gasta, o que mudou e para onde exatamente vai o dinheiro — em uma tela.",
  },
  "cockpit.rateSource.account": { en: "● Account rate card", pt: "● Rate card da conta" },
  "cockpit.rateSource.default": { en: "● Default list prices", pt: "● Preços de lista padrão" },
  "cockpit.rateSource.info": {
    en: "Prices used to turn consumption into money. Configure the account rate card on the Billing tab to use your contract prices.",
    pt: "Preços usados para transformar consumo em dinheiro. Configure o rate card da conta na aba Billing para usar os preços do contrato.",
  },
  "cockpit.error": { en: "Could not load billing data", pt: "Não foi possível carregar os dados de billing" },
  "cockpit.loading": { en: "Loading…", pt: "Carregando…" },
  "cockpit.showAll": { en: "Show all {n}", pt: "Ver todos ({n})" },
  "cockpit.showLess": { en: "Show less", pt: "Ver menos" },
  "cockpit.footer": {
    en: "Source: Dynatrace billing usage events (dt.system.events) × rate card; official Subscription API values replace estimates when the account rate card is configured. The cockpit runs 4 queries (~0 GB scanned), shared with the Billing tab.",
    pt: "Fonte: billing usage events do Dynatrace (dt.system.events) × rate card; valores oficiais da Subscription API substituem as estimativas quando o rate card da conta está configurado. O cockpit roda 4 consultas (~0 GB escaneados), compartilhadas com a aba Billing.",
  },

  "cockpit.domain.data": { en: "Observability data", pt: "Dados de observabilidade" },
  "cockpit.domain.infra": { en: "Hosts & apps", pt: "Hosts e aplicações" },
  "cockpit.domain.dem": { en: "Digital experience", pt: "Experiência digital" },
  "cockpit.domain.platform": { en: "Platform & automation", pt: "Plataforma e automação" },
  "cockpit.domain.other": { en: "Other", pt: "Outros" },

  "cockpit.kpi.total": { en: "Total spend", pt: "Gasto total" },
  "cockpit.kpi.total.info": {
    en: "Sum of every billed capability in the billing window (same window and values as the Billing tab).",
    pt: "Soma de todas as capabilities cobradas na janela de faturamento (mesma janela e valores da aba Billing).",
  },
  "cockpit.kpi.total.subAligned": { en: "Billing period since {from}", pt: "Período de faturamento desde {from}" },
  "cockpit.kpi.total.sub30": { en: "Last 30 days", pt: "Últimos 30 dias" },
  "cockpit.kpi.trend": { en: "Trend vs previous 30d", pt: "Tendência vs 30d anteriores" },
  "cockpit.kpi.trend.info": {
    en: "Last 30 days compared with the 30 days before. Up = spending more.",
    pt: "Últimos 30 dias comparados com os 30 dias anteriores. Para cima = gastando mais.",
  },
  "cockpit.kpi.trend.sub": { en: "{cur} now · {prev} before", pt: "{cur} agora · {prev} antes" },
  "cockpit.kpi.forecast": { en: "Monthly forecast", pt: "Projeção mensal" },
  "cockpit.kpi.forecast.info": {
    en: "Last 30 days normalized to a month (730h) — same basis as the Billing tab. The run-rate below uses only the last 7 complete days, so it reacts faster.",
    pt: "Últimos 30 dias normalizados para um mês (730h) — mesma base da aba Billing. O run-rate abaixo usa só os últimos 7 dias completos, por isso reage mais rápido.",
  },
  "cockpit.kpi.forecast.sub": { en: "7-day run-rate: {rr}/month", pt: "Run-rate 7 dias: {rr}/mês" },
  "cockpit.kpi.top": { en: "Biggest cost driver", pt: "Maior gerador de custo" },
  "cockpit.kpi.top.info": {
    en: "Share of the total taken by the single most expensive capability.",
    pt: "Fatia do total consumida pela capability mais cara.",
  },
  "cockpit.kpi.signals": { en: "Signals", pt: "Sinalizações" },
  "cockpit.kpi.signals.crit": { en: "critical", pt: "críticas" },
  "cockpit.kpi.signals.warn": { en: "attention", pt: "atenção" },
  "cockpit.kpi.signals.sub": { en: "Click to see what changed", pt: "Clique para ver o que mudou" },

  "cockpit.signals.title": { en: "What needs attention", pt: "O que precisa de atenção" },
  "cockpit.signals.subtitle": {
    en: "Automatic findings: growth vs previous 30 days, new charges, daily spikes and concentration.",
    pt: "Achados automáticos: crescimento vs 30 dias anteriores, novas cobranças, picos diários e concentração.",
  },
  "cockpit.signals.none": { en: "No relevant changes — spending is stable.", pt: "Nenhuma mudança relevante — o gasto está estável." },
  "cockpit.signals.open": { en: "Open details", pt: "Ver detalhes" },
  "cockpit.sev.all": { en: "All", pt: "Todos" },
  "cockpit.sev.critical": { en: "Critical", pt: "Crítico" },
  "cockpit.sev.warning": { en: "Attention", pt: "Atenção" },
  "cockpit.sev.info": { en: "Info", pt: "Info" },
  "cockpit.sev.positive": { en: "Savings", pt: "Economia" },

  "cockpit.sig.envGrowth.title": { en: "Total spend up {pct}", pt: "Gasto total subiu {pct}" },
  "cockpit.sig.envGrowth.body": {
    en: "The environment costs {diff} more than in the previous 30 days. Look at the capabilities flagged below to find the source.",
    pt: "O ambiente custa {diff} a mais que nos 30 dias anteriores. Veja as capabilities sinalizadas abaixo para achar a origem.",
  },
  "cockpit.sig.envDrop.title": { en: "Total spend down {pct}", pt: "Gasto total caiu {pct}" },
  "cockpit.sig.envDrop.body": {
    en: "{diff} less than the previous 30 days. Confirm it is a real optimization and not data that stopped arriving.",
    pt: "{diff} a menos que nos 30 dias anteriores. Confirme que é otimização real e não dado que parou de chegar.",
  },
  "cockpit.sig.runRate.title": { en: "Spending is accelerating", pt: "O gasto está acelerando" },
  "cockpit.sig.runRate.body": {
    en: "At the pace of the last 7 days the month would cost {runRate}, above the {cost30} of the last 30 days.",
    pt: "No ritmo dos últimos 7 dias o mês custaria {runRate}, acima dos {cost30} dos últimos 30 dias.",
  },
  "cockpit.sig.new.title": { en: "New charge: {cap}", pt: "Nova cobrança: {cap}" },
  "cockpit.sig.new.body": {
    en: "Started billing in the last 30 days ({cost}). Check who enabled it and whether it was planned.",
    pt: "Começou a cobrar nos últimos 30 dias ({cost}). Verifique quem habilitou e se estava planejado.",
  },
  "cockpit.sig.growth.title": { en: "{cap} up {pct}", pt: "{cap} subiu {pct}" },
  "cockpit.sig.growth.body": {
    en: "{diff} more than in the previous 30 days. Open it to see on which days the increase happened.",
    pt: "{diff} a mais que nos 30 dias anteriores. Abra para ver em quais dias o aumento aconteceu.",
  },
  "cockpit.sig.drop.title": { en: "{cap} down {pct}", pt: "{cap} caiu {pct}" },
  "cockpit.sig.drop.body": { en: "Saving of {diff} vs the previous 30 days.", pt: "Economia de {diff} vs os 30 dias anteriores." },
  "cockpit.sig.concentration.title": { en: "{cap} is {share}% of the bill", pt: "{cap} é {share}% da conta" },
  "cockpit.sig.concentration.body": {
    en: "Most of the spend sits in one capability — this is where an optimization has the largest effect.",
    pt: "A maior parte do gasto está em uma capability — é onde uma otimização tem o maior efeito.",
  },
  "cockpit.sig.spike.title": { en: "Daily spike in {cap}", pt: "Pico diário em {cap}" },
  "cockpit.sig.spike.body": {
    en: "Yesterday cost {last}, {factor}× the usual day ({base}). Check for a new data source, a load test or a runaway query.",
    pt: "Ontem custou {last}, {factor}× um dia normal ({base}). Verifique nova fonte de dados, teste de carga ou consulta descontrolada.",
  },

  "cockpit.flow.title": { en: "Follow the money", pt: "Siga o dinheiro" },
  "cockpit.flow.subtitle": {
    en: "From the total bill, through each area, into each capability. Band width = cost; faster flow = growing cost. Hover to isolate, click to open.",
    pt: "Do total da conta, por área, até cada capability. Largura = custo; fluxo mais rápido = custo crescendo. Passe o mouse para isolar, clique para abrir.",
  },
  "cockpit.flow.total": { en: "Total", pt: "Total" },
  "cockpit.flow.others": { en: "Others", pt: "Demais" },
  "cockpit.flow.ofTotal": { en: "of total", pt: "do total" },
  "cockpit.flow.vs30": { en: "vs previous 30d", pt: "vs 30d anteriores" },
  "cockpit.flow.click": { en: "Click for details →", pt: "Clique para detalhes →" },

  "cockpit.rank.title": { en: "Capabilities by cost", pt: "Capabilities por custo" },
  "cockpit.rank.subtitle": {
    en: "Search, filter by area, show only flagged items, sort by cost or growth. Click a row for the full breakdown.",
    pt: "Pesquise, filtre por área, mostre só o que está sinalizado, ordene por custo ou crescimento. Clique na linha para o detalhamento.",
  },
  "cockpit.rank.filtered": { en: "{n} items · {total}", pt: "{n} itens · {total}" },
  "cockpit.rank.search": { en: "Search capability…", pt: "Buscar capability…" },
  "cockpit.rank.onlyAlerts": { en: "Only flagged", pt: "Só sinalizadas" },
  "cockpit.rank.sort": { en: "Sort:", pt: "Ordenar:" },
  "cockpit.rank.sort.cost": { en: "Cost", pt: "Custo" },
  "cockpit.rank.sort.growth": { en: "Growth", pt: "Crescimento" },
  "cockpit.rank.sort.name": { en: "Name", pt: "Nome" },
  "cockpit.rank.col.cap": { en: "Capability", pt: "Capability" },
  "cockpit.rank.col.trend": { en: "Daily trend", pt: "Tendência diária" },
  "cockpit.rank.col.share": { en: "Share", pt: "Participação" },
  "cockpit.rank.col.cost": { en: "Cost", pt: "Custo" },
  "cockpit.rank.col.delta": { en: "vs 30d", pt: "vs 30d" },
  "cockpit.rank.empty": { en: "Nothing matches these filters.", pt: "Nada corresponde a esses filtros." },
  "cockpit.rank.official": { en: "official value", pt: "valor oficial" },

} as const;

export type StringKey = keyof typeof STRINGS;
