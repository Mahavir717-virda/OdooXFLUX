import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Sprout, Sparkles, Timer } from 'lucide-react';
import loginSunrise from '../assets/login-sunrise.jpg';
import heroHarvester from '../assets/rentals/hero-harvester.jpg';
import heroSeedDrill from '../assets/rentals/hero-seed-drill.jpg';
import heroTractorHarvester from '../assets/rentals/hero-tractor-harvester.jpg';
import heroSprayer from '../assets/rentals/hero-sprayer.jpg';
import heroPump from '../assets/rentals/hero-pump.jpg';

const SECONDS = 4.5;

const SLIDES = [
  { src: loginSunrise, label: 'Tractors' },
  { src: heroHarvester, label: 'Combine Harvester' },
  { src: heroSeedDrill, label: 'Seed Drill' },
  { src: heroTractorHarvester, label: 'Tractor-Mounted Harvester' },
  { src: heroSprayer, label: 'Battery Sprayer' },
  { src: heroPump, label: 'Water Pump & Irrigation' },
];

const HERO_CSS = `
.dh-hero {
  position: relative;
  overflow: hidden;
  height: clamp(560px, calc(100vh - 76px), 740px);
  background: #103220;
  color: #ffffff;
  display: flex;
  align-items: center;
  isolation: isolate;
}
.dh-hero *, .dh-hero *::before, .dh-hero *::after { box-sizing: border-box; }

.dh-backdrop {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
}
.dh-backdrop img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: left center;
  opacity: 0;
  transform: scale(1.05);
  transition: opacity 1s ease, transform 5.5s ease-out;
}
.dh-backdrop img.active {
  opacity: 1;
  transform: scale(1);
}

/* Soft seamless fade into forest green on the right — exact match to Slide 1 */
.dh-vignette {
  position: absolute;
  inset: 0;
  z-index: 1;
  background:
    linear-gradient(
      96deg,
      rgba(10, 32, 21, 0.04) 0%,
      rgba(10, 32, 21, 0.14) 36%,
      rgba(10, 32, 21, 0.68) 60%,
      rgba(10, 32, 21, 0.92) 100%
    ),
    linear-gradient(
      180deg,
      rgba(10, 32, 21, 0.12) 0%,
      transparent 24%,
      transparent 78%,
      rgba(10, 32, 21, 0.56) 100%
    );
  pointer-events: none;
}

.dh-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 2;
  pointer-events: none;
}

.dh-inner {
  position: relative;
  z-index: 4;
  width: 100%;
  max-width: 1320px;
  margin: 0 auto;
  padding: 40px clamp(20px, 4vw, 56px);
  display: flex;
  justify-content: flex-end;
}

.dh-copy {
  position: relative;
  z-index: 5;
  max-width: 575px;
}
.dh-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 99px;
  background: rgba(10, 32, 21, 0.5);
  border: 1px solid rgba(255, 216, 112, 0.42);
  backdrop-filter: blur(8px);
  color: #ffe8a6;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.dh-title {
  margin: 20px 0 16px;
  font-size: clamp(34px, 4.1vw, 58px);
  line-height: 1.07;
  font-weight: 800;
  letter-spacing: -0.025em;
  color: #ffffff;
  text-shadow: 0 6px 24px rgba(0, 0, 0, 0.5);
}
.dh-title-accent {
  background: linear-gradient(120deg, #ffe599 0%, #f7be42 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.dh-subtitle {
  margin: 0;
  font-size: clamp(15.5px, 1.15vw, 18px);
  line-height: 1.65;
  color: rgba(255, 255, 255, 0.94);
  max-width: 46ch;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.42);
}
.dh-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 28px;
}
.dh-btn-gold {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 13px 26px;
  border-radius: 12px;
  background: linear-gradient(135deg, #ffe08a 0%, #f5b93b 100%);
  color: #113522;
  font-weight: 800;
  font-size: 15.5px;
  text-decoration: none;
  box-shadow: 0 14px 32px rgba(245, 185, 59, 0.34);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.dh-btn-gold:hover {
  transform: translateY(-2px);
  box-shadow: 0 18px 38px rgba(245, 185, 59, 0.44);
}
.dh-btn-glass {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 13px 24px;
  border-radius: 12px;
  background: rgba(10, 32, 21, 0.44);
  border: 1px solid rgba(255, 255, 255, 0.38);
  backdrop-filter: blur(8px);
  color: #ffffff;
  font-weight: 700;
  font-size: 15.5px;
  text-decoration: none;
  transition: background 0.2s ease, transform 0.2s ease;
}
.dh-btn-glass:hover {
  background: rgba(10, 32, 21, 0.64);
  transform: translateY(-2px);
}

.dh-trust {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  margin-top: 26px;
  padding-top: 18px;
  border-top: 1px solid rgba(255, 255, 255, 0.22);
}
.dh-trust-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.92);
}
.dh-trust-item svg {
  color: #ffd870;
}

@media (max-width: 860px) {
  .dh-vignette {
    background: linear-gradient(180deg, rgba(10, 32, 21, 0.1) 0%, rgba(10, 32, 21, 0.56) 44%, rgba(10, 32, 21, 0.92) 100%);
  }
  .dh-inner {
    justify-content: flex-start;
    padding-top: 220px;
    padding-bottom: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dh-hero * {
    animation: none !important;
    transition: none !important;
  }
  .dh-canvas { display: none; }
}
`;

export default function DhartiHero() {
  const [active, setActive] = useState(0);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setActive((i) => (i + 1) % SLIDES.length);
    }, SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }
    const x = c.getContext('2d');
    const particles = Array.from({ length: 20 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 2 + Math.random() * 3.2,
      phase: Math.random() * Math.PI * 2,
      speed: 14 + Math.random() * 18,
      alpha: 0.22 + Math.random() * 0.36,
    }));
    let rafId = 0;
    const draw = (ms) => {
      if (c.width !== c.clientWidth || c.height !== c.clientHeight) {
        c.width = c.clientWidth;
        c.height = c.clientHeight;
      }
      x.clearRect(0, 0, c.width, c.height);
      const t = ms / 1000;
      for (const p of particles) {
        const px = p.x * c.width + Math.sin(t * 0.7 + p.phase) * 28;
        const py = (p.y * c.height + t * p.speed) % c.height;
        x.save();
        x.translate(px, py);
        x.rotate(Math.sin(t * 0.9 + p.phase));
        x.fillStyle = `rgba(255, 220, 125, ${p.alpha})`;
        x.beginPath();
        x.moveTo(-p.r, 0);
        x.quadraticCurveTo(0, -p.r, p.r, 0);
        x.quadraticCurveTo(0, p.r, -p.r, 0);
        x.fill();
        x.restore();
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <section id="home" className="dh-hero">
      <style>{HERO_CSS}</style>

      <div className="dh-backdrop" aria-hidden="true">
        {SLIDES.map((slide, k) => (
          <img
            key={slide.label}
            src={slide.src}
            alt={slide.label}
            className={k === active ? 'active' : ''}
          />
        ))}
      </div>

      <div className="dh-vignette" aria-hidden="true" />
      <canvas ref={canvasRef} className="dh-canvas" aria-hidden="true" />

      <div className="dh-inner">
        <div className="dh-copy">
          <span className="dh-eyebrow">
            <Sprout size={15} aria-hidden="true" />
            Agricultural Equipment Rental Platform
          </span>
          <h1 className="dh-title">
            Smart Agricultural Equipment Rental,{' '}
            <span className="dh-title-accent">Made Simple.</span>
          </h1>
          <p className="dh-subtitle">
            Empowering farmers with easy access to tractors, harvesters, seed
            drills, and essential farming equipment through one transparent,
            fairly scheduled platform.
          </p>
          <div className="dh-actions">
            <Link to="/signup" className="dh-btn-gold">
              Get Started
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <a href="#features" className="dh-btn-glass">
              Explore Features
            </a>
          </div>
          <div className="dh-trust">
            <span className="dh-trust-item">
              <Sparkles size={15} aria-hidden="true" />
              GST-Exempt Farm Rates
            </span>
            <span className="dh-trust-item">
              <Timer size={15} aria-hidden="true" />
              Fair Queue Scheduling
            </span>
            <span className="dh-trust-item">
              <ShieldCheck size={15} aria-hidden="true" />
              Verified Work Logs
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
