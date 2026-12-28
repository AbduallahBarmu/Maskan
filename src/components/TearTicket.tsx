'use client';

/*
 * TearTicket, from React Bits by David Haz - https://reactbits.dev
 * MIT + Commons Clause License, Copyright (c) David Haz
 *
 * Changed for Maskan: the site's colors, any drawing as artwork, and a press on the stub counts
 * as tearing it. It moves for "reduce motion" too, as all our buttons do: the owner's choice.
 */

import {
  type CSSProperties,
  type PointerEvent as StubEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion, useMotionTemplate, useSpring, useTransform } from 'motion/react';

const TILT_SPRING = { stiffness: 220, damping: 24, mass: 0.6 };
const GRAVITY = 2400;
/** Seconds a snapped paper fibre takes to pull back. */
const RETRACT = 0.17;
const RADIUS = 16;
const HOLES = 12;
const HOLE_SIZE = 6;
const NOTCH = 3;
/** How far a paper bridge stretches before it snaps, in px. */
const STRETCH = 30;
const RESISTANCE = 0.45;
const TILT_MAX = 9;
const TILT_REACH = 260;
const PARALLAX = 6;
/** A pointer that moved less than this, in px, pressed the stub and did not pull it. */
const PRESS = 6;

interface Point {
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const f = (n: number) => n.toFixed(2);

/** The cut line of both pieces, and the paper bridges between the holes. */
function buildGeometry(W: number, H: number, S: number, vertical: boolean) {
  const main = vertical ? H : W;
  const cross = vertical ? W : H;
  const x = main - S;
  const R = RADIUS;
  const bridge = Math.max(2, (cross - 2 * NOTCH - HOLES * HOLE_SIZE) / (HOLES + 1));
  const at = (u: number, v: number): Point => (vertical ? { x: v, y: u } : { x: u, y: v });
  const pt = (u: number, v: number) => (vertical ? `${f(v)},${f(u)}` : `${f(u)},${f(v)}`);
  const arc = (r: number, sweep: number, u: number, v: number) =>
    `A${f(r)},${f(r)} 0 0 ${vertical ? 1 - sweep : sweep} ${pt(u, v)}`;

  const bridges = Array.from({ length: HOLES + 1 }, (_, i) => {
    const y0 = NOTCH + i * (bridge + HOLE_SIZE);
    return { y0, y1: y0 + bridge, mid: y0 + bridge / 2, ...at(x, y0 + bridge / 2) };
  });

  const bodyEdge = `L${pt(R, cross)}${arc(R, 1, 0, cross - R)}L${pt(0, R)}${arc(R, 1, R, 0)}`;
  const stubEdge = `L${pt(main - R, 0)}${arc(R, 1, main, R)}L${pt(main, cross - R)}${arc(R, 1, main - R, cross)}L${pt(x + NOTCH, cross)}${arc(NOTCH, 0, x, cross - NOTCH)}`;

  let body = `M${pt(R, 0)}L${pt(x - NOTCH, 0)}${arc(NOTCH, 0, x, NOTCH)}`;
  bridges.forEach((b, i) => {
    body += `L${pt(x, b.y1)}`;
    if (i < HOLES) body += arc(HOLE_SIZE / 2, 0, x, b.y1 + HOLE_SIZE);
  });
  body += `${arc(NOTCH, 0, x - NOTCH, cross)}${bodyEdge}Z`;

  let stub = `M${pt(x + NOTCH, 0)}${stubEdge}`;
  for (let i = HOLES; i >= 0; i -= 1) {
    stub += `L${pt(x, bridges[i].y0)}`;
    if (i > 0) stub += arc(HOLE_SIZE / 2, 0, x, bridges[i].y0 - HOLE_SIZE);
  }
  stub += `${arc(NOTCH, 0, x + NOTCH, 0)}Z`;

  return {
    vertical,
    cross,
    body,
    stub,
    bridges,
    ends: [
      { ...at(x, NOTCH), v: NOTCH },
      { ...at(x, cross - NOTCH), v: cross - NOTCH },
    ],
    bodyOutline: `M${pt(x, cross - NOTCH)}${arc(NOTCH, 0, x - NOTCH, cross)}${bodyEdge}L${pt(x - NOTCH, 0)}${arc(NOTCH, 0, x, NOTCH)}`,
    stubOutline: `M${pt(x, NOTCH)}${arc(NOTCH, 0, x + NOTCH, 0)}${stubEdge}`,
  };
}

type Phase = 'idle' | 'held' | 'free' | 'drop' | 'return';

/** Everything that moves. Kept out of React: it changes on every frame. */
const atRest = () => ({
  raf: 0,
  last: 0,
  phase: 'idle' as Phase,
  /** The pointer that holds the stub. */
  id: null as number | null,
  sign: 1,
  hinge: { x: 0, y: 0 },
  hingeV: 0,
  grab: { x: 0, y: 0 },
  start: { x: 0, y: 0 },
  point: { x: 0, y: 0 },
  a0: 0,
  theta: 0,
  thetaV: 0,
  sx: 0,
  sy: 0,
  vx: 0,
  vy: 0,
  spin: 0,
  pvx: 0,
  pvy: 0,
  pt: 0,
  fade: 1,
  age: 0,
  bx: 0,
  bv: 0,
  snapped: [] as boolean[],
  snapAt: [] as number[],
  span: [] as number[],
});

/**
 * A paper ticket with a stub that tears off along its holes. It leans toward the pointer.
 * The stub is for pointers only: give the body a link that does the same as `onTear`.
 */
export function TearTicket({
  children,
  stub,
  art,
  orientation = 'horizontal',
  width,
  height,
  stubSize,
  rotate = 4,
  className = '',
  onTear,
}: {
  /** On the body, over the artwork. */
  children: ReactNode;
  stub: ReactNode;
  art: ReactNode;
  /** Horizontal has the stub at the end, vertical at the bottom. */
  orientation?: 'horizontal' | 'vertical';
  /** In px. The ticket gets smaller with its parent, never bigger. */
  width: number;
  height: number;
  /** The stub's width when horizontal, its height when vertical. */
  stubSize: number;
  /** How the ticket lies, in degrees. */
  rotate?: number;
  className?: string;
  /** Once the stub is off, or was pressed. */
  onTear: () => void;
}) {
  const vertical = orientation === 'vertical';
  /** Radians of pull at which the last bridge gives way. Less upright: a phone has little room to pull. */
  const tearAngle = ((vertical ? 18 : 30) * Math.PI) / 180;
  const [used, setUsed] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [fit, setFit] = useState(1);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const stubRef = useRef<HTMLDivElement>(null);
  const fibres = useRef<(SVGPathElement | null)[]>([]);
  const sim = useRef(atRest());
  const geo = useMemo(
    () => buildGeometry(width, height, stubSize, vertical),
    [width, height, stubSize, vertical],
  );

  const tiltX = useSpring(0, TILT_SPRING);
  const tiltY = useSpring(0, TILT_SPRING);
  const plane = useMotionTemplate`perspective(1000px) rotate(${rotate}deg) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
  const depth = PARALLAX / TILT_MAX;
  const artX = useTransform(tiltY, (v) => -v * depth);
  const artY = useTransform(tiltX, (v) => v * depth);
  const artMove = useMotionTemplate`translate(${artX}px, ${artY}px)`;
  const inkX = useTransform(tiltY, (v) => v * depth * 0.22);
  const inkY = useTransform(tiltX, (v) => -v * depth * 0.22);
  const ink = useMotionTemplate`translate(${inkX}px, ${inkY}px)`;

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setFit(Math.min(1, el.clientWidth / width) || 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  /** Draws the pieces and the fibres between them. True while a fibre still pulls back. */
  const paint = (now: number) => {
    const s = sim.current;
    if (stubRef.current) {
      stubRef.current.style.transform = `translate(${f(s.sx)}px, ${f(s.sy)}px) rotate(${((s.theta * s.sign * 180) / Math.PI).toFixed(3)}deg)`;
      stubRef.current.style.opacity = s.fade.toFixed(3);
    }
    if (bodyRef.current)
      bodyRef.current.style.transform = `translate${vertical ? 'Y' : 'X'}(${f(s.bx)}px)`;
    const cos = Math.cos(s.theta * s.sign);
    const sin = Math.sin(s.theta * s.sign);
    const lx = vertical ? 1.6 : 0;
    const ly = vertical ? 0 : 1.6;
    let busy = false;
    geo.bridges.forEach((b, i) => {
      const near = fibres.current[i * 2];
      const far = fibres.current[i * 2 + 1];
      if (!near || !far) return;
      const show = (opacity: string, strokeWidth = '') => {
        for (const el of [near, far]) Object.assign(el.style, { opacity, strokeWidth });
      };
      const dx = b.x - s.hinge.x;
      const dy = b.y - s.hinge.y;
      const tx = s.hinge.x + dx * cos - dy * sin + s.sx;
      const ty = s.hinge.y + dx * sin + dy * cos + s.sy;
      const ox = b.x + (vertical ? 0 : s.bx);
      const oy = b.y + (vertical ? s.bx : 0);
      const gx = tx - ox;
      const gy = ty - oy;
      const gap = Math.hypot(gx, gy);
      const live = s.phase !== 'idle';
      if (!s.snapped[i]) {
        if (!live || gap < 0.35) return show('0');
        const sag = gap * 0.18;
        const mx = (vertical ? sag : 0) + gx / 2;
        const my = (vertical ? 0 : sag) + gy / 2;
        near.setAttribute(
          'd',
          `M${f(ox - lx)},${f(oy - ly)}Q${f(ox - lx + mx)},${f(oy - ly + my)} ${f(tx - lx)},${f(ty - ly)}`,
        );
        far.setAttribute(
          'd',
          `M${f(ox + lx)},${f(oy + ly)}Q${f(ox + lx + gx - mx)},${f(oy + ly + gy - my)} ${f(tx + lx)},${f(ty + ly)}`,
        );
        show('1', f(1.7 - 1.15 * clamp(gap / STRETCH, 0, 1)));
        s.span[i] = gap;
        return;
      }
      const t = (now - s.snapAt[i]) / 1000 / RETRACT;
      if (!live || t >= 1) return show('0');
      busy = true;
      const left = (1 - t) * (1 - t);
      const len = (s.span[i] || STRETCH) * 0.5 * left;
      const ux = gap > 0.01 ? gx / gap : 1;
      const uy = gap > 0.01 ? gy / gap : 0;
      near.setAttribute('d', `M${f(ox)},${f(oy)}L${f(ox + ux * len)},${f(oy + uy * len)}`);
      far.setAttribute('d', `M${f(tx)},${f(ty)}L${f(tx - ux * len)},${f(ty - uy * len)}`);
      show(left.toFixed(2), '0.9');
    });
    return busy;
  };

  const step = (now: number) => {
    const s = sim.current;
    const dt = clamp((now - s.last) / 1000, 0.001, 0.034);
    s.last = now;
    const ease = (seconds: number) => 1 - Math.exp(-dt / seconds);
    if (s.phase === 'held') {
      const intact = geo.bridges.filter((_, i) => !s.snapped[i]).length;
      const follow = 0.92 * (1 - (RESISTANCE * intact) / geo.bridges.length);
      const a = Math.atan2(s.point.y - s.hinge.y, s.point.x - s.hinge.x);
      const want = clamp(wrap(a - s.a0) * s.sign * follow, 0, tearAngle + 0.1);
      s.theta += (want - s.theta) * ease(0.035);
      const mx = s.point.x - s.start.x;
      const my = s.point.y - s.start.y;
      const away = clamp((vertical ? my : mx) * 0.05, -2, 4);
      const side = clamp((vertical ? mx : my) * 0.05, -3, 3);
      s.sx += ((vertical ? side : away) - s.sx) * ease(0.05);
      s.sy += ((vertical ? away : side) - s.sy) * ease(0.05);
      const slack = Math.hypot(s.sx, s.sy);
      let left = 0;
      geo.bridges.forEach((b, i) => {
        if (s.snapped[i]) return;
        const d = Math.abs(b.mid - s.hingeV);
        if (2 * d * Math.sin(s.theta / 2) + slack > STRETCH || s.theta >= tearAngle) {
          s.snapped[i] = true;
          s.snapAt[i] = now;
          s.bv -= 560 / geo.bridges.length;
        } else left += 1;
      });
      if (left === 0) {
        s.phase = 'free';
        s.bv -= 150;
      }
    } else if (s.phase === 'free') {
      const cos = Math.cos(s.theta * s.sign);
      const sin = Math.sin(s.theta * s.sign);
      const gx = s.grab.x - s.hinge.x;
      const gy = s.grab.y - s.hinge.y;
      s.sx += (s.point.x - s.hinge.x - (gx * cos - gy * sin) - s.sx) * ease(0.045);
      s.sy += (s.point.y - s.hinge.y - (gx * sin + gy * cos) - s.sy) * ease(0.045);
      const hang = tearAngle * 0.55 + clamp(s.pvx * 0.0009 * s.sign, -0.3, 0.3);
      s.theta += (hang - s.theta) * ease(0.12);
    } else if (s.phase === 'drop') {
      s.age += dt;
      s.vy += GRAVITY * dt;
      s.sx += s.vx * dt;
      s.sy += s.vy * dt;
      s.theta += s.spin * dt;
      if (s.age > 0.16) s.fade = clamp(1 - (s.age - 0.16) / 0.42, 0, 1);
      if (s.fade <= 0) {
        s.phase = 'idle';
        setUsed(true);
        onTear();
      }
    } else if (s.phase === 'return') {
      s.thetaV += (-300 * s.theta - 24 * s.thetaV) * dt;
      s.theta += s.thetaV * dt;
      s.sx -= s.sx * ease(0.07);
      s.sy -= s.sy * ease(0.07);
      if (
        Math.abs(s.theta) < 0.0008 &&
        Math.abs(s.thetaV) < 0.01 &&
        Math.hypot(s.sx, s.sy) < 0.05
      ) {
        const { bx, bv, last } = s;
        Object.assign(s, atRest(), { bx, bv, last });
      }
    }
    s.bv += (-520 * s.bx - 30 * s.bv) * dt;
    s.bx += s.bv * dt;
    const busy = paint(now);
    if (s.phase !== 'idle' || Math.abs(s.bx) > 0.02 || Math.abs(s.bv) > 0.5 || busy) {
      s.raf = requestAnimationFrame(step);
    } else {
      Object.assign(s, { bx: 0, bv: 0, raf: 0 });
      paint(now);
    }
  };

  const run = () => {
    const s = sim.current;
    if (s.raf) return;
    s.last = performance.now();
    s.raf = requestAnimationFrame(step);
  };

  const reset = () => {
    cancelAnimationFrame(sim.current.raf);
    sim.current = atRest();
    paint(0);
  };

  // Next keeps a page she leaves, hidden, for when she goes back: then the ticket is whole again.
  const resetRef = useRef(reset);
  useLayoutEffect(() => {
    resetRef.current = reset;
  });
  useLayoutEffect(
    () => () => {
      resetRef.current();
      setUsed(false);
      setGrabbing(false);
    },
    [],
  );

  const local = (e: StubEvent): Point => {
    const r = stageRef.current!.getBoundingClientRect();
    const k = r.width / width || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  };

  const onStubDown = (e: StubEvent<HTMLDivElement>) => {
    if (used || e.button !== 0 || sim.current.id !== null || sim.current.phase === 'drop') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (sim.current.phase === 'return' && sim.current.snapped.some(Boolean)) reset();
    const s = sim.current;
    const p = local(e);
    Object.assign(s, {
      id: e.pointerId,
      start: p,
      point: p,
      pt: performance.now(),
      pvx: 0,
      pvy: 0,
    });
    if (s.theta < 0.01) {
      // It hangs on the end farther from her hand.
      const far = (vertical ? p.x : p.y) < geo.cross / 2;
      const end = geo.ends[far ? 1 : 0];
      s.sign = (far ? 1 : -1) * (vertical ? -1 : 1);
      s.hinge = { x: end.x, y: end.y };
      s.hingeV = end.v;
      e.currentTarget.style.transformOrigin = `${end.x}px ${end.y}px`;
    }
    const cos = Math.cos(-s.theta * s.sign);
    const sin = Math.sin(-s.theta * s.sign);
    const ux = p.x - s.sx - s.hinge.x;
    const uy = p.y - s.sy - s.hinge.y;
    s.grab = { x: s.hinge.x + ux * cos - uy * sin, y: s.hinge.y + ux * sin + uy * cos };
    s.a0 = Math.atan2(s.grab.y - s.hinge.y, s.grab.x - s.hinge.x) - (s.theta * s.sign) / 0.92;
    s.phase = 'held';
    s.thetaV = 0;
    tiltX.set(0);
    tiltY.set(0);
    setGrabbing(true);
    run();
  };

  const onStubMove = (e: StubEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (s.id !== e.pointerId) return;
    const p = local(e);
    const now = performance.now();
    const dt = Math.max(0.004, (now - s.pt) / 1000);
    s.pvx += ((p.x - s.point.x) / dt - s.pvx) * 0.35;
    s.pvy += ((p.y - s.point.y) / dt - s.pvy) * 0.35;
    s.pt = now;
    s.point = p;
  };

  const onStubUp = (e: StubEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (s.id !== e.pointerId) return;
    s.id = null;
    setGrabbing(false);
    const letGo = e.type === 'pointerup';
    const p = letGo ? local(e) : s.point;
    if (letGo && Math.hypot(p.x - s.start.x, p.y - s.start.y) < PRESS && s.phase === 'held') {
      s.phase = 'return';
      onTear();
    } else if (s.phase === 'free' && letGo) {
      const still = performance.now() - s.pt > 80;
      s.vx = still ? 0 : clamp(s.pvx, -1600, 1600);
      s.vy = still ? 0 : clamp(s.pvy, -1600, 1200);
      s.spin = clamp(s.vx * 0.004, -6, 6) + 1.2 * s.sign;
      s.age = 0;
      s.phase = 'drop';
    } else {
      s.phase = 'return';
    }
    run();
  };

  useEffect(() => {
    const flat = () => {
      tiltX.set(0);
      tiltY.set(0);
    };
    const move = (e: PointerEvent) => {
      const el = rootRef.current;
      if (!el || e.pointerType === 'touch' || sim.current.id !== null) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const dx = e.clientX - r.left - r.width / 2;
      const dy = e.clientY - r.top - r.height / 2;
      const distance = Math.hypot(
        Math.max(0, Math.abs(dx) - r.width / 2),
        Math.max(0, Math.abs(dy) - r.height / 2),
      );
      const near = 1 - clamp(distance / TILT_REACH, 0, 1);
      const strength = TILT_MAX * near * near * (3 - 2 * near);
      tiltY.set(clamp(dx / (r.width / 2 + TILT_REACH * 0.4), -1, 1) * strength);
      tiltX.set(-clamp(dy / (r.height / 2 + TILT_REACH * 0.4), -1, 1) * strength);
    };
    window.addEventListener('pointermove', move);
    document.documentElement.addEventListener('pointerleave', flat);
    window.addEventListener('blur', flat);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', flat);
      window.removeEventListener('blur', flat);
    };
  }, [tiltX, tiltY]);

  return (
    <div
      ref={rootRef}
      className={`tear-ticket ${orientation} ${className}`}
      data-used={used || undefined}
      data-grabbing={grabbing || undefined}
      style={
        {
          '--tt-w': `${width}px`,
          '--tt-h': `${height}px`,
          '--tt-stub': `${stubSize}px`,
          '--tt-fit': fit,
          aspectRatio: `${width} / ${height}`,
        } as CSSProperties
      }
    >
      <div ref={stageRef} className="tt-stage">
        <motion.div className="tt-plane" style={{ transform: plane }}>
          <div ref={bodyRef} className="tt-piece">
            <svg className="tt-edge" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
              <path d={geo.bodyOutline} />
            </svg>
            <div className="tt-paper" style={{ clipPath: `path('${geo.body}')` }}>
              <div className="tt-art">
                <motion.div className="tt-image" style={{ transform: artMove }}>
                  {art}
                </motion.div>
              </div>
              <motion.div className="tt-content" style={{ transform: ink }}>
                {children}
              </motion.div>
            </div>
          </div>
          <svg className="tt-fibres" aria-hidden="true">
            {geo.bridges.flatMap((_, i) =>
              [i * 2, i * 2 + 1].map((n) => (
                <path
                  key={n}
                  ref={(el) => {
                    fibres.current[n] = el;
                  }}
                />
              )),
            )}
          </svg>
          <div
            ref={stubRef}
            className="tt-piece tt-piece-stub"
            onPointerDown={onStubDown}
            onPointerMove={onStubMove}
            onPointerUp={onStubUp}
            onPointerCancel={onStubUp}
            onLostPointerCapture={onStubUp}
            onDragStart={(e) => e.preventDefault()}
          >
            <svg className="tt-edge" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
              <path d={geo.stubOutline} />
            </svg>
            <div className="tt-paper" style={{ clipPath: `path('${geo.stub}')` }}>
              <div className="tt-stub">{stub}</div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
