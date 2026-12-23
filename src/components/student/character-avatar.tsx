import type { Schemas } from "@/lib/api/browser";

export type Look = Schemas["CharacterLook"];

/** Цвета рисунка (не интерфейса): одинаковы в светлой и тёмной теме. */
export const SKIN: Record<string, string> = { "skin-1": "#fbdcc4", "skin-2": "#edbb94", "skin-3": "#c68a5f", "skin-4": "#855232" };
export const HAIR_COLOR: Record<string, string> = { "color-black": "#23202b", "color-brown": "#6b4226", "color-blond": "#e0b65c", "color-red": "#b8502a", "color-blue": "#2f6fd0", "color-pink": "#e0709f" };
const INK = "#1f2a3d";
const HEAD = "M64 82c0-24 16-40 36-40s36 16 36 40-14 44-36 44-36-20-36-44z";
const BODY = "M40 240v-46c0-20 16-34 36-34h48c20 0 36 14 36 34v46z";

function Background({ id }: { id: string }) {
  switch (id) {
    case "background-mint":
      return <rect width="200" height="240" fill="#bfe8d4" />;
    case "background-steppe":
      return (
        <>
          <rect width="200" height="240" fill="#fbd9a0" />
          <circle cx="156" cy="46" r="20" fill="#f4983c" />
          <path d="M0 176c50-24 90-10 200-22v86H0z" fill="#c9a94e" />
          <path d="M18 168c0-16 10-24 22-24s22 8 22 24z" fill="#ffffff" />
          <path d="M16 168h48v5H16z" fill="#b8502a" />
        </>
      );
    case "background-mountains":
      return (
        <>
          <rect width="200" height="240" fill="#a9d4f5" />
          <path d="M-10 200 50 84l44 80 30-50 86 90v36H-10z" fill="#5f7fa6" />
          <path d="M50 84 34 116l12-6 8 8 10-8zM124 114l-14 22 12-5 8 7 8-9z" fill="#ffffff" />
          <path d="M0 200h200v40H0z" fill="#5a9a6b" />
        </>
      );
    case "background-space":
      return (
        <>
          <rect width="200" height="240" fill="#1b1d4a" />
          {[[24, 30], [60, 18], [150, 26], [180, 70], [16, 96], [176, 128], [30, 150], [140, 12]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#ffffff" />
          ))}
          <circle cx="164" cy="50" r="15" fill="#e0a458" />
          <ellipse cx="164" cy="50" rx="25" ry="5" fill="none" stroke="#f6dcae" strokeWidth="3" transform="rotate(-18 164 50)" />
        </>
      );
    default:
      return (
        <>
          <rect width="200" height="240" fill="#bfe1fa" />
          <path d="M14 58a13 13 0 0 1 24-7 11 11 0 0 1 17 9H14zM146 38a11 11 0 0 1 20-6 9 9 0 0 1 15 8h-35z" fill="#ffffff" />
        </>
      );
  }
}

/** Часть волос за головой. */
function HairBack({ id, color }: { id: string; color: string }) {
  if (id === "hair-long") return <path d="M56 84c0-34 18-52 44-52s44 18 44 52v82h-88z" fill={color} />;
  if (id === "hair-bob") return <path d="M56 82c0-32 18-50 44-50s44 18 44 50v36c0 6-4 9-10 9H66c-6 0-10-3-10-9z" fill={color} />;
  if (id === "hair-bun") return <circle cx="100" cy="28" r="15" fill={color} />;
  if (id === "hair-curly")
    return (
      <g fill={color}>
        {[[62, 62], [58, 84], [62, 106], [138, 62], [142, 84], [138, 106]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="14" />
        ))}
      </g>
    );
  return null;
}

function HairFront({ id, color }: { id: string; color: string }) {
  if (id === "hair-mohawk") return <path d="M88 60c-4-22-2-40 12-46 14 6 16 24 12 46-8-4-16-4-24 0z" fill={color} />;
  if (id === "hair-curly")
    return (
      <g fill={color}>
        {[[70, 52], [84, 42], [100, 38], [116, 42], [130, 52]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="13" />
        ))}
      </g>
    );
  if (id === "hair-short") return <path d="M61 84c-3-32 13-50 40-50 26 0 41 18 38 50-4-10-8-16-12-20-18 2-34-2-46-10-6 8-14 16-20 30z" fill={color} />;
  return <path d="M62 84c0-32 14-50 38-50s38 18 38 50c-6-14-18-24-38-26-20 2-32 12-38 26z" fill={color} />;
}

function Outfit({ id }: { id: string }) {
  switch (id) {
    case "outfit-hoodie":
      return (
        <>
          <path d={BODY} fill="#4c8a76" />
          <path d="M70 160c4 18 16 26 30 26s26-8 30-26c-8-6-52-6-60 0z" fill="#386a5a" />
          <path d="M90 184v22M110 184v22" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <path d="M72 214h56l8 26H64z" fill="#386a5a" />
        </>
      );
    case "outfit-shirt":
      return (
        <>
          <path d={BODY} fill="#ffffff" />
          <path d="M80 158 100 180 84 194 70 162zM120 158 100 180l16 14 14-32z" fill="#dbe4ef" />
          <path d="M100 180v60" stroke="#b9c6d8" strokeWidth="2" />
          <path d="m94 182 6-4 6 4-3 10 5 32-8 8-8-8 5-32z" fill="#1f4e8c" />
        </>
      );
    case "outfit-chapan":
      return (
        <>
          <path d={BODY} fill="#1f5f9e" />
          <path d="M80 160 100 200l20-40z" fill="#ffffff" />
          <path d="M74 160 100 208v32M126 160l-26 48" fill="none" stroke="#e8b83e" strokeWidth="8" />
          <path d="M58 200c8-8 14-2 10 4s-12 2-10-4zm0 0v18M142 200c-8-8-14-2-10 4s12 2 10-4zm0 0v18" fill="none" stroke="#e8b83e" strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case "outfit-hero":
      return (
        <>
          <path d="M44 168 22 240h156l-22-72z" fill="#c4303b" />
          <path d={BODY} fill="#2f5fc4" />
          <path d="m100 176 7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#f4c63d" />
        </>
      );
    case "outfit-astronaut":
      return (
        <>
          <path d={BODY} fill="#eef2f7" />
          <path d="M66 160c6 14 18 20 34 20s28-6 34-20c-10-8-58-8-68 0z" fill="#aebccd" />
          <rect x="78" y="194" width="44" height="28" rx="4" fill="#5c7899" />
          <circle cx="90" cy="208" r="4" fill="#e8534e" />
          <circle cx="104" cy="208" r="4" fill="#f4c63d" />
          <path d="M50 190v50M150 190v50" stroke="#e8743b" strokeWidth="5" />
        </>
      );
    default:
      return (
        <>
          <path d={BODY} fill="#e8743b" />
          <path d="M82 159c3 11 9 16 18 16s15-5 18-16z" fill="#c95a26" />
        </>
      );
  }
}

function Accessory({ id }: { id: string }) {
  switch (id) {
    case "accessory-glasses":
      return (
        <g fill="none" stroke={INK} strokeWidth="3">
          <circle cx="85" cy="86" r="12" />
          <circle cx="115" cy="86" r="12" />
          <path d="M97 86h6M73 84l-9-3M127 84l9-3" />
        </g>
      );
    case "accessory-cap":
      return (
        <>
          <path d="M62 60c0-22 16-34 38-34s38 12 38 34z" fill="#c4303b" />
          <path d="M100 56h62c2 6-2 10-8 10H62c0-6 2-10 6-10z" fill="#93212a" />
        </>
      );
    case "accessory-takiya":
      return (
        <>
          <path d="M66 58c0-22 12-32 34-32s34 10 34 32z" fill="#1f5f9e" />
          <path d="M64 50h72v13H64z" fill="#173f69" />
          <path d="m70 60 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7" fill="none" stroke="#e8b83e" strokeWidth="2.5" />
          <path d="M100 31l6 7-6 7-6-7zM82 36l4 5-4 5-4-5zM118 36l4 5-4 5-4-5z" fill="#e8b83e" />
        </>
      );
    case "accessory-headphones":
      return (
        <>
          <path d="M60 84c0-34 16-54 40-54s40 20 40 54" fill="none" stroke={INK} strokeWidth="6" />
          <rect x="50" y="76" width="16" height="28" rx="7" fill="#2f6fd0" />
          <rect x="134" y="76" width="16" height="28" rx="7" fill="#2f6fd0" />
        </>
      );
    case "accessory-crown":
      return (
        <>
          <path d="m66 56-4-34 20 16 18-24 18 24 20-16-4 34z" fill="#f4c63d" stroke="#c9952a" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="100" cy="46" r="4" fill="#c4303b" />
          <circle cx="80" cy="48" r="3" fill="#2f6fd0" />
          <circle cx="120" cy="48" r="3" fill="#2f6fd0" />
        </>
      );
    default:
      return null;
  }
}

/** Персонаж из слоёв (ADR-0097): фон, волосы сзади, одежда, голова, волосы спереди, аксессуар. Неизвестная вещь — вид по умолчанию. */
export function CharacterAvatar({ look, label, className }: { look: Look; label?: string; className?: string }) {
  const skin = SKIN[look.skin] ?? SKIN["skin-1"];
  const hair = HAIR_COLOR[look.hairColor] ?? HAIR_COLOR["color-black"];
  return (
    <svg viewBox="0 0 200 240" className={className} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      <Background id={look.background} />
      <g transform="translate(0 12)">
        <HairBack id={look.hair} color={hair} />
      </g>
      <path d="M86 116h28v36c0 10-28 10-28 0z" fill={skin} />
      <path d="M86 126c8 6 20 6 28 0v8c-8 7-20 7-28 0z" fill={INK} opacity="0.12" transform="translate(0 12)" />
      <Outfit id={look.outfit} />
      <g transform="translate(0 12)">
        <circle cx="63" cy="88" r="8" fill={skin} />
        <circle cx="137" cy="88" r="8" fill={skin} />
        <path d={HEAD} fill={skin} />
        <circle cx="85" cy="86" r="4" fill={INK} />
        <circle cx="115" cy="86" r="4" fill={INK} />
        <path d="M79 75c4-3 8-3 11-1M110 74c3-2 7-2 11 1" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M90 105c6 6 14 6 20 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        <HairFront id={look.hair} color={hair} />
        <Accessory id={look.accessory} />
      </g>
    </svg>
  );
}
