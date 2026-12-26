import { useEffect, useRef } from 'react';

export default function LeafSearchBar({
  placeholder = 'Search farmers, bookings, equipment',
  value,
  onChange,
}) {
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

    const resize = () => {
      width = canvas.width = canvas.clientWidth;
      height = canvas.height = canvas.clientHeight;
    };

    resize();

    const leaves = Array.from({ length: 14 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 2 + Math.random() * 2,
      v: 0.1 + Math.random() * 0.2,
      p: Math.random() * 7,
      c: Math.random() < 0.7 ? '#2f7d4f' : '#b9770e',
    }));

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const leaf of leaves) {
        if (!still) {
          leaf.y += leaf.v;
          leaf.p += 0.02;
          leaf.x += Math.sin(leaf.p) * 0.25;
          if (leaf.y > height + 5) {
            leaf.y = -5;
            leaf.x = Math.random() * width;
          }
        }
        ctx.save();
        ctx.translate(leaf.x, leaf.y);
        ctx.rotate(Math.sin(leaf.p));
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = leaf.c;
        ctx.beginPath();
        ctx.moveTo(-leaf.r, 0);
        ctx.quadraticCurveTo(0, -leaf.r, leaf.r, 0);
        ctx.quadraticCurveTo(0, leaf.r, -leaf.r, 0);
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

  return (
    <div className="leaf-search">
      <canvas ref={canvasRef} aria-hidden="true" />
      <input
        type="search"
        aria-label="Search"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
