import { useEffect, useState } from 'react';
import dhartiLogo from '../assets/dharti-logo.png';

const LEAF_ITEMS = Array.from({ length: 18 }, (_, i) => ({
  angle: `${i * 20}deg`,
  delay: `${(i % 3) * 0.12 + 1.6}s`,
  color: i % 3 ? '#3f9e0f' : '#fdaa03',
}));

const SPLASH_CSS = `
#dharti-splash{position:fixed;inset:0;z-index:99999;display:grid;place-content:center;justify-items:center;gap:24px;overflow:hidden;background:radial-gradient(circle,#fff 30%,#e9f2e4);transition:clip-path .8s cubic-bezier(.7,0,.2,1);clip-path:circle(150%);cursor:pointer}
#dharti-splash.out{clip-path:circle(0)}
#dharti-splash .stage{position:relative;width:min(92vw,110vh,720px);aspect-ratio:3/2;transition:transform .8s cubic-bezier(.7,0,.2,1);isolation:isolate}
#dharti-splash .shine{pointer-events:none}
#dharti-splash.out .stage{transform:scale(1.35)}
#dharti-splash img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;animation:1.1s cubic-bezier(.22,1.3,.36,1) both}
#dharti-splash .a{clip-path:inset(0 22% 40.5% 0);transform-origin:50% 33%;animation-name:ds-pop;animation-delay:.3s}
#dharti-splash .b{clip-path:polygon(0 59.5%,77% 59.5%,77% 55%,100% 55%,100% 80.5%,0 80.5%);animation-name:ds-rise;animation-delay:1s}
#dharti-splash .c{clip-path:inset(80.5% 0 0 0);animation-name:ds-rise;animation-delay:1.35s}
#dharti-splash .sun,#dharti-splash .ring{position:absolute;left:30%;top:3%;width:40%;aspect-ratio:1;border-radius:50%;z-index:-1}
#dharti-splash .sun{background:radial-gradient(#fdaa0366,#fdaa0300 70%);animation:ds-sun 2s ease-out both}
#dharti-splash .ring{border:2px solid #3f9e0f;opacity:0;animation:ds-ring 1.4s ease-out forwards}
#dharti-splash .shine{position:absolute;inset:0;background:linear-gradient(110deg,#fff0 42%,#fff9 50%,#fff0 58%) 100% 0/300% 100% no-repeat;animation:ds-shine 1.1s 2.2s ease-in-out both}
#dharti-splash i{position:absolute;left:50%;top:34%;width:13px;height:13px;border-radius:0 100% 0 100%;opacity:0;animation:ds-burst 1.5s var(--d) cubic-bezier(.1,.7,.3,1) forwards}
#dharti-splash .bar{width:200px;height:4px;border-radius:4px;background:#0645161a;overflow:hidden}
#dharti-splash .bar::after{content:"";display:block;height:100%;transform-origin:left;background:linear-gradient(90deg,#064516,#3f9e0f,#fdaa03);animation:ds-load 4s linear both}
@keyframes ds-pop{from{opacity:0;transform:scale(.2) rotate(-60deg)}}
@keyframes ds-rise{from{opacity:0;transform:translateY(14%);filter:blur(10px)}}
@keyframes ds-sun{from{opacity:0;transform:translateY(60%) scale(.3)}}
@keyframes ds-ring{from{opacity:.8;transform:scale(.2)}to{opacity:0;transform:scale(2.3)}}
@keyframes ds-shine{from{background-position:100% 0}to{background-position:0 0}}
@keyframes ds-burst{from{opacity:1;transform:rotate(var(--a)) translateX(30px)}to{opacity:0;transform:rotate(var(--a)) translateX(min(42vw,330px)) rotate(240deg)}}
@keyframes ds-load{from{transform:scaleX(0)}}
@media(prefers-reduced-motion:reduce){#dharti-splash,#dharti-splash *,#dharti-splash .bar::after{animation:none!important;transition:none!important}#dharti-splash .shine{display:none}}
`;

export default function DhartiSplash() {
  const [logoSrc, setLogoSrc] = useState(null);
  const [closing, setClosing] = useState(false);
  const [removed, setRemoved] = useState(false);

  // Convert the logo's plain background to transparent before playing
  useEffect(() => {
    let active = true;
    const source = new Image();
    source.onload = () => {
      if (!active) return;
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const p = data.data;
      const bg = [p[0], p[1], p[2]];
      for (let i = 0; i < p.length; i += 4) {
        const diff =
          Math.abs(p[i] - bg[0]) +
          Math.abs(p[i + 1] - bg[1]) +
          Math.abs(p[i + 2] - bg[2]);
        p[i + 3] = Math.max(0, Math.min(255, (diff - 18) * 4));
      }
      ctx.putImageData(data, 0, 0);
      setLogoSrc(canvas.toDataURL());
    };
    source.onerror = () => {
      if (active) setLogoSrc(dhartiLogo);
    };
    source.src = dhartiLogo;
    return () => {
      active = false;
    };
  }, []);

  // Auto-dismiss after 4 seconds
  useEffect(() => {
    if (!logoSrc || closing) return undefined;
    const timer = setTimeout(() => setClosing(true), 4000);
    return () => clearTimeout(timer);
  }, [logoSrc, closing]);

  // Remove from DOM after exit transition
  useEffect(() => {
    if (!closing) return undefined;
    const timer = setTimeout(() => setRemoved(true), 800);
    return () => clearTimeout(timer);
  }, [closing]);

  if (removed || !logoSrc) return null;

  return (
    <div
      id="dharti-splash"
      className={closing ? 'out' : ''}
      onClick={() => setClosing(true)}
      role="presentation"
    >
      <style>{SPLASH_CSS}</style>
      <div className="stage" role="img" aria-label="Dharti Agri Rentals">
        <span className="sun" />
        <span className="ring" />
        <span className="ring" style={{ animationDelay: '.3s' }} />
        <img className="a" src={logoSrc} alt="" />
        <img className="b" src={logoSrc} alt="" />
        <img className="c" src={logoSrc} alt="" />
        <span
          className="shine"
          style={{
            WebkitMask: `url(${logoSrc}) 0 0/100% 100%`,
            mask: `url(${logoSrc}) 0 0/100% 100%`,
          }}
        />
        {LEAF_ITEMS.map((leaf, i) => (
          <i
            key={i}
            style={{
              '--a': leaf.angle,
              '--d': leaf.delay,
              background: leaf.color,
            }}
          />
        ))}
      </div>
      <div className="bar" />
    </div>
  );
}
