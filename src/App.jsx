import { useState, useEffect } from "react";

// ─── UTILITIES ────────────────────────────────────────────────────────────────

const fmtL = (n) => {
  const num = parseFloat(n) || 0;
  if (num >= 10000000) return "₹" + (num / 10000000).toFixed(1) + "Cr";
  if (num >= 100000) return "₹" + (num / 100000).toFixed(1) + "L";
  return "₹" + Number(Math.round(num)).toLocaleString("en-IN");
};

const RISK_MAP = [
  ["zero", "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"],
  ["very low", "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"],
  ["low-medium", "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"],
  ["low", "bg-blue-500/20 text-blue-300 border border-blue-500/30"],
  ["moderate", "bg-yellow-500/20 text-yellow-300 border border-yellow-500/30"],
  ["medium-high", "bg-orange-500/20 text-orange-300 border border-orange-500/30"],
  ["medium", "bg-amber-500/20 text-amber-300 border border-amber-500/30"],
  ["high", "bg-red-500/20 text-red-300 border border-red-500/30"],
];

function riskCls(risk = "") {
  const r = risk.toLowerCase();
  const match = RISK_MAP.find(([k]) => r.includes(k));
  return match ? match[1] : "bg-gray-500/20 text-gray-300";
}

const Th = ({ children, right }) => (
  <th className={`px-3 py-2.5 text-xs font-semibold text-gray-400 uppercase tracking-wider bg-gray-900/80 whitespace-nowrap ${right ? "text-right" : "text-left"}`}>
    {children}
  </th>
);
const Td = ({ children, className = "" }) => (
  <td className={`px-3 py-2.5 text-xs text-gray-300 align-top ${className}`}>{children}</td>
);

// ─── API CALL ─────────────────────────────────────────────────────────────────

async function analyzeWealth(fd) {
  const corpus =
    [fd.savings, fd.cash, fd.fds, fd.mf, fd.stocks, fd.gold, fd.ppf, fd.realEstate, fd.other]
      .reduce((s, v) => s + (parseFloat(v) || 0), 0);

  // Derived situational flags — give the model explicit context to reason from, not just raw numbers
  const annualIncome = ((parseFloat(fd.fixedIncome)||0) + (parseFloat(fd.variableIncome)||0) * 0.7) * 12;
  const hasEquity = (parseFloat(fd.mf)||0) + (parseFloat(fd.stocks)||0) > 0;
  const hasPPF = (parseFloat(fd.ppf)||0) > 0;
  const cashIdle = parseFloat(fd.cash)||0;
  const fdRate = parseFloat(fd.fdRate)||0;
  const fdTotal = parseFloat(fd.fds)||0;
  const hasHealth = fd.healthIns && !fd.healthIns.includes("None");
  const hasTerm = fd.termIns === "Yes — own term policy";
  const hasDependents = fd.dependents && fd.dependents !== "None";
  const monthlySurplus = ((parseFloat(fd.fixedIncome)||0) + (parseFloat(fd.variableIncome)||0) * 0.7)
    - (parseFloat(fd.expenses)||0) - (parseFloat(fd.loans)||0) - (parseFloat(fd.rent)||0);

  const flags = [
    cashIdle > 50000 ? `CRITICAL: Rs${(cashIdle/100000).toFixed(1)}L cash completely idle, losing to inflation` : null,
    fdTotal > 0 && fdRate > 0 && fdRate < 7.5 ? `PROBLEM: FDs earning only ${fdRate}%, below best available 9%+` : null,
    fdTotal > 0 && !fdRate ? `UNKNOWN: FD rate not provided, likely underperforming` : null,
    fdTotal > 0 && fdRate >= 9 ? `GOOD: FDs already at ${fdRate}%, do not suggest switching FDs` : null,
    !hasHealth ? `CRITICAL: No health insurance at all` : `GOOD: Has health insurance, do not flag as missing`,
    hasDependents && !hasTerm ? `CRITICAL: Has dependents but no term life insurance` : (hasTerm ? `GOOD: Term insurance in place` : null),
    hasEquity ? `EXISTING: Already has equity (MF Rs${fd.mf||0} + stocks Rs${fd.stocks||0}). Suggest optimising/rebalancing, NOT opening fresh` : `MISSING: Zero equity, full corpus inflation-prone`,
    hasPPF ? `EXISTING: PPF account exists (Rs${fd.ppf||0}). Suggest topping up only, NOT opening new account` : `MISSING: No PPF, missing EEE compounding`,
    annualIncome < 1200000 ? `TAX: Income likely under Rs12L, effective 0% tax under new regime 87A` : `TAX: Income above Rs12L, tax optimisation is critical priority`,
    monthlySurplus > 2000 ? `SURPLUS: Rs${Math.round(monthlySurplus/1000)}K/mo available to invest` : `CASHFLOW: Tight monthly flow, liquidity must come first`,
  ].filter(Boolean).join("; ");

  const profile = [
    `Name: ${fd.name||"User"} | Age: ${fd.age} | Employment: ${fd.employment}`,
    `Income: fixed Rs${fd.fixedIncome||0}/mo + variable Rs${fd.variableIncome||0}/mo = est annual Rs${Math.round(annualIncome/100000*10)/10}L`,
    `Dependents: ${fd.dependents} | Living: ${fd.living}${fd.rent ? ` (rent Rs${fd.rent}/mo)` : ""}`,
    `Expenses: Rs${fd.expenses||0}/mo | EMIs: Rs${fd.loans||0}/mo | Net monthly surplus: ~Rs${Math.round(monthlySurplus/1000)}K`,
    `ASSETS: savings Rs${fd.savings||0} | cash Rs${fd.cash||0} | FD Rs${fd.fds||0}${fd.fdRate ? ` @${fd.fdRate}%` : " (rate unknown)"} | MF Rs${fd.mf||0} | stocks Rs${fd.stocks||0} | gold Rs${fd.gold||0} | PPF/NPS Rs${fd.ppf||0} | real estate Rs${fd.realEstate||0} | other Rs${fd.other||0} | TOTAL Rs${corpus}`,
    `Health insurance: ${fd.healthIns}${fd.healthCover ? ` (Rs${fd.healthCover} cover)` : ""} | Term life: ${fd.termIns}${fd.termCover ? ` Rs${fd.termCover}` : ""}`,
    `Horizon: ${fd.horizon} | Risk: ${fd.risk} | Goals: ${fd.primaryGoal}${fd.secondaryGoal && fd.secondaryGoal !== "None" ? ` + ${fd.secondaryGoal}` : ""}`,
    `\nSITUATIONAL FLAGS (base ALL recommendations on these): ${flags}`,
  ].join("\n");

  const prompt = `Indian financial advisor. Analyze and return ONLY valid compact JSON — no text before/after, no markdown.

${profile}

PERSONALISATION RULES — READ BEFORE GENERATING ANYTHING:
- Every recommendation must be JUSTIFIED by something in this profile. No generic defaults.
- Check existing assets first: if they already have equity/MF, suggest rebalancing not starting fresh. If they already have PPF, don't tell them to open one. If FD rate is already 9%+, don't suggest switching FDs.
- Tax bracket matters: if total income < ₹12L → FDs and direct instruments beat debt MFs; if income > ₹15L → tax-free instruments and LTCG harvesting are critical.
- Risk drives equity split: Conservative = <10% equity. Moderate = 20-30%. Aggressive = 50%+.
- Horizon drives instruments: <2yr → no equity, only liquid/FD/arbitrage. 5yr+ → equity index funds appropriate.
- Dependents drive insurance priority: if they have dependents and no term cover → that is always Action #1.
- If cash > ₹1L sitting idle → always flag as CRITICAL regardless of other factors.
- Health insurance gap → always CRITICAL if uninsured, regardless of corpus size.
- Income type shapes tax strategy: salaried → standard deduction, old vs new regime comparison. Freelance → 44AD presumptive taxation. Retired → SCSS eligibility.

OUTPUT FORMAT RULES:
- Every string value MAX 12 WORDS — telegraphic, not verbose
- Exactly: 4 issues, 6 actions, 5 allocation rows, 3 ideas, 4 projections, 4 tax rows
- Projections in ₹ Lakhs (1L = ₹100,000). All other amounts in INR numbers
- Use specific real Indian product names appropriate to THIS person's situation — choose from the full range: SFBs (Unity, Suryoday, ESAF), PSU banks, index funds (UTI/HDFC/Motilal Nifty 50), REITs (Embassy, Mindspace, Nexus), InvITs (INDIGRID, PowerGrid), arbitrage funds, corporate bonds (GoldenPi, WintWealth), NPS, PPF, SCSS, RBI Bonds, SGBs, term insurance (LIC Tech Term, HDFC Click2Protect), health insurance (Star Health, Niva Bupa, HDFC Ergo) — only include what is RELEVANT to this person
- FY 2025-26: new regime 87A rebate ₹12L zero-tax; LTCG equity 12.5% above ₹1.25L; STCG 20%; 44AD presumptive for freelancers; SCSS 8.2% for 60+

{"summary":{"total_corpus":NUM,"monthly_income":NUM,"headline":"MAX 12 WORDS","grade":"A/B/C/D — 3 word reason"},
"issues":[{"flag":"🔴 CRITICAL|🟡 HIGH|🟠 MEDIUM|🟢 OK","issue":"short name","impact":"INR figure + consequence","action":"product + platform + step"}],
"actions":[{"p":NUM,"when":"This Week|This Month|Within 45 Days|Within 3 Months|Ongoing","action":"what to do","why":"direct reason","cost":"₹amount or Free","where":"specific app/bank"}],
"allocation":[{"tier":"T1|T2|T3|T4","purpose":"name","amount":NUM,"pct":NUM,"instrument":"exact product","returns":"X-Y%","risk":"Very Low|Low|Low-Medium|Moderate|Medium-High|High","liquidity":"timeframe","tax":"treatment","note":"key insight"}],
"ideas":[{"name":"idea name","category":"type","returns":"X-Y%","risk":"level","min":"₹amount","where":"platform","insight":"why underused — one fact","taxEdge":"tax benefit","steps":"step1 → step2 → step3"}],
"projections":[{"label":"Do Nothing","color":"red","y1":N,"y3":N,"y5":N,"y10":N,"realY5":N,"realY10":N,"blended":"X%","note":"12 words max"},{"label":"★ Optimised Plan","color":"green","y1":N,"y3":N,"y5":N,"y10":N,"realY5":N,"realY10":N,"blended":"X%","note":"12 words max"},{"label":"Optimised + Income Growth","color":"blue","y1":N,"y3":N,"y5":N,"y10":N,"realY5":N,"realY10":N,"blended":"X%","note":"12 words max"},{"label":"Aggressive Strategy","color":"amber","y1":N,"y3":N,"y5":N,"y10":N,"realY5":N,"realY10":N,"blended":"X%","note":"12 words max"}],
"tax":[{"strategy":"name","saving":"₹amount/yr","urgency":"Immediate|This ITR|This Month|Ongoing","how":"exact steps, short"}]}`;

  let res, data;
  try {
    // Calls /api/analyze — the Vercel serverless function that holds the API key
    res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    data = await res.json();
  } catch (e) {
    throw new Error(`Network error: ${e.message}`);
  }

  if (!res.ok) {
    const msg = data?.error || JSON.stringify(data);
    throw new Error(`API error ${res.status}: ${msg}`);
  }

  const text = data.content?.find((b) => b.type === "text")?.text || "";
  if (!text) throw new Error("Empty response from API — try again");

  // Robust JSON extraction: strip markdown fences, then find outermost { }
  const stripped = text.replace(/```json\n?|```\n?/g, "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start === -1 || end === -1) {
    console.error("Raw API response (no JSON found):", text);
    throw new Error("Response didn't contain JSON. Raw text logged to console.");
  }

  try {
    return JSON.parse(stripped.slice(start, end + 1));
  } catch (e) {
    console.error("Raw API response (parse failed):", text);
    throw new Error(`JSON parse error: ${e.message} — raw text logged to console`);
  }
}

// ─── DASHBOARD TABS ───────────────────────────────────────────────────────────

function SituationTab({ result }) {
  const { summary, issues = [], actions = [] } = result;
  const grade = (summary?.grade || "B")[0];
  const gradeColor = { A: "text-emerald-300", B: "text-blue-300", C: "text-amber-300", D: "text-red-400" }[grade] || "text-amber-300";

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Corpus", value: fmtL(summary?.total_corpus || 0), sub: "investable assets" },
          { label: "Monthly Income", value: fmtL(summary?.monthly_income || 0), sub: "est. blended" },
          { label: "Health Grade", value: <span className={gradeColor}>{summary?.grade || "—"}</span>, sub: "overall financial health" },
          { label: "Top Insight", value: null, sub: summary?.headline || "—" },
        ].map((s, i) => (
          <div key={i} className="bg-gray-900 border border-gray-700 rounded-xl p-4">
            <div className="text-xs text-gray-500 mb-1">{s.label}</div>
            {s.value && <div className="text-xl font-bold text-white mb-1">{s.value}</div>}
            <div className="text-xs text-gray-400 leading-relaxed">{s.sub}</div>
          </div>
        ))}
      </div>

      <div>
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Issues Found</h3>
        <div className="overflow-x-auto rounded-xl border border-gray-700">
          <table className="w-full">
            <thead><tr><Th>Priority</Th><Th>Issue</Th><Th>Financial Impact</Th><Th>Action</Th></tr></thead>
            <tbody>
              {issues.map((w, i) => (
                <tr key={i} className="border-t border-gray-800 hover:bg-gray-800/30 transition-colors">
                  <Td><span className="font-mono whitespace-nowrap">{w.flag}</span></Td>
                  <Td><span className="font-medium text-white">{w.issue}</span></Td>
                  <Td className="text-red-300">{w.impact}</Td>
                  <Td className="text-emerald-300">{w.action}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Priority Actions — In Order</h3>
        <div className="overflow-x-auto rounded-xl border border-gray-700">
          <table className="w-full">
            <thead><tr><Th>#</Th><Th>When</Th><Th>Action</Th><Th>Why</Th><Th>Cost</Th><Th>Where</Th></tr></thead>
            <tbody>
              {actions.map((a, i) => (
                <tr key={i} className={`border-t border-gray-800 hover:bg-gray-800/30 transition-colors ${a.p <= 2 ? "bg-red-900/10" : a.p <= 4 ? "bg-orange-900/8" : ""}`}>
                  <Td>
                    <span className="w-6 h-6 rounded-full bg-gray-700 text-white text-xs flex items-center justify-center font-bold">{a.p}</span>
                  </Td>
                  <Td>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${
                      a.when === "This Week" ? "bg-red-500/20 text-red-300" :
                      a.when === "This Month" ? "bg-orange-500/20 text-orange-300" :
                      a.when === "Within 45 Days" ? "bg-yellow-500/20 text-yellow-300" :
                      "bg-blue-500/20 text-blue-300"
                    }`}>{a.when}</span>
                  </Td>
                  <Td><span className="font-medium text-white">{a.action}</span></Td>
                  <Td className="text-gray-400">{a.why}</Td>
                  <Td className="text-amber-300 font-mono whitespace-nowrap">{a.cost}</Td>
                  <Td className="text-blue-300">{a.where}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AllocationTab({ result }) {
  const { allocation = [] } = result;
  const TIER = {
    T1: ["Safety", "bg-emerald-500/5 border-l-2 border-emerald-500/40"],
    T2: ["Stable Returns", "bg-blue-500/5 border-l-2 border-blue-500/40"],
    T3: ["Growth", "bg-purple-500/5 border-l-2 border-purple-500/40"],
    T4: ["Advanced / 1% Ideas", "bg-amber-500/5 border-l-2 border-amber-500/40"],
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        {Object.entries(TIER).map(([k, [v, cls]]) => (
          <div key={k} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${cls}`}>
            <span className="text-gray-500">{k}: </span><span className="text-white">{v}</span>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full">
          <thead>
            <tr>
              {["Tier","Purpose","Amount","% of Corpus","Instrument","Expected Return","Risk","Liquidity","Tax","Note"].map((h, i) => (
                <Th key={i} right={h === "Amount" || h === "% of Corpus"}>{h}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {allocation.map((a, i) => (
              <tr key={i} className={`border-t border-gray-800 hover:bg-gray-800/25 transition-colors ${(TIER[a.tier] || ["", ""])[1]}`}>
                <Td><span className="font-bold text-gray-300">{a.tier}</span></Td>
                <Td><span className="font-medium text-white">{a.purpose}</span></Td>
                <Td className="text-right font-mono font-semibold text-amber-300 whitespace-nowrap">{fmtL(a.amount)}</Td>
                <Td className="text-right text-gray-400">{a.pct}%</Td>
                <Td className="text-gray-200">{a.instrument}</Td>
                <Td><span className="text-emerald-300 font-semibold">{a.returns}</span></Td>
                <Td><span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${riskCls(a.risk)}`}>{a.risk}</span></Td>
                <Td className="text-gray-400">{a.liquidity}</Td>
                <Td className="text-purple-300">{a.tax}</Td>
                <Td className="text-gray-500">{a.note}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IdeasTab({ result }) {
  const { ideas = [] } = result;
  const [open, setOpen] = useState(null);
  return (
    <div>
      <div className="mb-5">
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">High-Impact Ideas — Researched, Regulated, Rarely Discussed</h3>
        <p className="text-xs text-gray-600">Tap any idea to expand full details and action steps.</p>
      </div>
      <div className="space-y-3">
        {ideas.map((idea, i) => (
          <div key={i} className="border border-gray-700 rounded-xl overflow-hidden">
            <button onClick={() => setOpen(open === i ? null : i)} className="w-full text-left">
              <div className="flex items-center justify-between px-4 py-3.5 bg-gray-800/50 hover:bg-gray-800 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-300 text-sm font-bold flex items-center justify-center flex-shrink-0 border border-amber-500/20">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-sm">{idea.name}</div>
                    <div className="text-xs text-gray-500">{idea.category}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0 ml-3">
                  <span className="text-emerald-300 text-xs font-semibold hidden md:block">{idea.returns}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${riskCls(idea.risk)}`}>{idea.risk}</span>
                  <span className="text-gray-600 text-xs ml-1">{open === i ? "▲" : "▼"}</span>
                </div>
              </div>
            </button>
            {open === i && (
              <div className="p-4 bg-gray-900/60 border-t border-gray-700">
                <table className="w-full text-xs border-collapse">
                  <tbody>
                    {[
                      ["Expected Return", <span className="text-emerald-300 font-semibold">{idea.returns}</span>],
                      ["Min Investment", <span className="text-amber-300">{idea.min}</span>],
                      ["Where to Access", <span className="text-blue-300">{idea.where}</span>],
                      ["Why It's Underused", <span className="text-gray-200 leading-relaxed">{idea.insight}</span>],
                      ["Tax Advantage", <span className="text-purple-300">{idea.taxEdge}</span>],
                      ["Action Steps", <span className="text-white font-medium">{idea.steps}</span>],
                    ].map(([label, val], j) => (
                      <tr key={j} className="border-b border-gray-800/60">
                        <td className="py-2.5 pr-5 text-gray-600 font-medium w-36 align-top whitespace-nowrap">{label}</td>
                        <td className="py-2.5 leading-relaxed">{val}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ProjectionsTab({ result }) {
  const { projections = [], tax = [] } = result;
  const PC = { red: "text-red-400", green: "text-emerald-400", blue: "text-blue-400", amber: "text-amber-400" };
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">10-Year Wealth Projections — 4 Scenarios</h3>
        <p className="text-xs text-gray-600 mb-4">Starting corpus as entered · Inflation 5%/yr · All figures ₹ Lakhs · ★ = Recommended</p>
        <div className="overflow-x-auto rounded-xl border border-gray-700">
          <table className="w-full">
            <thead>
              <tr>
                {["Scenario","Blended Return","Yr 1","Yr 3","Yr 5","Yr 10","Yr 5 Real","Yr 10 Real","Note"].map((h, i) => (
                  <Th key={i} right={["Yr 1","Yr 3","Yr 5","Yr 10","Yr 5 Real","Yr 10 Real"].includes(h)}>{h}</Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projections.map((p, i) => (
                <tr key={i} className={`border-t border-gray-800 hover:bg-gray-800/25 transition-colors ${p.color === "green" ? "bg-emerald-900/12" : ""}`}>
                  <Td><span className={`font-semibold ${PC[p.color] || "text-gray-300"}`}>{p.label}</span></Td>
                  <Td className="text-center text-gray-400">{p.blended}</Td>
                  <Td className="text-right font-mono">{p.y1}L</Td>
                  <Td className="text-right font-mono">{p.y3}L</Td>
                  <Td className="text-right font-mono font-semibold">{p.y5}L</Td>
                  <Td className="text-right font-mono font-bold text-base">{p.y10}L</Td>
                  <Td className="text-right font-mono text-blue-300">{p.realY5}L</Td>
                  <Td className="text-right font-mono font-semibold text-blue-300">{p.realY10}L</Td>
                  <Td className="text-gray-500">{p.note}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 p-3 bg-gray-900 border border-gray-700/60 rounded-lg text-xs text-gray-500">
          <strong className="text-gray-400">Real Value</strong> = inflation-adjusted purchasing power in today's money. Nominal value will be higher, but buys less.
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Tax Optimisation — Personalised to Your Situation</h3>
        <div className="overflow-x-auto rounded-xl border border-gray-700">
          <table className="w-full">
            <thead><tr><Th>Strategy</Th><Th>Estimated Saving</Th><Th>Urgency</Th><Th>How to Execute</Th></tr></thead>
            <tbody>
              {tax.map((t, i) => (
                <tr key={i} className="border-t border-gray-800 hover:bg-gray-800/25 transition-colors">
                  <Td><span className="font-medium text-white">{t.strategy}</span></Td>
                  <Td><span className="text-emerald-300 font-semibold whitespace-nowrap">{t.saving}</span></Td>
                  <Td>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${
                      t.urgency === "Immediate" ? "bg-red-500/20 text-red-300" :
                      t.urgency?.includes("ITR") ? "bg-orange-500/20 text-orange-300" :
                      t.urgency === "This Month" ? "bg-orange-500/20 text-orange-300" :
                      "bg-blue-500/20 text-blue-300"
                    }`}>{t.urgency}</span>
                  </Td>
                  <Td className="text-gray-400 leading-relaxed">{t.how}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── FORM PRIMITIVES ──────────────────────────────────────────────────────────

const Inp = ({ label, name, value, onChange, type = "text", placeholder = "", pre = "", hint = "" }) => (
  <div>
    <label className="block text-xs font-medium text-gray-400 mb-1.5">{label}</label>
    <div className="relative">
      {pre && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm pointer-events-none">{pre}</span>}
      <input
        type={type}
        value={value}
        onChange={e => onChange(name, e.target.value)}
        placeholder={placeholder}
        className={`w-full bg-gray-900 border border-gray-700 rounded-lg ${pre ? "pl-7" : "pl-3"} pr-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20 transition-colors`}
      />
    </div>
    {hint && <p className="text-xs text-gray-600 mt-1">{hint}</p>}
  </div>
);

const Sel = ({ label, name, value, onChange, options, hint = "" }) => (
  <div>
    <label className="block text-xs font-medium text-gray-400 mb-1.5">{label}</label>
    <select
      value={value}
      onChange={e => onChange(name, e.target.value)}
      className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors"
    >
      <option value="">Select...</option>
      {options.map(o => <option key={o.v || o} value={o.v || o}>{o.l || o}</option>)}
    </select>
    {hint && <p className="text-xs text-gray-600 mt-1">{hint}</p>}
  </div>
);

// ─── STEPS CONFIG ─────────────────────────────────────────────────────────────

const STEPS = [
  { title: "Your Situation", icon: "👤", desc: "Employment, income, and living setup" },
  { title: "Your Assets", icon: "💰", desc: "All savings, investments, and property" },
  { title: "Protection & Debt", icon: "🛡", desc: "Insurance coverage and loans" },
  { title: "Goals & Risk", icon: "🎯", desc: "What you want and how much risk you're comfortable with" },
];

const LOADING_MSGS = [
  "Reading your financial profile...",
  "Identifying gaps and opportunities...",
  "Building personalised allocation...",
  "Calculating 10-year projections...",
  "Generating tax optimisation plan...",
];

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────

export default function WealthLens() {
  const [screen, setScreen] = useState("landing");
  const [step, setStep] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loadingIdx, setLoadingIdx] = useState(0);
  const [activeTab, setActiveTab] = useState(0);

  const [fd, setFd] = useState({
    name: "", age: "", employment: "", fixedIncome: "", variableIncome: "",
    dependents: "", living: "", rent: "", expenses: "",
    savings: "", cash: "", fds: "", fdRate: "", mf: "",
    stocks: "", gold: "", ppf: "", realEstate: "", other: "",
    healthIns: "", healthCover: "", termIns: "", termCover: "", loans: "",
    horizon: "", risk: "", primaryGoal: "", secondaryGoal: "",
  });

  const set = (name, value) => setFd(p => ({ ...p, [name]: value }));

  useEffect(() => {
    if (screen !== "loading") return;
    const t = setInterval(() => setLoadingIdx(i => (i + 1) % LOADING_MSGS.length), 1600);
    return () => clearInterval(t);
  }, [screen]);

  const handleSubmit = async () => {
    setScreen("loading");
    setError(null);
    try {
      const data = await analyzeWealth(fd);
      setResult(data);
      setScreen("results");
      setActiveTab(0);
    } catch (e) {
      console.error("WealthLens error:", e);
      setError(e.message || "Analysis failed — please try again.");
      setScreen("form");
      setStep(3);
    }
  };

  const reset = () => { setScreen("landing"); setStep(0); setResult(null); setError(null); };

  // ── Validation per step ──
  const corpus = [fd.savings, fd.fds, fd.mf, fd.stocks].reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const valid = [
    !!(fd.employment && fd.living && fd.dependents),
    corpus > 0,
    !!fd.healthIns,
    !!(fd.horizon && fd.risk && fd.primaryGoal),
  ];

  // ── Step forms ──
  const FORM_STEPS = [
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Inp label="Your Name (optional)" name="name" value={fd.name} onChange={set} placeholder="e.g. Arjun" />
      <Inp label="Age" name="age" value={fd.age} onChange={set} type="number" placeholder="e.g. 29" />
      <Sel label="Employment Status *" name="employment" value={fd.employment} onChange={set} options={[
        "Salaried (Private)", "Salaried (Government / PSU)", "Freelancer / Consultant",
        "Business Owner", "Student / No Income", "Retired", "Homemaker",
      ]} />
      <Sel label="Dependents *" name="dependents" value={fd.dependents} onChange={set} options={[
        "None", "Parents only", "Spouse only", "Spouse + Children",
        "Parents + Spouse", "Children only", "Parents + Spouse + Children",
      ]} />
      <Inp label="Fixed Monthly Income" name="fixedIncome" value={fd.fixedIncome} onChange={set} type="number" pre="₹" placeholder="e.g. 60000" hint="Salary, rent income, pension — anything guaranteed" />
      <Inp label="Variable Monthly Income (estimate)" name="variableIncome" value={fd.variableIncome} onChange={set} type="number" pre="₹" placeholder="e.g. 30000 (or 0)" hint="Freelance, bonuses, business profit — average monthly" />
      <Sel label="Living Situation *" name="living" value={fd.living} onChange={set} options={[
        "Own home (fully paid)", "Own home (EMI ongoing)", "Living with parents (no rent)", "Renting", "Company accommodation",
      ]} />
      {fd.living === "Renting" && <Inp label="Monthly Rent" name="rent" value={fd.rent} onChange={set} type="number" pre="₹" placeholder="e.g. 18000" />}
      <Inp label="Total Monthly Expenses (excluding rent)" name="expenses" value={fd.expenses} onChange={set} type="number" pre="₹" placeholder="e.g. 25000" hint="Food, transport, bills, subscriptions — realistic number" />
    </div>,

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="md:col-span-2 text-xs text-gray-600 bg-gray-900/50 border border-gray-700/50 rounded-lg p-3">
        Enter current market value for all assets. Leave at 0 if you don't have that asset. All amounts in ₹.
      </div>
      <Inp label="Bank Savings (total, all accounts)" name="savings" value={fd.savings} onChange={set} type="number" pre="₹" placeholder="e.g. 250000" />
      <Inp label="Physical Cash at Home" name="cash" value={fd.cash} onChange={set} type="number" pre="₹" placeholder="e.g. 50000 (or 0)" />
      <Inp label="Fixed Deposits (total principal)" name="fds" value={fd.fds} onChange={set} type="number" pre="₹" placeholder="e.g. 1500000" />
      <Inp label="FD Interest Rate (if known)" name="fdRate" value={fd.fdRate} onChange={set} type="number" placeholder="e.g. 7 for 7% (leave blank if unsure)" hint="Used to calculate if you're earning below best available" />
      <Inp label="Mutual Funds (current value)" name="mf" value={fd.mf} onChange={set} type="number" pre="₹" placeholder="e.g. 400000" />
      <Inp label="Direct Stocks (current value)" name="stocks" value={fd.stocks} onChange={set} type="number" pre="₹" placeholder="e.g. 150000" />
      <Inp label="Gold (physical + digital + SGB)" name="gold" value={fd.gold} onChange={set} type="number" pre="₹" placeholder="e.g. 200000" />
      <Inp label="PPF / NPS (current balance)" name="ppf" value={fd.ppf} onChange={set} type="number" pre="₹" placeholder="e.g. 500000" />
      <Inp label="Real Estate (market value if any)" name="realEstate" value={fd.realEstate} onChange={set} type="number" pre="₹" placeholder="e.g. 0 or 8000000" hint="Only include if it's not your primary residence" />
      <Inp label="Other Assets (ULIP, bonds, startup equity…)" name="other" value={fd.other} onChange={set} type="number" pre="₹" placeholder="e.g. 0" />
      {corpus > 0 && (
        <div className="md:col-span-2 p-3 bg-emerald-900/20 border border-emerald-700/30 rounded-lg text-xs text-emerald-300">
          Total corpus entered: <strong>{fmtL(corpus)}</strong>
        </div>
      )}
    </div>,

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="md:col-span-2 p-3 bg-amber-900/15 border border-amber-700/25 rounded-lg text-xs text-amber-300">
        ⚡ Protection gaps are the #1 financial risk for most people. A single hospitalisation without insurance can wipe years of savings. Be honest here.
      </div>
      <Sel label="Health Insurance Status *" name="healthIns" value={fd.healthIns} onChange={set} options={[
        "None — not insured at all",
        "Self only (individual policy)",
        "Family floater — self + spouse",
        "Family floater — self + spouse + children",
        "Family floater — self + parents",
        "Employer-provided only (no personal policy)",
      ]} />
      {fd.healthIns && fd.healthIns !== "None — not insured at all" && fd.healthIns !== "Employer-provided only (no personal policy)" && (
        <Inp label="Health Cover Amount" name="healthCover" value={fd.healthCover} onChange={set} type="number" pre="₹" placeholder="e.g. 1000000 for ₹10L" />
      )}
      <Sel label="Term Life Insurance" name="termIns" value={fd.termIns} onChange={set} options={[
        "None", "Yes — own term policy", "Employer group cover only (no personal term)",
      ]} />
      {fd.termIns === "Yes — own term policy" && (
        <Inp label="Term Cover Amount" name="termCover" value={fd.termCover} onChange={set} type="number" pre="₹" placeholder="e.g. 10000000 for ₹1Cr" />
      )}
      <Inp label="Total Monthly EMIs (home + car + personal + education loans)" name="loans" value={fd.loans} onChange={set} type="number" pre="₹" placeholder="e.g. 25000 (or 0 if debt-free)" hint="All loan repayments combined" />
    </div>,

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Sel label="Investment Horizon *" name="horizon" value={fd.horizon} onChange={set} options={[
        "Under 1 year", "1–2 years", "3–5 years", "5–10 years", "10+ years",
      ]} hint="How long can you keep money invested without needing it?" />
      <Sel label="Risk Tolerance *" name="risk" value={fd.risk} onChange={set} options={[
        "Conservative — preserve capital at all cost",
        "Moderate — mix of stability and some growth",
        "Moderately Aggressive — ok with short-term volatility for long-term gains",
        "Aggressive — maximum growth, fine with 20–30% short-term drops",
      ]} />
      <Sel label="Primary Financial Goal *" name="primaryGoal" value={fd.primaryGoal} onChange={set} options={[
        "Build emergency fund", "Retirement corpus", "Buy a home (down payment)",
        "Children's education", "Maximum wealth creation", "Monthly passive income",
        "Business capital / expansion", "Pay off debt faster",
      ]} />
      <Sel label="Secondary Goal (optional)" name="secondaryGoal" value={fd.secondaryGoal} onChange={set} options={[
        "None", "Build emergency fund", "Retirement corpus", "Buy a home",
        "Children's education", "Maximum wealth creation", "Monthly passive income",
        "Travel / large purchase in 3–5 years",
      ]} />
      <div className="md:col-span-2 p-3 bg-blue-900/20 border border-blue-700/25 rounded-lg text-xs text-blue-300">
        ℹ️ Your risk tolerance shapes the equity/debt split. The most common mistake: stating "aggressive" but then panicking when markets drop 15%. Be honest about which you'd actually do.
      </div>
    </div>,
  ];

  // ── Landing ──
  if (screen === "landing") {
    return (
      <div style={{ fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif" }}
        className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center mx-auto mb-5 text-3xl">🔭</div>
            <h1 className="text-3xl font-bold text-white mb-2 tracking-tight">WealthLens</h1>
            <p className="text-gray-400 text-sm leading-relaxed">
              Fill in your numbers. Get a personalised, no-fluff financial analysis — specific products, real rates, tax-optimised, inflation-adjusted.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mb-8">
            {[
              ["⚡", "Priority action plan"],
              ["💼", "Exact allocation + instruments"],
              ["🎯", "1% ideas most skip"],
              ["🧮", "Tax savings personalised"],
              ["📈", "10-year wealth projections"],
              ["🛡", "Insurance gap analysis"],
            ].map(([icon, text], i) => (
              <div key={i} className="flex items-center gap-2.5 bg-gray-900 border border-gray-800 rounded-xl p-3">
                <span className="text-base">{icon}</span>
                <span className="text-xs text-gray-300">{text}</span>
              </div>
            ))}
          </div>

          <button
            onClick={() => setScreen("form")}
            className="w-full bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-black font-bold text-base py-3.5 rounded-xl transition-colors"
          >
            Start My Free Analysis →
          </button>
          <p className="text-center text-gray-700 text-xs mt-3">~3 minutes · India-specific · FY 2025-26 · No data stored</p>
        </div>
      </div>
    );
  }

  // ── Loading ──
  if (screen === "loading") {
    return (
      <div style={{ fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif" }}
        className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center px-6">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center mx-auto mb-5 text-3xl">
            <span className="animate-pulse">🔭</span>
          </div>
          <h2 className="text-lg font-bold text-white mb-3">Analysing your wealth...</h2>
          <p className="text-gray-500 text-sm mb-6 min-h-5">{LOADING_MSGS[loadingIdx]}</p>
          <div className="flex justify-center gap-2">
            {[0, 1, 2].map(i => (
              <div key={i} className="w-1.5 h-1.5 rounded-full bg-amber-500/60 animate-bounce"
                style={{ animationDelay: `${i * 0.18}s` }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Results ──
  if (screen === "results" && result) {
    const TABS = ["📊 Situation & Actions", "💼 Allocation Plan", "🎯 Smart Ideas", "📈 Projections & Tax"];
    return (
      <div style={{ fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif" }}
        className="min-h-screen bg-gray-950 text-gray-300 px-4 py-6 max-w-7xl mx-auto">
        <div className="flex items-start justify-between mb-6 pb-5 border-b border-gray-800 flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xl">🔭</span>
              <span className="font-bold text-white text-lg">WealthLens</span>
              {fd.name && <span className="text-gray-600 text-sm">— {fd.name}'s Report</span>}
            </div>
            <p className="text-xs text-gray-600">
              Corpus analysed: <span className="text-amber-300">{fmtL(result.summary?.total_corpus || 0)}</span>
              {" · "}FY 2025-26 · Not SEBI RIA advice · Verify with a qualified advisor
            </p>
          </div>
          <button onClick={reset}
            className="text-xs text-gray-500 border border-gray-700 px-3 py-2 rounded-lg hover:border-gray-500 hover:text-gray-300 transition-colors">
            ← New Analysis
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-6">
          {TABS.map((t, i) => (
            <button key={i} onClick={() => setActiveTab(i)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === i
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-gray-900 text-gray-500 border border-gray-700 hover:border-gray-500 hover:text-gray-200"
              }`}>
              {t}
            </button>
          ))}
        </div>

        <div className="bg-gray-900/40 rounded-2xl border border-gray-800 p-4 md:p-6">
          {activeTab === 0 && <SituationTab result={result} />}
          {activeTab === 1 && <AllocationTab result={result} />}
          {activeTab === 2 && <IdeasTab result={result} />}
          {activeTab === 3 && <ProjectionsTab result={result} />}
        </div>

        <p className="mt-4 text-center text-xs text-gray-700">
          Rates indicative as of FY 2025-26 · LTCG/STCG per Budget 2024 · 87A rebate per Finance Act 2025
        </p>
      </div>
    );
  }

  // ── Form ──
  return (
    <div style={{ fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif" }}
      className="min-h-screen bg-gray-950 text-gray-300 px-4 py-6">
      <div className="max-w-2xl mx-auto">

        {/* Logo */}
        <div className="flex items-center gap-2.5 mb-6">
          <span className="text-xl">🔭</span>
          <span className="font-bold text-white">WealthLens</span>
          <button onClick={reset} className="ml-auto text-xs text-gray-600 hover:text-gray-400 transition-colors">✕ Cancel</button>
        </div>

        {/* Step tabs */}
        <div className="flex gap-2 mb-2 overflow-x-auto pb-1">
          {STEPS.map((s, i) => (
            <div key={i} className={`flex items-center gap-1.5 text-xs flex-shrink-0 transition-colors ${
              i < step ? "text-amber-400" : i === step ? "text-white" : "text-gray-600"
            }`}>
              {i > 0 && <span className="text-gray-700 mx-1">›</span>}
              <span>{s.icon}</span>
              <span className="hidden md:inline">{s.title}</span>
              <span className="md:hidden">{i + 1}</span>
            </div>
          ))}
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-gray-800 rounded-full overflow-hidden mb-6">
          <div className="h-full bg-gradient-to-r from-amber-600 to-amber-400 transition-all duration-500 rounded-full"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>

        {/* Card */}
        <div className="bg-gray-900/60 border border-gray-700 rounded-2xl p-5 md:p-6">
          <h2 className="font-bold text-white mb-0.5">{STEPS[step].icon} {STEPS[step].title}</h2>
          <p className="text-xs text-gray-600 mb-5">{STEPS[step].desc}</p>

          {error && (
            <div className="mb-4 p-3 bg-red-900/30 border border-red-700/40 rounded-lg text-xs text-red-300">{error}</div>
          )}

          {FORM_STEPS[step]}

          <div className="flex gap-3 mt-6">
            {step > 0 && (
              <button onClick={() => setStep(s => s - 1)}
                className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 font-medium py-3 rounded-xl transition-colors text-sm">
                ← Back
              </button>
            )}
            {step < STEPS.length - 1 ? (
              <button
                onClick={() => valid[step] && setStep(s => s + 1)}
                className={`flex-1 font-bold py-3 rounded-xl transition-colors text-sm ${
                  valid[step]
                    ? "bg-amber-500 hover:bg-amber-400 text-black cursor-pointer"
                    : "bg-gray-800 text-gray-600 cursor-not-allowed"
                }`}>
                Continue →
              </button>
            ) : (
              <button
                onClick={() => valid[step] && handleSubmit()}
                className={`flex-1 font-bold py-3 rounded-xl transition-colors text-sm ${
                  valid[step]
                    ? "bg-amber-500 hover:bg-amber-400 text-black cursor-pointer"
                    : "bg-gray-800 text-gray-600 cursor-not-allowed"
                }`}>
                Generate My Analysis →
              </button>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-gray-700 mt-3">
          Your data is used only to generate this analysis and is not stored anywhere
        </p>
      </div>
    </div>
  );
}
