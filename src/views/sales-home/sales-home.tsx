"use client";

/*
 * Reload homepage (sales pipeline positioning), Aziz's approved design, Dec 2026.
 * Port of the live reference (website-ten-psi-95.vercel.app): same markup,
 * classes and GSAP/Lenis motion. Copy lives in ./content.json (CONTENT.md
 * wins where it differs from the live reference). Styles are scoped under
 * .rl-home in ./sales-home.css so nothing leaks into the workspace.
 * The previous e-commerce homepage now lives at /{locale}/commerce.
 */

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Inter, IBM_Plex_Sans_Arabic } from "next/font/google";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import content from "./content.json";
import "./sales-home.css";
import "./sales-home-brand.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--f-en", display: "swap" });
const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600"], variable: "--f-ar", display: "swap" });

export type SalesLang = "ar" | "en";
type Copy = (typeof content)["en"];

const WHATSAPP = "https://wa.me/966552362631";
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

const TOOLS = [
  { n: "HubSpot", c: "#FF7A59", d: "M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z" },
  { n: "Zoho", c: "#E42527", d: "M8.66 6.897a1.299 1.299 0 0 0-1.205.765l-.642 1.44-.062-.385A1.291 1.291 0 0 0 5.27 7.648l-4.185.678A1.291 1.291 0 0 0 .016 9.807l.678 4.18a1.293 1.293 0 0 0 1.27 1.087c.074 0 .143-.01.216-.017l4.18-.678c.436-.07.784-.351.96-.723l2.933 1.307a1.304 1.304 0 0 0 .988.026c.321-.12.575-.365.716-.678l.28-.629.038.276a1.297 1.297 0 0 0 1.455 1.103l3.712-.501a1.29 1.29 0 0 0 1.03.514h4.236c.713 0 1.29-.58 1.291-1.291V9.545c0-.712-.58-1.291-1.291-1.291h-4.236c-.079 0-.155.008-.23.022a1.309 1.309 0 0 0-.275-.288c-.275-.21-.614-.3-.958-.253l-4.197.571c-.155.021-.3.07-.432.14L9.159 7.01a1.27 1.27 0 0 0-.499-.113z" },
  { n: "Salesforce", c: "#00A1E0", d: "M10.006 5.415a4.195 4.195 0 013.045-1.306c1.56 0 2.954.9 3.69 2.205.63-.3 1.35-.45 2.1-.45 2.85 0 5.159 2.34 5.159 5.22s-2.31 5.22-5.176 5.22c-.345 0-.69-.044-1.02-.104a3.75 3.75 0 01-3.3 1.95c-.6 0-1.155-.15-1.65-.375A4.314 4.314 0 018.88 20.4a4.302 4.302 0 01-4.05-2.82c-.27.062-.54.076-.825.076-2.204 0-4.005-1.8-4.005-4.05 0-1.5.811-2.805 2.01-3.51-.255-.57-.39-1.2-.39-1.846 0-2.58 2.1-4.65 4.65-4.65 1.53 0 2.85.705 3.72 1.8" },
  { n: "Excel", c: "#217346", d: "M23 1.5q.41 0 .7.3.3.29.3.7v19q0 .41-.3.7-.29.3-.7.3H7q-.41 0-.7-.3-.3-.29-.3-.7V18H1q-.41 0-.7-.3-.3-.29-.3-.7V7q0-.41.3-.7Q.58 6 1 6h5V2.5q0-.41.3-.7.29-.3.7-.3zM6 13.28l1.42 2.66h2.14l-2.38-3.87 2.34-3.8H7.46l-1.3 2.4-.05.08-.04.09-.64-1.28-.66-1.29H2.59l2.27 3.82-2.48 3.85h2.16zM14.25 21v-3H7.5v3zm0-4.5v-3.75H12v3.75zm0-5.25V7.5H12v3.75zm0-5.25V3H7.5v3zm8.25 15v-3h-6.75v3zm0-4.5v-3.75h-6.75v3.75zm0-5.25V7.5h-6.75v3.75zm0-5.25V3h-6.75v3Z" },
];

const LEAK_ICONS = [
  <g key="a"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></g>,
  <g key="b"><path d="M20 14.5a2.5 2.5 0 0 1-2.5 2.5H9l-5 4V5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5z" /><path d="M10 8.5a2 2 0 1 1 2.5 2c-.4.2-.5.5-.5 1" /><path d="M12 13.6v.1" /></g>,
  <g key="c"><circle cx="9" cy="8" r="3.5" /><path d="M3 20.5c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="m16 11 2 2 4-4" /></g>,
  <g key="d"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 14h6M9 17.5h4" /></g>,
];

function Brand({ ar, white }: { ar: boolean; white?: boolean }) {
  if (ar)
    return <img src={white ? "/brand/Relod_ar_white.svg" : "/brand/Relod_ar_ink.svg"} alt="ريلود" style={{ height: 30, width: "auto" }} />;
  return (
    <span className="brand" style={{ color: white ? "#fff" : "#0F0F12" }}>
      <img src={white ? "/brand/Relod_icon_white.svg" : "/brand/Relod_icon_ink.svg"} alt="" style={{ height: 30, width: "auto" }} />
      <span className="wm">Reload</span>
    </span>
  );
}

type Calc = { spend: number; leads: number; value: number; close: number; lift: number };

export function SalesHome({ lang }: { lang: SalesLang }) {
  const d: Copy = content[lang];
  const ar = lang === "ar";
  const root = useRef<HTMLDivElement>(null);
  const [calc, setCalc] = useState<Calc>({ spend: 50000, leads: 500, value: 15000, close: 4, lift: 2 });
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState(0);

  const extra = (calc.leads * calc.lift) / 100 * calc.value;
  const cacNow = calc.spend / Math.max(1, (calc.leads * calc.close) / 100);
  const cacNew = calc.spend / Math.max(1, (calc.leads * (calc.close + calc.lift)) / 100);
  const extraEls = useRef<HTMLElement[]>([]);
  const tween = useRef({ v: extra });

  // The headline number eases to its new value, as on the reference.
  useEffect(() => {
    gsap.to(tween.current, {
      v: extra,
      duration: 0.5,
      ease: "power3.out",
      onUpdate: () => extraEls.current.forEach((el) => el && (el.textContent = "+" + fmt(tween.current.v))),
    });
  }, [extra]);

  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger, SplitText);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis: Lenis | null = null;
    const raf = (t: number) => lenis?.raf(t * 1000);
    if (!reduce) {
      lenis = new Lenis({ lerp: 0.09 });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);
    }
    const ctx = gsap.context(() => {
      const hdr = document.querySelector(".rl-home .hdr");
      ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => hdr?.classList.toggle("scrolled", s.scroll() > 8) });
      gsap.to(".rl-home .prog", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });
      ScrollTrigger.create({ trigger: ".rl-home .hero", start: "bottom top", end: "max", toggleClass: { targets: ".rl-home .mcta", className: "on" } });
      if (reduce) return;

      const split = SplitText.create(".rl-home .hero h1", { type: "lines", mask: "lines" });
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .from(split.lines, { yPercent: 110, duration: 1.15, stagger: 0.09 })
        .from(".rl-home .hero .sub, .rl-home .hero .ctas, .rl-home .hero .note", { y: 24, opacity: 0, duration: 0.9, stagger: 0.08 }, "-=0.9");

      const stats = gsap.timeline({ scrollTrigger: { trigger: ".rl-home .stats-card .stats", start: "top 80%", once: true } });
      document.querySelectorAll<HTMLElement>(".rl-home [data-stat]").forEach((el) => {
        const target = Number(el.dataset.stat);
        const o = { v: 0 };
        el.textContent = "0";
        stats.to(o, { v: target, duration: 1.6, ease: "power2.out", onUpdate: () => (el.textContent = String(Math.round(o.v))) }, 0);
      });
      document.querySelectorAll<SVGCircleElement>(".rl-home .ring-fg").forEach((el) => {
        const len = 2 * Math.PI * 52;
        const p = Number(el.dataset.p) / 100;
        gsap.set(el, { strokeDasharray: len, strokeDashoffset: len });
        stats.to(el, { strokeDashoffset: len * (1 - p), duration: 1.6, ease: "power2.out" }, 0);
      });
      stats.from(".rl-home .gb i", { scaleY: 0, transformOrigin: "50% 100%", duration: 1.2, ease: "expo.out", stagger: 0.15 }, 0.1);
      gsap.fromTo(
        ".rl-home .stats-card",
        { rotateX: 24, y: 110, scale: 0.9 },
        { rotateX: 0, y: 0, scale: 1, ease: "none", scrollTrigger: { trigger: ".rl-home .stats-fold", start: "top 98%", end: "top 25%", scrub: true } },
      );
      gsap.to(".rl-home .hero-mark", { yPercent: -10, rotate: -4, ease: "none", scrollTrigger: { trigger: ".rl-home .hero", start: "top top", end: "bottom top", scrub: true } });
      gsap.utils.toArray<HTMLElement>(".rl-home [data-rv]").forEach((el) => {
        gsap.from(el, { y: 24, opacity: 0, filter: "blur(6px)", duration: 0.7, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } });
      });
      document.querySelectorAll<SVGPolylineElement>(".rl-home .draw").forEach((el, i) => {
        const len = el.getTotalLength();
        gsap.set(el, { strokeDasharray: len, strokeDashoffset: len });
        gsap.to(el, { strokeDashoffset: 0, duration: 1.8, delay: (i % 2) * 0.6, ease: "power2.inOut", scrollTrigger: { trigger: el.closest(".card"), start: "top 70%", once: true } });
      });
      gsap.from(".rl-home .peak", { opacity: 0, duration: 0.5, delay: 2.2, scrollTrigger: { trigger: ".rl-home .peak", start: "top 90%", once: true } });
      gsap.from(".rl-home .hbar .tr i", { scaleX: 0, stagger: 0.15, duration: 1.1, ease: "expo.out", scrollTrigger: { trigger: ".rl-home .hbars", start: "top 82%", once: true } });
      gsap.from(".rl-home .dcol", { y: 30, opacity: 0, stagger: 0.12, duration: 0.9, ease: "expo.out", scrollTrigger: { trigger: ".rl-home .dg", start: "top 82%", once: true } });
    }, root);
    return () => {
      ctx.revert();
      if (lenis) {
        gsap.ticker.remove(raf);
        lenis.destroy();
      }
    };
  }, [lang]);

  const set = (k: keyof Calc, v: number) => setCalc((c) => ({ ...c, [k]: v }));
  const fill = (v: number, min: number, max: number) => ({ "--p": ((v - min) / (max - min)) * 100 + "%" }) as React.CSSProperties;
  const leadsPos = Math.round(50 * Math.log10(calc.leads / 50));
  const sar = (n: string) =>
    ar ? (<><span className="num">{n}</span> {d.sar}</>) : (<>{d.sar} <span className="num">{n}</span></>);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setFailed(false);
    const f = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(f.entries()), lang }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSent(true);
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  const home = `/${lang}`;
  return (
    <div ref={root} className={`rl-home ${inter.variable} ${plex.variable}`} dir={ar ? "rtl" : "ltr"} lang={lang}>
      <div className="prog" aria-hidden="true" />
      <header className="hdr">
        <div className="wrap hdr-in">
          <a href={home} aria-label="Reload"><Brand ar={ar} /></a>
          <nav className="nav" aria-label="Main">
            <a href="#files">{d.nav1}</a>
            <a href="#calc">{d.nav5}</a>
            <a href="#diagnosis">{d.nav3}</a>
            <a href="#faq">{d.nav4}</a>
          </nav>
          <div className="hdr-cta">
            <a className="lang" href={ar ? "/en" : "/ar"} hrefLang={ar ? "en" : "ar"} lang={ar ? "en" : "ar"}>{d.langBtn}</a>
            <a className="btn" href="#book">{d.cta}</a>
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="top">
          <div className="wrap">
            <div className="hero-card hero-text hero-blue">
              {/* Was the reference's dark 3D photo (/brand/hero-{ar,en}.jpg, className "hero-photo"):
                  <img className="hero-photo" src={ar ? "/brand/hero-ar.jpg" : "/brand/hero-en.jpg"} alt="" aria-hidden="true" fetchPriority="high" width={1600} height={900} /> */}
              <div className="hero-bloom" aria-hidden="true" />
              <img className="hero-mark" src="/brand/Relod_icon_white.svg" alt="" aria-hidden="true" width={760} height={760} />
              <h1>{d.h1.split(/(?<=[،,]) /).map((line) => <span key={line} style={{ display: "block" }}>{line}</span>)}</h1>
              <p className="sub">{d.sub}</p>
              <div className="ctas"><a className="btn" href="#book">{d.cta}</a></div>
              <p className="note">{d.heroNote}</p>
            </div>
          </div>
        </section>

        <section className="stats-fold" aria-label={d.statsH}>
          <div className="wrap">
            <div className="fold-stage">
              <div className="stats-sec stats-card">
                <h2 className="h2" data-rv style={{ maxWidth: 820 }}>{d.statsH}</h2>
                <p className="lead" data-rv>{d.statsLead}</p>
                <div className="stats">
                  {d.stats.map((s, i) => (
                    <div className="stat" key={s[3] + i}>
                      <div className="viz">
                        {i === 1 ? (
                          <div className="gbars" aria-hidden="true">
                            <div className="gb"><i style={{ height: "62%" }} /><span>{ar ? "بدون عملية واضحة" : "No defined process"}</span></div>
                            <div className="gb on"><i style={{ height: "100%" }} /><span>{ar ? "مع عملية واضحة" : "Defined process"}</span></div>
                          </div>
                        ) : (
                          <svg className="ring" viewBox="0 0 120 120" aria-hidden="true">
                            <circle cx="60" cy="60" r="52" className="ring-bg" />
                            <circle cx="60" cy="60" r="52" className="ring-fg" data-p={s[0]} style={{ stroke: i === 0 ? "#5669E0" : "#E8833A" }} />
                          </svg>
                        )}
                        <div className="big num">{i === 1 ? "+" : ""}<span data-stat={s[0]}>{s[0]}</span>{s[1]}</div>
                      </div>
                      <p>{s[2]}</p>
                    </div>
                  ))}
                </div>
                <p className="stats-cac" data-rv>{d.statsCac}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="sec our" aria-label={d.ourH}>
          <div className="wrap">
            <div className="our-grid">
              <div className="our-head">
                <h2 className="h2" data-rv>{d.ourH}</h2>
                <p className="lead" data-rv>{d.ourLead}</p>
              </div>
              <ol className="our-steps">
                {d.our.map((o, i) => (
                  <li key={o[0]} className={i === 2 ? "now" : ""}>
                    <span className="lbl2">{o[0]}</span>
                    <p>{o[1]}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="fnd">
              <p className="fnd-h" data-rv>{d.foundersH}</p>
              <div className="fnd-grid">
                {d.founders.map((f) => (
                  <article className="fnd-card" data-rv key={f[1]}>
                    <img src={f[0]} alt={f[1]} width={800} height={800} loading="lazy" />
                    <div>
                      <h3>{f[1]}</h3>
                      <p className="fnd-role">{f[2]}</p>
                      <p className="fnd-line">{f[3]}</p>
                      <p className="fnd-sub">{f[4]}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="tools" aria-label="Tools">
          <div className="wrap">
            <p>{d.toolsLabel}</p>
            <div className="logos">
              {TOOLS.map((t) => (
                <span className="lg" key={t.n} style={{ "--c": t.c } as React.CSSProperties}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.d} /></svg>
                  {t.n}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="money-sec" id="money" aria-label={d.moneyH}>
          <div className="wrap">
            <h2 className="money-h">{d.moneyH}<span>{d.moneySub}</span></h2>
            <figure className="pipe-fig">
              <img src={ar ? "/brand/money-ar.jpg" : "/brand/money-en.jpg"} alt={d.moneyLeakSub} loading="lazy" width={1600} height={900} />
              <figcaption>
                <span className="pl pl-in"><b>{d.moneyIn}</b><i /></span>
                <span className="pl pl-tg"><b>{d.moneyTarget}</b><small>{d.moneyTargetSub}</small></span>
                <span className="pl pl-lk"><i /><b>{d.moneyLeak}</b><small>{d.moneyLeakSub}</small></span>
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="sec" id="files" aria-label={d.leaksH}>
          <div className="wrap">
            <h2 className="h2" data-rv style={{ maxWidth: 780 }}>{d.leaksH}</h2>
            <p className="lead" data-rv>{d.leaksLead}</p>
            <div className="lc-grid">
              {d.leaks.map((l, i) => (
                <article className="lc" key={l[0]}>
                  <span className="lc-ico" aria-hidden="true"><svg viewBox="0 0 24 24">{LEAK_ICONS[i % 4]}</svg></span>
                  <h3>{l[0]}</h3>
                  <p className="pain">{l[1]}</p>
                  <div className="fix"><b>{d.doLbl}</b><span>{l[2]}</span></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="sec" id="findings">
          <div className="wrap">
            <h2 className="h2" data-rv style={{ maxWidth: 780 }}>{d.findH}</h2>
            <div className="cards2">
              <div className="card">
                <h3>{d.spikeH}</h3>
                <p>{d.spikeP}</p>
                <div className="lgd">
                  <span><i style={{ background: "#5669E0" }} />{d.lgLeads}</span>
                  <span><i style={{ background: "#E8833A" }} />{d.lgReply}</span>
                </div>
                <svg viewBox="0 0 520 200" width="100%" height="190" aria-hidden="true" style={{ direction: "ltr", marginTop: 14 }}>
                  <line x1="0" y1="180" x2="520" y2="180" stroke="#E7E9EF" />
                  <line x1="0" y1="110" x2="520" y2="110" stroke="#F0F2F6" />
                  <line x1="0" y1="40" x2="520" y2="40" stroke="#F0F2F6" />
                  <polyline className="draw" fill="none" stroke="#5669E0" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points="0,170 50,166 100,164 150,160 200,162 250,156 300,148 350,128 390,30 420,52 450,110 485,140 520,154" />
                  <polyline className="draw" fill="none" stroke="#E8833A" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points="0,172 50,171 100,170 150,170 200,168 250,168 300,165 350,150 390,96 420,40 450,26 485,34 520,60" />
                  <g className="peak">
                    <circle cx="450" cy="26" r="5" fill="#E8833A" />
                    <text x="440" y="18" fontSize="12" fill="#8A3B00" textAnchor="end" fontWeight="600">{d.peak}</text>
                  </g>
                </svg>
                <div className="axis"><span>{d.ax1}</span><span>{d.ax2}</span><span>{d.ax3}</span><span>{d.ax4}</span></div>
              </div>
              <div className="card">
                <h3>{d.fuH}</h3>
                <p>{d.fuP}</p>
                <div className="hbars" style={{ marginTop: 30 }}>
                  {d.fu.map((f, i) => (
                    <div className="hbar" key={f[0]}>
                      <span>{f[0]}</span>
                      <span className="tr"><i style={{ width: f[1], background: ["#5669E0", "#AEB8F5", "#E8833A"][i] }} /></span>
                      <b className="num">{f[1]}</b>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid #E7E9EF", fontSize: 15, color: "#4A5060" }}>
                  {d.fuN1} <b className="num" style={{ color: "#0F0F12" }}>34%</b>{d.fuN2} <b className="num" style={{ color: "#0F0F12" }}>4%</b>
                </div>
              </div>
            </div>
            <p className="demo">{d.demo}</p>
          </div>
        </section>

        <section className="sec" id="calc" style={{ background: "#F5F6F8" }}>
          <div className="wrap">
            <h2 className="h2" data-rv style={{ maxWidth: 840 }}>{d.calcToolH}</h2>
            <p className="lead" data-rv>{d.calcToolLead}</p>
            <div className="calc">
              <div className="cin">
                <div className="cf">
                  <div className="row"><label htmlFor="c-spend">{d.cL0}</label><output htmlFor="c-spend" className="num">{fmt(calc.spend)}</output></div>
                  <input className="rng" id="c-spend" type="range" min={5000} max={500000} step={5000} value={calc.spend} style={fill(calc.spend, 5000, 500000)} onChange={(e) => set("spend", +e.target.value)} />
                </div>
                <div className="cf">
                  <div className="row"><label htmlFor="c-leads">{d.cL1}</label><output htmlFor="c-leads" className="num">{fmt(calc.leads)}</output></div>
                  <input className="rng" id="c-leads" type="range" min={0} max={100} step={1} value={leadsPos} style={fill(leadsPos, 0, 100)}
                    onChange={(e) => set("leads", Math.max(50, 10 * Math.round((50 * Math.pow(10, +e.target.value / 50)) / 10)))} />
                </div>
                <div className="cf">
                  <div className="row"><label htmlFor="c-value">{d.cL2}</label><output htmlFor="c-value" className="num">{fmt(calc.value)}</output></div>
                  <input className="rng" id="c-value" type="range" min={1000} max={200000} step={1000} value={calc.value} style={fill(calc.value, 1000, 200000)} onChange={(e) => set("value", +e.target.value)} />
                </div>
                <div className="cf">
                  <div className="row"><label htmlFor="c-close">{d.cL3}</label><output htmlFor="c-close" className="num">{calc.close}%</output></div>
                  <input className="rng" id="c-close" type="range" min={1} max={30} step={0.5} value={calc.close} style={fill(calc.close, 1, 30)} onChange={(e) => set("close", +e.target.value)} />
                </div>
                <div className="cf">
                  <div className="row">
                    <label htmlFor="c-lift">{d.cL4}</label>
                    <output htmlFor="c-lift"><span className="num">+{calc.lift}</span> <span style={{ fontSize: 15, fontWeight: 500 }}>{d.ptsW}</span></output>
                  </div>
                  <input className="rng" id="c-lift" type="range" min={0.5} max={10} step={0.5} value={calc.lift} style={fill(calc.lift, 0.5, 10)} onChange={(e) => set("lift", +e.target.value)} />
                </div>
              </div>
              <div className="cres" aria-live="polite">
                <div className="k">{d.cNow}</div>
                <div style={{ fontSize: 26, fontWeight: 600, marginTop: 6 }}>{sar(fmt((calc.leads * calc.close) / 100 * calc.value))}</div>
                <div className="k" style={{ marginTop: 4 }}><span className="num">{fmt((calc.leads * calc.close) / 100)}</span> {d.dealsW}</div>
                <div style={{ height: 1, background: "#2A2D36", margin: "30px 0" }} />
                <div className="k" style={{ fontSize: 15 }}>
                  {d.fromW} <span className="num">{calc.close}%</span> {d.toW} <span className="num">{calc.close + calc.lift}%</span>
                </div>
                <div className="big">
                  <span className="num" ref={(el) => { if (el) extraEls.current[0] = el; }}>+{fmt(extra)}</span>{" "}
                  <span style={{ fontSize: ".4em", fontWeight: 500 }}>{d.sar}</span>
                </div>
                <div style={{ fontSize: 15, color: "#AEB8F5", marginTop: 8 }}>{d.cExtra} · {sar(fmt(12 * extra))} {d.yearW}</div>
                <div className="cac">
                  <div><div className="k">{d.cacNow}</div><div className="cv">{sar(fmt(cacNow))}</div></div>
                  <div><div className="k">{d.cacNew}</div><div className="cv" style={{ color: "#AEB8F5" }}>{sar(fmt(cacNew))}</div></div>
                </div>
                <a className="btn" href="#book" style={{ marginTop: 34 }}>{d.cCta}</a>
                <p style={{ fontSize: 12.5, color: "#9099AB", margin: "18px 0 0", lineHeight: 1.6 }}>{d.cNote}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="sec dx" id="diagnosis">
          <div className="wrap">
            <div className="dx-head" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
              <div>
                <h2 className="h2">{d.dxH}</h2>
                <p className="lead">{d.dxLead}</p>
                <a className="btn" href="#book" style={{ marginTop: 32 }}>{d.cta}</a>
              </div>
            </div>
            <div className="dg">
              {d.dx.map((x) => (
                <div className="dcol" key={x[0] as string}>
                  <div className="w">{x[0]}</div>
                  <div className="t">{x[1]}</div>
                  <div className="mini">{(x[2] as string[]).map((m) => <div key={m}>{m}</div>)}</div>
                </div>
              ))}
            </div>
            <div className="dx-after"><b>{d.afterH}</b><p>{d.afterP}</p></div>
          </div>
        </section>

        <section className="sec" id="faq" style={{ background: "#F5F6F8" }}>
          <div className="wrap two faq-grid">
            <div>
              <h2 className="h2" data-rv>{d.faqH}</h2>
              <p className="lead" style={{ fontSize: 17 }}>{d.faqMore} <a href={WHATSAPP}>{d.faqLink}</a></p>
            </div>
            <div>
              <div className="tabs" role="tablist" aria-label={d.faqH} style={{ marginTop: 0, marginBottom: 18 }}>
                {d.faqTabs.map((t, i) => (
                  <button key={t} type="button" role="tab" className="tab" aria-selected={tab === i} onClick={() => setTab(i)}>{t}</button>
                ))}
              </div>
              {[d.faqs, d.faqs2].map((list, i) => (
                <div className="faq" role="tabpanel" hidden={tab !== i} key={i}>
                  {list.map((q, j) => (
                    <details key={q[0]} open={j === 0}>
                      <summary>{q[0]}<span className="pm" aria-hidden="true">+</span></summary>
                      <p>{q[1]}</p>
                    </details>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="sec" id="book">
          <div className="wrap two">
            <div>
              <h2 className="h2" data-rv>{d.bookH}</h2>
              <p className="lead">{d.bookLead}</p>
              <p style={{ margin: "28px 0 0", fontSize: 16 }}>{d.waPrefer} <a href={WHATSAPP}>{d.waLink}</a></p>
            </div>
            {sent ? (
              <div className="form" style={{ display: "block" }}>
                <h3 style={{ fontSize: 26, margin: 0 }}>{ar ? "وصلنا طلبك" : "We got your request"}</h3>
                <p style={{ fontSize: 17, lineHeight: 1.8, color: "#4A5060" }}>
                  {ar ? "بنتواصل معك خلال يوم عمل نحدد موعد المكالمة" : "We'll contact you within one business day to schedule the call"}
                </p>
              </div>
            ) : (
              <form className="form" aria-label={d.bookEb} onSubmit={submit}>
                <div><label className="lbl" htmlFor="f-name">{d.fName}</label><input className="field" id="f-name" name="name" autoComplete="name" required maxLength={120} /></div>
                <div><label className="lbl" htmlFor="f-role">{d.fRole}</label><input className="field" id="f-role" name="role" autoComplete="organization-title" maxLength={80} /></div>
                <div><label className="lbl" htmlFor="f-co">{d.fCo}</label><input className="field" id="f-co" name="company" autoComplete="organization" required maxLength={120} /></div>
                <div>
                  <label className="lbl" htmlFor="f-phone">{d.fPhone}</label>
                  <input className="field" id="f-phone" name="phone" type="tel" autoComplete="tel" placeholder="+966 5X XXX XXXX" required maxLength={25} style={{ direction: "ltr", textAlign: "start" }} />
                </div>
                <div><label className="lbl" htmlFor="f-reps">{d.fReps}</label><select className="field" id="f-reps" name="reps">{d.repsOpts.map((o) => <option key={o}>{o}</option>)}</select></div>
                <div><label className="lbl" htmlFor="f-leads">{d.fLeads}</label><select className="field" id="f-leads" name="leads">{d.leadsOpts.map((o) => <option key={o}>{o}</option>)}</select></div>
                <div className="full"><label className="lbl" htmlFor="f-crm">{d.fCrm}</label><select className="field" id="f-crm" name="crm">{d.crmOpts.map((o) => <option key={o}>{o}</option>)}</select></div>
                {/* Hidden from people; bots that fill it are dropped server-side. */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, border: 0, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }} />
                <input type="hidden" name="calc_estimate" value={fmt(extra)} />
                <div className="full yournum">
                  {d.yourNum} <b><span className="num">+{fmt(extra)}</span> {d.sar}</b> {d.bandPer}
                </div>
                <div className="full" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <button type="submit" className="btn" style={{ width: "100%" }} disabled={sending} aria-busy={sending}>{d.submit}</button>
                  {failed && (
                    <p role="alert" style={{ margin: 0, fontSize: 14, color: "#9b2c2c", textAlign: "center" }}>
                      {ar ? "ما قدرنا نرسل الطلب. جرّب مرة ثانية أو راسلنا على واتساب" : "We couldn't send your request. Try again or message us on WhatsApp"}
                    </p>
                  )}
                  <p style={{ margin: 0, fontSize: 13, color: "#5B6275", textAlign: "center" }}>{d.privacy}</p>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>

      <footer className="ftr">
        <div className="wrap">
          <div className="ftr-top">
            <div style={{ maxWidth: 380 }}>
              <Brand ar={ar} white />
              <p style={{ fontSize: 15, lineHeight: 1.8, margin: "16px 0 0" }}>{d.footDesc}</p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 56 }}>
              <nav aria-label={d.fc1}>
                <b>{d.fc1}</b>
                <a href="#diagnosis">{d.fl1}</a>
                <a href="#files">{d.fl2}</a>
                <a href="#calc">{d.nav5}</a>
              </nav>
              <nav aria-label={d.fc2}>
                <b>{d.fc2}</b>
                <a href="#faq">{d.fl3}</a>
                <a href="#faq">{d.fl4}</a>
                <a href="#files">{d.fl5}</a>
              </nav>
              <nav aria-label={d.fc3}>
                <b>{d.fc3}</b>
                <a href={`/${lang}/commerce`}>{d.fl6}</a>
                <a href="/privacy">{d.fl7}</a>
                <a href="mailto:info@reload.sa" className="num">info@reload.sa</a>
              </nav>
            </div>
          </div>
          <div className="ftr-bot"><span>{d.rights}</span><span>{d.made}</span></div>
        </div>
      </footer>
      <div className="mcta"><a className="btn" href="#book">{d.cta}</a></div>
    </div>
  );
}
