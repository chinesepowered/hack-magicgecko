// Kapi, the Candle Rush capybara. Pure SVG + CSS, no image assets.
// Moods: idle (chilling), focus (round running), win (hot spring + yuzu),
// lose (splashing), tie (shrug), broke (asleep, waiting for a refill).
export type Mood = "idle" | "focus" | "win" | "lose" | "tie" | "broke";

const LINES: Record<Mood, string[]> = {
  idle: ["Pick a coin. Any coin. Even the weird ones.", "Small caps move fast. I move slow.", "Up or down? I trust you."],
  focus: ["Eyes on the candle...", "Steady... steady...", "I'm not nervous, you're nervous."],
  win: ["Hot spring time!", "Yuzu on my head, chips in my pocket.", "Called it. Well, you did."],
  lose: ["Splash! The market had other plans.", "Even capybaras fall in sometimes.", "Shake it off. Next candle."],
  tie: ["Flat as a pond. Chips refunded.", "Nothing moved. Not even me."],
  broke: ["Out of chips... the hot spring refills you for free.", "Zzz. Tap refill to wake me."],
};

export function capyLine(mood: Mood, seed: number): string {
  const list = LINES[mood];
  return list[Math.abs(seed) % list.length];
}

export default function Capybara({ mood, size = 220 }: { mood: Mood; size?: number }) {
  const happy = mood === "win";
  const sad = mood === "lose";
  const sleepy = mood === "broke";
  const inWater = mood === "win" || mood === "lose";
  return (
    <svg
      className={`capy capy-${mood}`}
      width={size}
      height={size}
      viewBox="0 0 240 240"
      role="img"
      aria-label={`Kapi the capybara is ${mood}`}
    >
      {/* water / hot spring */}
      {inWater && (
        <g className="capy-water">
          <ellipse cx="120" cy="196" rx="104" ry="28" fill={happy ? "#8fd3e8" : "#6bb7d6"} />
          <ellipse cx="120" cy="190" rx="92" ry="18" fill={happy ? "#b9e8f4" : "#93cde3"} />
        </g>
      )}
      {happy && (
        <g className="capy-steam" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.8">
          <path d="M40 150 q-8 -14 0 -28 q8 -14 0 -28" />
          <path d="M200 150 q-8 -14 0 -28 q8 -14 0 -28" />
        </g>
      )}
      {!inWater && <ellipse cx="120" cy="206" rx="82" ry="12" fill="rgba(0,0,0,0.12)" />}

      {/* body */}
      <g className="capy-body">
        <ellipse cx="120" cy={inWater ? 172 : 160} rx="78" ry="52" fill="#a8774f" />
        {!inWater && (
          <>
            <rect x="72" y="184" width="18" height="22" rx="8" fill="#8f6240" />
            <rect x="150" y="184" width="18" height="22" rx="8" fill="#8f6240" />
          </>
        )}
        {/* head */}
        <g transform={`translate(0 ${inWater ? 10 : 0})`}>
          <rect x="54" y="72" width="132" height="92" rx="44" fill="#b8865c" />
          {/* ears */}
          <ellipse cx="78" cy="78" rx="12" ry="9" fill="#8f6240" />
          <ellipse cx="162" cy="78" rx="12" ry="9" fill="#8f6240" />
          {/* snout */}
          <rect x="88" y="118" width="64" height="40" rx="20" fill="#9b6b45" />
          <ellipse cx="108" cy="128" rx="5" ry="4" fill="#3b2a1e" />
          <ellipse cx="132" cy="128" rx="5" ry="4" fill="#3b2a1e" />
          {/* mouth */}
          {happy ? (
            <path d="M108 142 q12 10 24 0" stroke="#3b2a1e" strokeWidth="3" fill="none" strokeLinecap="round" />
          ) : sad ? (
            <ellipse cx="120" cy="146" rx="7" ry="6" fill="#3b2a1e" />
          ) : (
            <path d="M112 144 h16" stroke="#3b2a1e" strokeWidth="3" strokeLinecap="round" />
          )}
          {/* eyes */}
          {happy || sleepy ? (
            <g stroke="#3b2a1e" strokeWidth="4" fill="none" strokeLinecap="round">
              <path d={happy ? "M78 102 q8 -8 16 0" : "M78 104 h16"} />
              <path d={happy ? "M146 102 q8 -8 16 0" : "M146 104 h16"} />
            </g>
          ) : (
            <g className="capy-eyes" fill="#3b2a1e">
              <circle cx="86" cy="102" r={sad ? 8 : 6} />
              <circle cx="154" cy="102" r={sad ? 8 : 6} />
              <circle cx={mood === "focus" ? 89 : 88} cy="99" r="2" fill="#fff" />
              <circle cx={mood === "focus" ? 157 : 156} cy="99" r="2" fill="#fff" />
            </g>
          )}
          {/* blush */}
          {(happy || mood === "idle") && (
            <>
              <ellipse cx="72" cy="122" rx="8" ry="5" fill="#e79a8a" opacity="0.6" />
              <ellipse cx="168" cy="122" rx="8" ry="5" fill="#e79a8a" opacity="0.6" />
            </>
          )}
          {/* yuzu on head when winning */}
          {happy && (
            <g className="capy-yuzu">
              <circle cx="120" cy="66" r="16" fill="#f7c948" />
              <path d="M120 50 q6 -8 14 -6" stroke="#4c8c3a" strokeWidth="4" fill="none" strokeLinecap="round" />
            </g>
          )}
          {/* sweat drop while focused */}
          {mood === "focus" && <path className="capy-sweat" d="M176 86 q6 10 0 14 q-6 -4 0 -14z" fill="#7cc6e6" />}
          {/* zzz when broke */}
          {sleepy && (
            <text x="178" y="64" className="capy-zzz" fontSize="22" fontWeight="700" fill="#6c5a4c">
              z z
            </text>
          )}
        </g>
      </g>

      {/* splash drops on a loss */}
      {sad && (
        <g className="capy-splash" fill="#93cde3">
          <circle cx="40" cy="150" r="7" />
          <circle cx="26" cy="128" r="5" />
          <circle cx="200" cy="150" r="7" />
          <circle cx="214" cy="126" r="5" />
          <circle cx="60" cy="120" r="4" />
          <circle cx="182" cy="118" r="4" />
        </g>
      )}
    </svg>
  );
}
