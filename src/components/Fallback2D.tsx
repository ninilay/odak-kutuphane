// WebGL açılamazsa: aynı zamanlayıcı, arkada basit bir 2D kütüphane çizimi.
export default function Fallback2D() {
  return (
    <svg className="fallback2d" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="260" fill="#2a1f18" />
      <rect x="150" y="30" width="100" height="80" fill="#1d2b4a" stroke="#5a4030" strokeWidth="6" />
      <circle cx="225" cy="52" r="8" fill="#f2e8c9" />
      {[20, 290].map(x => (
        <g key={x}>
          <rect x={x} y="20" width="90" height="170" fill="#4a3424" />
          {[0, 1, 2, 3].map(r =>
            [0, 1, 2, 3, 4, 5, 6].map(i => (
              <rect
                key={`${r}-${i}`}
                x={x + 6 + i * 11}
                y={28 + r * 41}
                width="9"
                height={30 - ((i * 7 + r * 3) % 9)}
                transform={`translate(0 ${(i * 7 + r * 3) % 9})`}
                fill={['#8b3a3a', '#3a5a8b', '#c9a15a', '#4d7a4d', '#7a4d7a'][(i + r) % 5]}
              />
            )),
          )}
        </g>
      ))}
      <rect x="90" y="170" width="220" height="12" fill="#7a5233" />
      <rect x="110" y="182" width="10" height="70" fill="#5a3c25" />
      <rect x="280" y="182" width="10" height="70" fill="#5a3c25" />
      <path d="M270 170 l0 -45 l-15 -10" stroke="#222" strokeWidth="4" fill="none" />
      <path d="M240 110 l30 0 l-8 -14 l-14 0 z" fill="#d9a441" />
      <ellipse cx="255" cy="150" rx="70" ry="45" fill="#ffd27a" opacity="0.12" />
      <rect x="170" y="160" width="50" height="10" fill="#efe6d2" />
    </svg>
  )
}
