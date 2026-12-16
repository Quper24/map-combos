import s from './WinterSnow.module.css';

// Keep each card's decoration stable when filtering or sorting during this visit.
const seed = Math.floor(Math.random() * 2 ** 32);

export default function Icicles({ id, large = false }) {
  let hash = seed;
  for (const char of String(id)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const variant = (hash >>> 0) % 5;

  return (
    <span
      aria-hidden="true"
      className={large ? `${s.icicles} ${s.largeIce}` : s.icicles}
      style={{
        '--position': `${8 + ((hash >>> 8) % 85)}%`,
        backgroundPositionY: `${variant * 25}%`,
        scale: hash < 0 ? '-1 1' : '1',
      }}
    />
  );
}
