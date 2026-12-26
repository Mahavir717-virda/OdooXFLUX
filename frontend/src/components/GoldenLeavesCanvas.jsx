import { useEffect, useRef } from 'react';

export default function GoldenLeavesCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let frameId = null;

    const colors = ['#ffd267', '#f4b93e', '#d9a441', '#c7db9c', '#e8c468'];

    const resize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    resize();

    const leaves = Array.from({ length: 28 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 3 + Math.random() * 4.5,
      vx: -0.25 + Math.random() * 0.5,
      vy: 0.35 + Math.random() * 0.65,
      p: Math.random() * Math.PI * 2,
      spin: 0.015 + Math.random() * 0.025,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const leaf of leaves) {
        if (!still) {
          leaf.y += leaf.vy;
          leaf.p += leaf.spin;
          leaf.x += leaf.vx + Math.sin(leaf.p) * 0.4;
          if (leaf.y > height + 12) {
            leaf.y = -12;
            leaf.x = Math.random() * width;
          }
          if (leaf.x > width + 12) leaf.x = -12;
          if (leaf.x < -12) leaf.x = width + 12;
        }
        ctx.save();
        ctx.translate(leaf.x, leaf.y);
        ctx.rotate(Math.sin(leaf.p) * 1.1);
        ctx.globalAlpha = 0.62;
        ctx.fillStyle = leaf.c;
        ctx.beginPath();
        ctx.moveTo(-leaf.r, 0);
        ctx.quadraticCurveTo(0, -leaf.r * 0.9, leaf.r, 0);
        ctx.quadraticCurveTo(0, leaf.r * 0.9, -leaf.r, 0);
        ctx.fill();
        ctx.restore();
      }
      if (!still) {
        frameId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    window.addEventListener('resize', resize);

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="golden-leaves-canvas" aria-hidden="true" />;
}
