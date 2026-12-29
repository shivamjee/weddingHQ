"use client";

import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
} from "react";
import {
  WEDDING,
  countdown,
  googleCalendarUrl,
  type CardNames,
  type Countdown,
} from "@/lib/saveTheDate";
import { GALLERY, MONTAGE } from "./photos";
import s from "./saveTheDate.module.css";

// The jharokha card: maroon + antique gold + ivory, a Mughal arch frame, and a
// deep-rose heart to scratch. Story, one continuous take: the envelope opens and
// flies into the camera, confetti falls while your photos fly past (a
// cinema-intro fly-through), the palace doors arrive as the last frame, swing
// open, and the arch draws itself in. A gallery of every photo sits below.

type Stage = "envelope" | "intro" | "open";

// The whole timeline, in seconds after the seal is tapped. Single source:
// these are handed to the CSS as custom properties (see timelineVars).
const T = {
  envelopeZoom: 2.0, // card is out; envelope flies into the camera
  montage: 2.3, // first photo starts its flight
  stagger: 0.46, // gap between photos
  flight: 2.4, // one photo's flight, far → past the camera
  focus: 8.3, // the last photo (the ring) starts: flies in, holds, flies past
  focusFlight: 3.4, // …taking this long; the hold is in @keyframes flyFocus
  doorsIn: 10.8, // doors fly in as the final frame
  // The music is cued from doorsOpen (see MUSIC_PEAK_AT), so moving this keeps
  // the doors on the swell. It must stay below MUSIC_PEAK_AT.
  doorsOpen: 12.3, // …then swing open
  arch: 12.8, // arch lines draw in
  content: 13.2, // names, heart fade up
  done: 13.3, // montage unmounts, page scroll unlocks
};

// Nudges for guests who aren't sure what to do next, in seconds.
const PULSE_AFTER = 5; // the seal, then later the heart, starts pulsing
const TAP_HERE_AFTER = 10; // envelope still sealed: a hand taps the seal
const DATE_SHOW = 7.5; // the date alone on screen, before it shrinks into the heart
const PHOTOS_HINT_AFTER = 6; // date is in and nobody has scrolled: point at the photos

const timelineVars = {
  "--pulse-after": `${PULSE_AFTER}s`,
  "--t-tap-here": `${TAP_HERE_AFTER}s`,
  "--date-show": `${DATE_SHOW}s`,
  "--t-env-zoom": `${T.envelopeZoom}s`,
  "--t-doors-in": `${T.doorsIn}s`,
  "--t-doors-open": `${T.doorsOpen}s`,
  "--t-arch": `${T.arch}s`,
  "--t-content": `${T.content}s`,
} as CSSProperties;

// Freezes page scrolling while `locked`.
function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const html = document.documentElement;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = "";
    };
  }, [locked]);
}

export function SaveTheDate({
  names,
  icsPath,
  fromApp = false,
}: {
  /** The only thing that differs between the two versions of the card. */
  names: CardNames;
  icsPath: string;
  /** Opened from inside weddingHQ (`?from=app`): show a small way back.
   *  Guests arriving from a shared link never see it. */
  fromApp?: boolean;
}) {
  const [stage, setStage] = useState<Stage>("envelope");
  // Bumped by Replay: remounts the whole card so every CSS animation and the
  // scratch cover start fresh.
  const [run, setRun] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [muted, setMuted] = useState(false);
  const music = useRef<Music | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => music.current?.stop(), []);

  // No scrolling down into the gallery until the intro has played.
  useScrollLock(stage !== "open");

  function open() {
    if (stage !== "envelope") return;
    // Audio must start inside the tap itself or iOS keeps it silent.
    music.current ??= startMusic(MUSIC_PEAK_AT - T.doorsOpen, () => setMuted(true));
    window.scrollTo(0, 0);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return skip();
    setStage("intro");
    doneTimer.current = setTimeout(() => setStage("open"), T.done * 1000);
  }

  function skip() {
    if (doneTimer.current) clearTimeout(doneTimer.current);
    setSkipped(true);
    setStage("open");
  }

  // Back to the sealed envelope; the guest taps the seal again, and the music
  // restarts from the same point as the first time (doors on the swell).
  function replay() {
    if (doneTimer.current) clearTimeout(doneTimer.current);
    music.current?.stop();
    music.current = null;
    setMuted(false);
    setSkipped(false);
    setStage("envelope");
    setRun((r) => r + 1);
    window.scrollTo(0, 0);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    music.current?.setMuted(next);
  }

  const cls = [s.root, stage !== "envelope" && s.opened, skipped && s.skipped];
  return (
    <div key={run} className={cls.filter(Boolean).join(" ")} style={timelineVars}>
      <Main names={names} icsPath={icsPath} started={stage !== "envelope"} onReplay={replay} />
      {/* Covers the card until the doors have arrived over it. */}
      <div className={s.curtain} aria-hidden />
      {stage !== "open" && <Montage />}
      <Doors />
      {stage !== "open" && <Envelope names={names} opening={stage === "intro"} onOpen={open} />}
      {stage === "intro" && (
        <button type="button" className={s.skip} onClick={skip}>
          Skip
        </button>
      )}
      {stage !== "envelope" && (
        <button
          type="button"
          className={s.mute}
          onClick={toggleMute}
          aria-label={muted ? "Turn music on" : "Turn music off"}
        >
          <SpeakerIcon muted={muted} />
        </button>
      )}
      {stage === "open" && (
        <button
          type="button"
          className={s.replay}
          onClick={replay}
          aria-label="Watch the opening again"
        >
          <ReplayIcon />
        </button>
      )}
      {fromApp && (
        <Link href="/" className={s.back} aria-label="Back to weddingHQ">
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      )}
    </div>
  );
}

function ReplayIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 12a8 8 0 1 0 2.3-5.6" />
      <path d="M4 4v4.5h4.5" />
    </svg>
  );
}

// ─── Envelope ──────────────────────────────────────────────────────────────

function Envelope({
  names,
  opening,
  onOpen,
}: {
  names: CardNames;
  opening: boolean;
  onOpen: () => void;
}) {
  return (
    // A tap anywhere opens it, so nobody has to hit the seal exactly. The seal
    // stays the real <button> (keyboard, screen readers); its click bubbles here.
    <div className={`${s.envelopeStage} ${opening ? s.opening : ""}`} onClick={onOpen}>
      <div className={s.envelope}>
        {/* The card tucked inside — rises out once the flap is open. */}
        <div className={s.card}>
          <p className={s.cardEyebrow}>Save the Date</p>
          <p className={s.cardNames}>{names.shortNames}</p>
        </div>
        <div className={s.pocket} />
        <div className={s.flap}>
          <div className={s.flapFace} />
          <Beadwork />
          <div className={s.monogram} aria-hidden>
            <span>S</span>
            <span className={s.monoAmp}>&amp;</span>
            <span>S</span>
          </div>
          <p className={s.flapNames}>{names.shortNames}</p>
          <Divider />
          <svg className={s.lace} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <path
              d="M0 47 L50 82 L100 47"
              className={s.laceLine}
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M0 44 L50 78.5 L100 44"
              className={s.laceDots}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
        <button type="button" className={s.seal} aria-label="Open the envelope">
          <Seal names={names} />
        </button>
        <p className={s.tapHint}>Tap the seal to open</p>
        {/* Fades in after TAP_HERE_AFTER seconds, in place of the line above. */}
        <TapHand />
        <p className={s.tapHere} aria-hidden>
          Tap here
        </p>
      </div>
    </div>
  );
}

function TapHand() {
  return (
    <svg className={s.tapHand} viewBox="0 0 24 24" aria-hidden>
      <path d="M6 14V4a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82z" />
      <path d="M10 9v2.5M14 10v1.5M18 11v1" />
    </svg>
  );
}

function Seal({ names }: { names: CardNames }) {
  return (
    <svg viewBox="0 0 100 100" className={s.sealSvg} aria-hidden>
      <defs>
        <path id="sealRing" d="M50 50 m-33 0 a33 33 0 1 1 66 0 a33 33 0 1 1 -66 0" />
      </defs>
      <circle cx="50" cy="50" r="40" className={s.sealInner} />
      <text className={s.sealRingText}>
        <textPath href="#sealRing" startOffset="0" textLength="203" lengthAdjust="spacing">
          {`SAVE THE DATE · ${names.shortNames.toUpperCase()} ·`}
        </textPath>
      </text>
      <text x="50" y="59" textAnchor="middle" className={s.sealMono}>
        S&amp;S
      </text>
    </svg>
  );
}

// Fine gold "beadwork" in the flap's top corners. Deterministic positions
// (no Math.random) so server and client render match.
function Beadwork() {
  const dots = Array.from({ length: 60 }, (_, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const r = 3 + ((i * 7) % 22);
    // Rounded: server and browser trig differ in the last float digits,
    // which would otherwise be a hydration mismatch.
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      x: round(Math.abs(Math.cos(a)) * r),
      y: round(Math.abs(Math.sin(a)) * r * 0.9),
      size: 0.25 + ((i * 3) % 5) * 0.09,
    };
  });
  return (
    <svg
      className={s.beadwork}
      viewBox="0 0 100 40"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden
    >
      {dots.map((d, i) => (
        <g key={i}>
          <circle cx={d.x + 3} cy={d.y + 2} r={d.size} />
          <circle cx={97 - d.x} cy={d.y + 2} r={d.size} />
        </g>
      ))}
    </svg>
  );
}

function Divider() {
  return (
    <div className={s.divider} aria-hidden>
      <span />
      <svg viewBox="0 0 20 10" width="20" height="10">
        <path d="M10 1l3 4-3 4-3-4z" />
      </svg>
      <span />
    </div>
  );
}

// ─── Palace doors ──────────────────────────────────────────────────────────

function Doors() {
  return (
    <div className={s.doorsScene} aria-hidden>
      <div className={s.doors}>
        <div className={`${s.door} ${s.doorL}`}>
          <i className={s.knob} />
        </div>
        <div className={`${s.door} ${s.doorR}`}>
          <i className={s.knob} />
        </div>
      </div>
    </div>
  );
}

// ─── Montage: confetti + photos flying past the camera ────────────────────

// Hand-placed flight lanes (vw, vh, deg) so photos fan out around the centre
// rather than stacking. The last photo (the ring) ignores these: dead centre.
const LANES: [number, number, number][] = [
  [-22, -14, -6],
  [18, 10, 5],
  [-12, 16, -4],
  [24, -12, 7],
  [-26, 6, -8],
  [10, -18, 4],
  [-6, 14, -3],
  [20, -6, 6],
  [-18, 12, -5],
  [14, -16, 8],
  [-24, 4, -7],
  [8, 18, 3],
  [-14, -10, -4],
];
const CONFETTI_COLOURS = ["#c9a45c", "#e8cf8f", "#f4ead6", "#9b2240", "#2fa37c"];

function Montage() {
  return (
    <div className={s.montage} aria-hidden>
      {MONTAGE.map((p, i) => {
        const focus = i === MONTAGE.length - 1;
        const [x, y, r] = focus ? [0, 0, 0] : LANES[i % LANES.length];
        return (
          <figure
            key={p.src}
            className={`${s.flyer} ${p.h > p.w ? s.flyerTall : ""} ${focus ? s.flyerFocus : ""}`}
            style={
              {
                "--x": `${x}vw`,
                "--y": `${y}vh`,
                "--r": `${r}deg`,
                "--delay": `${focus ? T.focus : T.montage + i * T.stagger}s`,
                "--flight": `${focus ? T.focusFlight : T.flight}s`,
                aspectRatio: `${p.w} / ${p.h}`,
              } as CSSProperties
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- plain static files; preloaded while the envelope waits */}
            <img src={p.src} alt="" />
          </figure>
        );
      })}
      {Array.from({ length: 70 }, (_, i) => (
        <i
          key={i}
          className={s.confetti}
          style={
            {
              left: `${(i * 37) % 100}%`,
              background: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
              "--delay": `${T.envelopeZoom + (i % 14) * 0.28}s`,
              "--fall": `${3.2 + (i % 5) * 0.45}s`,
              "--sway": `${((i * 13) % 9) - 4}vw`,
              "--spin": `${(i % 2 ? 1 : -1) * (360 + (i % 4) * 180)}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

// ─── Main card ─────────────────────────────────────────────────────────────

function Main({
  names,
  icsPath,
  started,
  onReplay,
}: {
  names: CardNames;
  icsPath: string;
  started: boolean;
  onReplay: () => void;
}) {
  // hidden → showing (the date alone, full screen) → settled (date in the heart).
  const [date, setDate] = useState<"hidden" | "showing" | "settled">("hidden");
  const heart = useRef<HTMLDivElement>(null);
  const reveal = () => setDate((d) => (d === "hidden" ? "showing" : d));
  useScrollLock(date === "showing");

  // Nobody scratched? Reveal on the music's drop. Counted from the tap, since
  // the music is synced to that same clock (Main itself is mounted from the start).
  // If they're already down among the photos, wait until they come back up.
  useEffect(() => {
    if (!started || date !== "hidden") return;
    const revealIfAtTop = () => {
      if (window.scrollY < window.innerHeight / 4) reveal();
    };
    const t = setTimeout(() => {
      window.addEventListener("scroll", revealIfAtTop, { passive: true });
      revealIfAtTop();
    }, AUTO_REVEAL_AFTER_TAP * 1000);
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", revealIfAtTop);
    };
  }, [started, date]);

  // Date's in and they haven't scrolled: turn "Our moments" into a gold pointer
  // to the photos. Gone for good at the first scroll.
  const [photosHint, setPhotosHint] = useState(false);
  useEffect(() => {
    if (date !== "settled") return;
    const t = setTimeout(() => {
      if (window.scrollY < 40) setPhotosHint(true);
    }, PHOTOS_HINT_AFTER * 1000);
    const onScroll = () => {
      if (window.scrollY < 40) return;
      clearTimeout(t);
      setPhotosHint(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", onScroll);
    };
  }, [date]);

  function toPhotos(e: MouseEvent) {
    e.preventDefault();
    document.getElementById("moments")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <main className={s.main}>
      <div className={s.dust} aria-hidden>
        {Array.from({ length: 18 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 53) % 100}%`,
              animationDelay: `${(i * 1.3) % 11}s`,
              animationDuration: `${10 + (i % 5) * 2}s`,
            }}
          />
        ))}
      </div>

      <section className={s.hero}>
        <div className={s.arch}>
          <Arch />
          <div className={s.archContent}>
            <p className={s.eyebrow}>Save the Date</p>
            <h1 className={s.names}>
              <span>{names.partnerA}</span>
              <span className={s.amp}>&amp;</span>
              <span>{names.partnerB}</span>
            </h1>
            <p className={s.subline}>are getting married</p>
            <Divider />
            {/* Centred in whatever height the arch leaves, so a tall phone gets
                even space above and below rather than a gap at the bottom. */}
            <div className={s.revealGroup}>
              <ScratchHeart
                ref={heart}
                date={date}
                onReveal={reveal}
                onShowAgain={() => setDate("showing")}
              />
              {/* Fixed height so swapping the link for the venue and countdown doesn't shift the heart. */}
              <div className={s.panelSlot}>
                {date === "hidden" && (
                  <button type="button" className={s.revealLink} onClick={reveal}>
                    or tap to reveal
                  </button>
                )}
                {date === "settled" && (
                  <div className={s.panel}>
                    <p className={s.venue}>
                      {WEDDING.venue}, {WEDDING.city}
                    </p>
                    <p className={s.days}>Celebrations {names.days}</p>
                    <Timer />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        {/* Just below the arch, not inside it — inside, it sat on the plinth line.
            The slot is always there so revealing doesn't shift the arch. */}
        <div className={s.calSlot}>
          {date === "settled" && <CalendarButton names={names} icsPath={icsPath} />}
        </div>
        <div className={s.moreSlot}>
          <a
            href="#moments"
            className={`${s.moreHint} ${photosHint ? s.photosHint : ""}`}
            onClick={toPhotos}
          >
            {photosHint && (
              <span className={s.photoFan} aria-hidden>
                {GALLERY.slice(0, 3).map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element -- plain static files
                  <img key={p.src} src={p.src} alt="" />
                ))}
              </span>
            )}
            {photosHint ? "See our moments" : "Our moments"}
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </a>
        </div>
      </section>

      <Gallery onReplay={onReplay} />
      {date === "showing" && <DateShow names={names} heart={heart} onDone={() => setDate("settled")} />}
    </main>
  );
}

// Mughal arch, viewBox 0 0 100 160 — the container has the same 10:16 aspect,
// so nothing distorts. pathLength=1 lets the CSS "draw" each line in.
function Arch() {
  return (
    <svg className={s.archSvg} viewBox="0 0 100 160" aria-hidden>
      <path
        pathLength={1}
        className={s.archOuter}
        d="M3 160V64C3 41 16 27 34 20C42 17 47 14 50 9C53 14 58 17 66 20C84 27 97 41 97 64V160"
      />
      <path
        pathLength={1}
        className={s.archInner}
        d="M6.5 160V65C6.5 44 18.5 31 35.5 24.5C43 21.5 47.5 18.5 50 14.5C52.5 18.5 57 21.5 64.5 24.5C81.5 31 93.5 44 93.5 65V160"
      />
      <path
        className={s.archDots}
        d="M10 158V66C10 47 21 35 37 29C44 26 48 23.5 50 20.5C52 23.5 56 26 63 29C79 35 90 47 90 66V158"
      />
      {/* Plinth the arch stands on. */}
      <path pathLength={1} className={s.archOuter} d="M0 159.6H100" />
      <path pathLength={1} className={s.archInner} d="M1.5 157.6H98.5" />
      {/* Kalash finial on the apex. */}
      <g className={s.finial}>
        <path d="M50 1.2c1.3 1.7 1.3 3.2 0 4.9c-1.3-1.7-1.3-3.2 0-4.9z" />
        <path d="M47.6 7.2h4.8" />
      </g>
    </svg>
  );
}

// Heart outline (viewBox 0 0 100 90). Used for the CSS mask (scratch layer
// and ivory card beneath) and the visible hairline on top — one shape, three uses.
const HEART =
  "M50 88C20 66 0 48 0 26 0 11 11 0 25 0c11 0 20 6 25 15C55 6 64 0 75 0c14 0 25 11 25 26 0 22-20 40-50 62Z";
const HEART_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 90'><path d='${HEART}'/></svg>`,
)}")`;

function HeartDate() {
  return (
    <div className={s.heartDate}>
      <span className={s.weekday}>{WEDDING.weekdayLabel}</span>
      <span className={s.dateDay}>8 December</span>
      <span className={s.dateYear}>2027</span>
    </div>
  );
}

// The reveal: the heart grows out of the card until the date, venue and countdown are
// all there is on screen, then shrinks back into place. It's the same heart
// drawn larger (every size inside is a fraction of --w), so it lands exactly.
function DateShow({
  names,
  heart,
  onDone,
}: {
  names: CardNames;
  heart: RefObject<HTMLDivElement | null>;
  onDone: () => void;
}) {
  const big = useRef<HTMLDivElement>(null);

  // Where the small heart sits relative to the big one, for the CSS animation.
  // offset* rather than a rect for the big one: those ignore the animation itself.
  useLayoutEffect(() => {
    const el = big.current;
    const small = heart.current;
    if (!el || !small) return;
    const to = small.getBoundingClientRect();
    const x = to.left + to.width / 2 - (el.offsetLeft + el.offsetWidth / 2);
    const y = to.top + to.height / 2 - (el.offsetTop + el.offsetHeight / 2);
    const scale = small.offsetWidth / el.offsetWidth;
    el.style.setProperty("--in-card", `translate(${x}px, ${y}px) scale(${scale})`);
  }, [heart]);

  return (
    // Hidden from screen readers: the card underneath says the same thing.
    <div className={s.dateShow} onClick={onDone} aria-hidden>
      <div ref={big} className={`${s.heart} ${s.heartBig}`} onAnimationEnd={onDone}>
        <div className={s.heartFill} style={{ maskImage: HEART_MASK, WebkitMaskImage: HEART_MASK }}>
          <HeartDate />
        </div>
        <HeartLine />
      </div>
      <div className={s.dateShowTimer}>
        <p className={s.showVenue}>{WEDDING.venue}</p>
        <p className={s.showCity}>{WEDDING.city}</p>
        <p className={s.showDays}>Celebrations {names.days}</p>
        <Timer />
      </div>
    </div>
  );
}

function HeartLine({ className = "" }: { className?: string }) {
  return (
    <svg className={`${s.heartLine} ${className}`} viewBox="-2 -2 104 94" aria-hidden>
      <path d={HEART} />
    </svg>
  );
}

function ScratchHeart({
  ref,
  date,
  onReveal,
  onShowAgain,
}: {
  ref: RefObject<HTMLDivElement | null>;
  date: "hidden" | "showing" | "settled";
  onReveal: () => void;
  onShowAgain: () => void;
}) {
  // Pulses to say "this is next" until they touch it.
  const [touched, setTouched] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Ref, not an effect dependency — re-running the effect would repaint the cover.
  const onRevealRef = useRef(onReveal);
  useEffect(() => {
    onRevealRef.current = onReveal;
  });

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);

    // Deep-rose velvet, from the --cover-* colours in the CSS.
    const css = getComputedStyle(c);
    const g = ctx.createRadialGradient(
      width * 0.35,
      height * 0.3,
      4,
      width / 2,
      height / 2,
      width * 0.75,
    );
    g.addColorStop(0, css.getPropertyValue("--cover-1").trim());
    g.addColorStop(0.6, css.getPropertyValue("--cover-2").trim());
    g.addColorStop(1, css.getPropertyValue("--cover-3").trim());
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(244, 234, 214, 0.12)";
    for (let y = 6; y < height; y += 11) {
      for (let x = (y / 11) % 2 ? 6 : 11.5; x < width; x += 11) {
        ctx.beginPath();
        ctx.arc(x, y, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = css.getPropertyValue("--cover-ink").trim();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `italic 500 ${Math.round(height * 0.12)}px ${css.fontFamily}`;
    ctx.fillText("Scratch to Reveal", width / 2, height * 0.42);

    // Brush.
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(28, width * 0.16);

    let last: { x: number; y: number } | null = null;
    let strokes = 0;
    const pos = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    // Share of the canvas cleared. The heart fills ~70% of its box and the
    // corners outside it are never scratched, so 0.4 here ≈ 55–60% of the heart.
    const cleared = () => {
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let clear = 0;
      let total = 0;
      for (let i = 3; i < data.length; i += 64) {
        total++;
        if (data[i] < 128) clear++;
      }
      return clear / total;
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x + 0.1, p.y);
      ctx.stroke();
      last = p;
      if (++strokes % 8 === 0 && cleared() > 0.4) onRevealRef.current();
    };
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId);
      last = pos(e);
      move(e);
    };
    const up = () => {
      last = null;
      if (cleared() > 0.4) onRevealRef.current();
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={[
        s.heart,
        date === "hidden" && !touched && s.heartWaiting,
        date === "settled" && s.heartRevealed,
      ]
        .filter(Boolean)
        .join(" ")}
      onPointerDown={() => setTouched(true)}
    >
      <HeartLine className={s.heartRing} />
      <HeartLine className={s.heartRing} />
      <div className={s.heartFill} style={{ maskImage: HEART_MASK, WebkitMaskImage: HEART_MASK }}>
        <HeartDate />
        <canvas
          ref={canvas}
          className={`${s.scratchCanvas} ${date === "hidden" ? "" : s.scratchGone}`}
          aria-hidden
        />
      </div>
      <HeartLine />
      {/* Once the date is in, tapping the heart plays the full-screen reveal again. */}
      {date === "settled" && (
        <button
          type="button"
          className={s.heartAgain}
          onClick={onShowAgain}
          aria-label="Show the date full screen again"
        />
      )}
    </div>
  );
}

// ─── Gallery ───────────────────────────────────────────────────────────────

// A grid of every photo. Tapping one opens it full screen in a strip you can
// swipe (native scroll + CSS snap, so the feel is the phone's own) or step
// through with the buttons or arrow keys.
function Gallery({ onReplay }: { onReplay: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [viewing, setViewing] = useState(false);

  // A <dialog> doesn't stop the page behind it scrolling on iOS.
  useScrollLock(viewing);

  function show(i: number) {
    dialog.current?.showModal();
    setViewing(true);
    if (strip.current) strip.current.scrollLeft = i * strip.current.clientWidth;
    setAt(i);
  }

  function go(i: number) {
    const el = strip.current;
    if (el && i >= 0 && i < GALLERY.length)
      el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  return (
    <section id="moments" className={s.gallery}>
      <p className={s.eyebrow}>Our moments</p>
      <Divider />
      <div className={s.grid}>
        {GALLERY.map((p, i) => (
          <button
            key={p.src}
            type="button"
            className={s.thumb}
            onClick={() => show(i)}
            aria-label={`Open photo ${i + 1} of ${GALLERY.length}: ${p.caption}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- plain static files, lazily loaded */}
            <img src={p.src} alt="" width={p.w} height={p.h} loading="lazy" decoding="async" />
            <span className={s.caption}>{p.caption}</span>
          </button>
        ))}
      </div>
      <button type="button" className={s.replayLink} onClick={onReplay}>
        Watch the opening again
      </button>

      {/* Native <dialog>: focus trap and Esc to close for free. */}
      <dialog
        ref={dialog}
        className={s.lightbox}
        aria-label="Photo viewer"
        onClose={() => setViewing(false)}
        onClick={(e) => {
          // Tapping the dark space around a photo closes it, like most viewers.
          if ((e.target as HTMLElement).dataset.backdrop) dialog.current?.close();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(at + 1);
          if (e.key === "ArrowLeft") go(at - 1);
        }}
      >
        <button
          type="button"
          className={s.lightboxClose}
          onClick={() => dialog.current?.close()}
          aria-label="Close photo"
        >
          &times;
        </button>
        <div
          ref={strip}
          className={s.lightboxStrip}
          onScroll={(e) =>
            setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))
          }
        >
          {GALLERY.map((p) => (
            <div key={p.src} className={s.lightboxSlide} data-backdrop="1">
              {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
              <img src={p.src} alt="" loading="lazy" decoding="async" />
              <p className={s.caption}>{p.caption}</p>
            </div>
          ))}
        </div>
        <div className={s.lightboxBar}>
          <button
            type="button"
            onClick={() => go(at - 1)}
            disabled={at === 0}
            aria-label="Previous photo"
          >
            &lsaquo;
          </button>
          <span aria-live="polite">
            {at + 1} / {GALLERY.length}
          </span>
          <button
            type="button"
            onClick={() => go(at + 1)}
            disabled={at === GALLERY.length - 1}
            aria-label="Next photo"
          >
            &rsaquo;
          </button>
        </div>
      </dialog>
    </section>
  );
}

function Timer() {
  const [left, setLeft] = useState<Countdown>(() => countdown(new Date()));
  useEffect(() => {
    const id = setInterval(() => setLeft(countdown(new Date())), 1000);
    return () => clearInterval(id);
  }, []);
  const cells: [number, string][] = [
    [left.days, "Days"],
    [left.hours, "Hours"],
    [left.minutes, "Minutes"],
    [left.seconds, "Seconds"],
  ];
  return (
    <div className={s.timer} role="timer" aria-label="Countdown to the wedding">
      {cells.map(([n, label]) => (
        <div key={label} className={s.timerCell}>
          <span className={s.tileNum}>{label === "Days" ? n : String(n).padStart(2, "0")}</span>
          <span className={s.tileLabel}>{label}</span>
        </div>
      ))}
    </div>
  );
}

function CalendarButton({ names, icsPath }: { names: CardNames; icsPath: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={s.cal}>
      <button
        type="button"
        className={s.calBtn}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
      >
        Add to calendar
      </button>
      {open && (
        <div className={s.calMenu} role="menu">
          <a role="menuitem" href={icsPath} onClick={() => setOpen(false)}>
            Apple Calendar
          </a>
          <a
            role="menuitem"
            href={googleCalendarUrl(names)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            Google Calendar
          </a>
        </div>
      )}
    </div>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {muted ? (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      ) : (
        <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
      )}
    </svg>
  );
}

// ─── Music ─────────────────────────────────────────────────────────────────
// A royalty-free track (Pixabay licence: free, no attribution required) served
// from public/. Plays MUSIC_PLAYS times, fades in over 3s. iOS ignores HTMLAudioElement.volume,
// so the fade goes through a Web Audio gain node. If the file is missing or
// playback is refused, the page simply stays silent.

// First 1:10 of the track (fade-out at the end so the second play starts cleanly),
// AAC at 96 kbps (~850 KB) — re-encoded from the 256 kbps MP3 download.
const MUSIC_SRC = "/save-the-date/music.m4a";
const MUSIC_VOLUME = 0.8;
const MUSIC_PLAYS = 2; // then it stops, about 2¼ minutes after the tap
// Seconds into the track where it swells. Playback starts this far minus
// T.doorsOpen into the file, so the doors swing open on the swell.
const MUSIC_PEAK_AT = 16;
// Seconds into the track where the beat drops back in after a near-silent dip
// (~33.5–34.5s). The heart auto-reveals here if nobody has scratched it —
// about 18s after the card appears.
const MUSIC_DROP_AT = 35;
const AUTO_REVEAL_AFTER_TAP = MUSIC_DROP_AT - (MUSIC_PEAK_AT - T.doorsOpen);

type Music = { setMuted: (m: boolean) => void; stop: () => void };

function startMusic(offsetSeconds: number, onFinished: () => void): Music {
  const el = new Audio(MUSIC_SRC);
  // Seek once the file's length is known, adding however long loading took,
  // so the music stays in step with the animation clock started by the tap.
  const tappedAt = performance.now();
  el.addEventListener(
    "loadedmetadata",
    () => {
      el.currentTime = Math.max(0, offsetSeconds + (performance.now() - tappedAt) / 1000);
    },
    { once: true },
  );

  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const ctx = AC ? new AC() : null;
  if (ctx) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 3);
    ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination);
  }
  el.play().catch(() => {});

  let muted = false;
  let played = 0;
  el.addEventListener("ended", () => {
    if (++played < MUSIC_PLAYS) {
      el.play().catch(() => {}); // restarts from the beginning
      return;
    }
    // Finished counts as muted, so switching apps and back doesn't restart it.
    // The speaker button then plays it all again.
    played = 0;
    muted = true;
    onFinished();
  });
  const onVis = () => {
    if (document.hidden) el.pause();
    else if (!muted) el.play().catch(() => {});
  };
  document.addEventListener("visibilitychange", onVis);

  return {
    setMuted(m) {
      muted = m;
      if (m) el.pause();
      else {
        ctx?.resume();
        el.play().catch(() => {});
      }
    },
    stop() {
      document.removeEventListener("visibilitychange", onVis);
      el.pause();
      ctx?.close();
    },
  };
}
