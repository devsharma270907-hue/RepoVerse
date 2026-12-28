import { useEffect, useRef } from 'react';

interface Node3D {
  x: number;
  y: number;
  z: number;
  label?: string;
  accent?: boolean;
  size: number;
}

interface Edge3D {
  a: number;
  b: number;
  highlight?: boolean;
}

interface SignalPulse {
  edgeIdx: number;
  t: number;
  speed: number;
}

const LABELS = [
  'server.ts',
  'api.routes',
  'graph.core',
  'auth.svc',
  'rag.engine',
  'impact.sim',
  'debt.radar',
  'evolution',
  'parser.ast',
  'socket.io',
];

function createTopology(): { nodes: Node3D[]; edges: Edge3D[] } {
  const nodes: Node3D[] = [];
  const edges: Edge3D[] = [];

  // Structured architectural cube/lattice points with slight organic offset
  const count = 24;
  for (let i = 0; i < count; i++) {
    const ring = i < 10 ? 0 : i < 18 ? 1 : 2;
    const angle = (i / (ring === 0 ? 10 : ring === 1 ? 8 : 6)) * Math.PI * 2 + ring * 0.55;
    const radius = ring === 0 ? 1.05 : ring === 1 ? 0.62 : 0.28;
    const y = ring === 0 ? Math.sin(i * 1.4) * 0.55 : ring === 1 ? Math.cos(i * 1.1) * 0.45 : (i % 2 === 0 ? -0.25 : 0.25);

    nodes.push({
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      label: i < LABELS.length ? LABELS[i] : undefined,
      accent: i === 0 || i === 4 || i === 12,
      size: i < LABELS.length ? 3.2 : 1.9,
    });
  }

  // Connect nearby architectural nodes to create a crisp dependency topology
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < 0.92) {
        edges.push({ a: i, b: j, highlight: Boolean(a.accent || b.accent) && dist < 0.8 });
      }
    }
  }

  return { nodes, edges };
}

/**
 * Lightweight high-DPI Canvas rendering a slow 3D-perspective dependency topology.
 * Automatically pauses when the tab is hidden and renders a static frame under prefers-reduced-motion.
 */
export function CinematicTopology() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const { nodes, edges } = createTopology();

    const pulses: SignalPulse[] = edges
      .map((e, idx) => (e.highlight ? { edgeIdx: idx, t: Math.random(), speed: 0.0028 + Math.random() * 0.0025 } : null))
      .filter((p): p is SignalPulse => p !== null)
      .slice(0, 7);

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;
    let rotY = 0.45;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const project = (n: Node3D, ry: number, rx: number) => {
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = n.x * cosY - n.z * sinY;
      const z1 = n.z * cosY + n.x * sinY;

      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = n.y * cosX - z1 * sinX;
      const z2 = z1 * cosX + n.y * sinX;

      const fov = 2.9;
      const scale = fov / (fov + z2 + 1.4);
      const unit = Math.min(width, height) * 0.48;
      return {
        x: width * 0.56 + x1 * unit * scale,
        y: height * 0.48 + y2 * unit * scale,
        z: z2,
        scale,
      };
    };

    const drawFrame = () => {
      if (width === 0 || height === 0) return;
      ctx.clearRect(0, 0, width, height);

      const rx = 0.22 + pointerY * 0.14;
      const ry = rotY + pointerX * 0.22;

      const projected = nodes.map((n) => project(n, ry, rx));

      // Draw structural edges
      for (let i = 0; i < edges.length; i++) {
        const edge = edges[i]!;
        const pa = projected[edge.a]!;
        const pb = projected[edge.b]!;
        const depthAlpha = Math.max(0.05, Math.min(0.28, (pa.scale + pb.scale) * 0.14));

        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = edge.highlight
          ? `rgba(229, 72, 63, ${depthAlpha * 1.15})`
          : `rgba(146, 157, 167, ${depthAlpha})`;
        ctx.lineWidth = edge.highlight ? 0.95 : 0.7;
        ctx.stroke();
      }

      // Draw signal pulses travelling along highlighted edges
      if (!reducedMotion) {
        for (const p of pulses) {
          p.t = (p.t + p.speed) % 1;
          const edge = edges[p.edgeIdx]!;
          const pa = projected[edge.a]!;
          const pb = projected[edge.b]!;
          const px = pa.x + (pb.x - pa.x) * p.t;
          const py = pa.y + (pb.y - pa.y) * p.t;

          ctx.beginPath();
          ctx.arc(px, py, 2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(229, 72, 63, 0.85)';
          ctx.fill();
        }
      }

      // Draw depth-sorted nodes & restrained monospace labels
      const order = projected
        .map((p, idx) => ({ p, idx, node: nodes[idx]! }))
        .sort((u, v) => v.p.z - u.p.z);

      ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
      for (const { p, node } of order) {
        const alpha = Math.max(0.18, Math.min(0.92, p.scale * 0.88));
        ctx.beginPath();
        ctx.arc(p.x, p.y, node.size * p.scale, 0, Math.PI * 2);
        ctx.fillStyle = node.accent
          ? `rgba(229, 72, 63, ${alpha})`
          : `rgba(241, 239, 234, ${alpha * 0.78})`;
        ctx.fill();

        if (node.accent) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, node.size * p.scale + 4, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(229, 72, 63, ${alpha * 0.35})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }

        if (node.label && p.scale > 0.62) {
          ctx.fillStyle = node.accent
            ? `rgba(241, 239, 234, ${alpha * 0.68})`
            : `rgba(178, 178, 174, ${alpha * 0.5})`;
          ctx.fillText(node.label, p.x + 8, p.y + 3);
        }
      }
    };

    const tick = () => {
      if (!document.hidden) {
        rotY += 0.0011;
        pointerX += (targetX - pointerX) * 0.04;
        pointerY += (targetY - pointerY) * 0.04;
        drawFrame();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      targetX = (e.clientX - rect.left) / rect.width - 0.5;
      targetY = (e.clientY - rect.top) / rect.height - 0.5;
    };

    resize();
    drawFrame();

    const ro = new ResizeObserver(() => {
      resize();
      if (reducedMotion) drawFrame();
    });
    ro.observe(canvas);

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="rv-auth-canvas"
      aria-hidden="true"
    />
  );
}
