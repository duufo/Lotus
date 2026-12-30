import {
  Disc3,
  TextAlignStart,
  TextAlignCenter,
  Play,
  CirclePlay,
  Image as ImageIcon,
  PanelsTopLeft,
} from '../components/lucide';
// Shared 64 × 36 artboard. Seek previews all stop at 42%.
export function SettingGlyph({ kind }: { kind: string }) {
  const solid = 'currentColor';
  // Seek bars preview actual progress styles. Other settings use the shared icons.
  const pick = {
    standard: PanelsTopLeft,
    vinyl: Disc3,
    large: ImageIcon,
    left: TextAlignStart,
    center: TextAlignCenter,
    plain: Play,
    circle: CirclePlay,
  };
  const Glyph = Object.prototype.hasOwnProperty.call(pick, kind) ? pick[kind as keyof typeof pick] : null;
  function drawing() {
    if (Glyph) return <Glyph x={17} y={3} size={30} fill={kind === 'plain' ? solid : 'none'} />;
    switch (kind) {
      case 'soft': case 'compact': case 'material':
        return <><rect x="21" y="2" width="22" height="19" rx={kind==='soft'?7:3} opacity=".6" fill="currentColor"/><path d={kind==='compact'?'M24 29h16':kind==='material'?'M16 29h6m7 0h6m7 0h6':'M16 29h32'} strokeWidth={kind==='material'?6:3}/></>;
      case 'round': case 'square':
        return <rect x="19" y="5" width="26" height="26" rx={kind==='square'?2:9} fill="currentColor" opacity=".8"/>;
      case 'none': case 'bare':
        return <path d="M22 18h20"/>;
      case 'outline':
        return <path d="M23 5v26l21-13Z"/>;
      case 'normal':case 'glass':
        return <><rect x="6" y="6" width="52" height="24" rx="12" opacity={kind==='glass'?.24:.5} fill="currentColor"/><path d="M18 18h1m12 0h2m12 0h1" strokeWidth="5"/></>;
      case 'blur':case 'spot':case 'color':case 'aurora':case 'combined':case 'tint':
        return <>{[14,10,6].map((r,i)=><circle key={r} cx={kind==='spot'?32:22+i*10} cy="18" r={r} stroke="none" fill="currentColor" opacity={.2+.22*i}/>)}</>;
      case 'wave':
        return (
          <>
            <path d="M4 18q3-9 6 0t6 0q3-17 6 0t6 0" />
            <path d="M28 18q3-11 6 0t6 0q3-6 6 0t6 0q2-4 4 0t4 0" opacity=".28" />
          </>
        );
      case 'dots':
      case 'segments':
      case 'steps':
        return Array.from({ length: 12 }, (_, i) => (
          <g key={i} opacity={i < 5 ? 1 : 0.27} transform={'translate(' + (4.5 + i * 5) + ',18)'}>
            {kind === 'dots' ? (
              <circle r="1.8" stroke="none" fill={solid} />
            ) : (
              <path
                d={kind === 'steps' && i !== 4 ? 'M0 -3v6' : 'M0 -7v14'}
                strokeWidth={kind === 'steps' ? 3 : 2}
              />
            )}
          </g>
        ));
      case 'pill':
        return (
          <g strokeWidth="10">
            <path d="M7 18h50" opacity=".22" />
            <path d="M7 18h21" />
          </g>
        );
      default:
        return (
          <>
            <g strokeWidth={kind === 'slim' ? 1.2 : kind === 'line' ? 4 : 2}>
              <path d="M4 18h56" opacity=".25" />
              <path d="M4 18h24" />
            </g>
            {kind === 'neon' && (
              <g fill={solid} stroke="none">
                <circle cx="28" cy="18" r="10" opacity=".09" />
                <circle cx="28" cy="18" r="7" opacity=".2" />
              </g>
            )}
            <circle
              cx="28"
              cy="18"
              r={kind === 'slim' ? 2 : kind === 'thin' ? 5 : 4}
              fill={solid}
              stroke="none"
            />
          </>
        );
    }
  }
  return (
    <svg
      aria-hidden="true"
      width="64"
      height="36"
      viewBox="0 0 64 36"
      stroke={solid}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      {drawing()}
    </svg>
  );
}
