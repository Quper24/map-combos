import s from './WinterSnow.module.css';

const flakes = Array.from({ length: 28 }, (_, index) => {
  const crystal = index % 6 === 0;
  const duration = 17 + ((index * 7) % 17);
  return {
    crystal,
    style: {
      '--x': `${(index * 137.508) % 100}%`,
      '--size': `${crystal ? 9 + (index % 5) : 1 + ((index * 3) % 7) / 2}px`,
      '--duration': `${duration}s`,
      '--delay': `-${0.5 + (((index * 17) % 29) / 29) * duration}s`,
      '--drift': `${(index % 2 ? -1 : 1) * (18 + ((index * 11) % 58))}px`,
      '--alpha': 0.26 + ((index * 3) % 8) * 0.065,
    },
  };
});

export default function WinterSnow() {
  return (
    <div className={s.snow} aria-hidden="true">
      {flakes.map(({ crystal, style }, index) => (
        <span key={index} className={crystal ? s.crystal : s.flake} style={style}>
          {crystal ? '❄' : null}
        </span>
      ))}
    </div>
  );
}
