// 手搖杯圖示。MiniCup 用在月曆和清單；PearlCup 每喝一杯就多一顆珍珠。
export function MiniCup({ color, className = "h-5" }) {
  return (
    <svg viewBox="0 0 20 26" className={className} aria-hidden="true">
      <path d="M11.5 6 13.6 1" stroke="#8B5E3C" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3 8h14l-1.7 15.2a2 2 0 0 1-2 1.8H6.7a2 2 0 0 1-2-1.8Z" fill={color} />
      <rect x="1.5" y="5.5" width="17" height="3.2" rx="1.6" fill="#8B5E3C" />
      <g fill="#3B2417" opacity=".75">
        <circle cx="7.6" cy="21.6" r="1.4" />
        <circle cx="11.6" cy="22" r="1.4" />
        <circle cx="9.8" cy="18.9" r="1.4" />
      </g>
    </svg>
  );
}

const R = 5.4;
const GAP = R * 2.15;
const MAX = 46; // 再多就滿出杯子了

function pearlSpots(n) {
  const spots = [];
  for (let row = 0; spots.length < n; row++) {
    const y = 132 - row * R * 1.8;
    const half = 42 - ((y - 30) / 110) * 12 - R - 3; // 這個高度的杯子半寬
    const even = row % 2 === 1; // 奇偶列錯開，看起來像堆起來的
    const cap = even ? Math.floor(half / GAP + 0.5) * 2 : Math.floor(half / GAP) * 2 + 1;
    const take = Math.min(cap, n - spots.length);
    for (let i = 0; i < take; i++) {
      const side = i % 2 ? 1 : -1; // 從中間往兩邊放
      const k = even ? side * (Math.floor(i / 2) + 0.5) : side * Math.ceil(i / 2);
      spots.push([60 + k * GAP, y]);
    }
  }
  return spots;
}

export function PearlCup({ count, className = "" }) {
  return (
    <svg viewBox="0 0 120 150" className={className} role="img" aria-label={`這個月 ${count} 杯，一顆珍珠代表一杯`}>
      <path d="M68 26 75 5" stroke="#8B5E3C" strokeWidth="7" strokeLinecap="round" />
      <path
        d="M18 30h84l-11 106a8 8 0 0 1-8 7H37a8 8 0 0 1-8-7Z"
        fill="#FFFBF6"
        stroke="#E8D9C6"
        strokeWidth="2"
      />
      <path d="M23 50q9-5 18.5 0t18.5 0 18.5 0 18.5 0l-9 85a6 6 0 0 1-6 5H38a6 6 0 0 1-6-5Z" fill="#D9AE82" />
      {pearlSpots(Math.min(count, MAX)).map(([x, y], i) => (
        <g key={i} className="pearl" style={{ animationDelay: `${i * 35}ms` }}>
          <circle cx={x} cy={y} r={R} fill="#3B2417" />
          <circle cx={x - 1.7} cy={y - 1.8} r="1.3" fill="#fff" opacity=".45" />
        </g>
      ))}
      <rect x="12" y="23" width="96" height="10" rx="5" fill="#8B5E3C" />
    </svg>
  );
}
