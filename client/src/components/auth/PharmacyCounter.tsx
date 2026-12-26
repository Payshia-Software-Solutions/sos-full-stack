/**
 * A pharmacy counter for the login page: jars on a shelf, and a mortar, a bottle and tablets below. The light comes from the left.
 * It is drawn wider than its box, so the parent needs overflow-hidden. */
export function PharmacyCounter({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 720 460" overflow="visible" preserveAspectRatio="xMidYMax meet" className={className}>
      <defs>
        <clipPath id="counter-bottle"><path d="M430 196h64v26q34 12 34 48v118q0 12-12 12H408q-12 0-12-12V270q0-36 34-48z" /></clipPath>
        <clipPath id="counter-bowl"><path d="M148 268h196q0 74-44 104l10 28H182l10-28q-44-30-44-104z" /></clipPath>
        <clipPath id="counter-tub"><rect x="566" y="282" width="104" height="118" rx="10" /></clipPath>
      </defs>

      {/* Shelf */}
      <g>
        <path d="M-2400 150H3120v12H-2400z" fill="#1d6a60" />
        <path d="M-2400 162H3120v8H-2400z" fill="#0a332f" />
        {[[-250, "#2b8576"], [-150, "#d9a441"], [36, "#2b8576"], [116, "#e8ddc8"], [196, "#d9a441"], [330, "#2b8576"], [410, "#e8ddc8"], [560, "#d9a441"], [640, "#2b8576"], [800, "#e8ddc8"], [890, "#d9a441"]].map(([x, color], index) => {
          const height = 72 + (index % 3) * 14;
          return (
            <g key={x} transform={`translate(${x} ${150 - height})`}>
              <rect x="8" y="-14" width="44" height="16" rx="4" fill="#0f4f48" />
              <rect width="60" height={height} rx="9" fill={color as string} opacity="0.9" />
              <path d={`M42 0h9q9 0 9 9v${height - 18}q0 9-9 9h-9z`} fill="#0a332f" opacity="0.22" />
              <rect x="9" y={height * 0.38} width="42" height="24" rx="3" fill="#f7f3e9" />
              <path d={`M15 ${height * 0.38 + 9}h30M15 ${height * 0.38 + 16}h18`} stroke="#7d9b94" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        })}
      </g>

      {/* Counter */}
      <path d="M-2400 392H3120v80H-2400z" fill="#17594f" />
      <path d="M-2400 392H3120v7H-2400z" fill="#2b8576" />
      <g fill="#0a332f" opacity="0.45">
        <ellipse cx="268" cy="402" rx="112" ry="9" />
        <ellipse cx="480" cy="402" rx="88" ry="9" />
        <ellipse cx="636" cy="402" rx="72" ry="8" />
      </g>

      {/* Mortar and pestle */}
      <path d="M262 276 L330 128" stroke="#cbbd9f" strokeWidth="24" strokeLinecap="round" />
      <path d="M257 274 L325 126" stroke="#efe6d3" strokeWidth="12" strokeLinecap="round" />
      <g clipPath="url(#counter-bowl)">
        <path d="M140 260h212v148H140z" fill="#f3ecdc" />
        <path d="M288 260h70v148h-76q26-50 6-148z" fill="#cbbd9f" />
        <path d="M166 276q4 56 34 84" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" fill="none" />
      </g>
      <rect x="136" y="254" width="220" height="22" rx="11" fill="#fbf7ee" />
      <path d="M300 254h45a11 11 0 0 1 0 22h-45z" fill="#ddd0b5" />

      {/* Medicine bottle */}
      <g clipPath="url(#counter-bottle)">
        <path d="M390 190h144v216H390z" fill="#c9822b" />
        <path d="M390 286h144v120H390z" fill="#a9651b" />
        <path d="M500 190h34v216h-34z" fill="#6f3f10" opacity="0.4" />
        <path d="M408 272v108" stroke="#f0b765" strokeWidth="6" strokeLinecap="round" />
      </g>
      <rect x="424" y="166" width="76" height="36" rx="6" fill="#f7f3e9" />
      <path d="M480 166h14q6 0 6 6v24q0 6-6 6h-14z" fill="#cbbd9f" />
      <path d="M396 290h132v78H396z" fill="#f7f3e9" />
      <path d="M502 290h26v78h-26z" fill="#ddd0b5" />
      <path d="M452 304h18v14h14v18h-14v14h-18v-14h-14v-18h14z" fill="#16803f" />

      {/* Tub */}
      <g clipPath="url(#counter-tub)">
        <path d="M566 282h104v118H566z" fill="#fbf7ee" />
        <path d="M642 282h28v118h-28z" fill="#cbbd9f" />
        <path d="M566 314h104v50H566z" fill="#1f9d57" />
        <path d="M642 314h28v50h-28z" fill="#14703c" />
        <path d="M582 330h44M582 346h28" stroke="#e9f7ef" strokeWidth="5" strokeLinecap="round" />
      </g>
      <rect x="558" y="258" width="120" height="30" rx="7" fill="#1f9d57" />
      <path d="M644 258h27q7 0 7 7v16q0 7-7 7h-27z" fill="#14703c" />

      {/* Capsules and tablets */}
      <g transform="translate(66 384) rotate(-18)">
        <rect x="-32" y="-12" width="64" height="24" rx="12" fill="#f7f3e9" />
        <path d="M0-12h20a12 12 0 0 1 0 24H0z" fill="#d9a441" />
        <path d="M-20-5H18" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      </g>
      <ellipse cx="116" cy="410" rx="21" ry="10" fill="#cbbd9f" />
      <ellipse cx="116" cy="406" rx="21" ry="10" fill="#fbf7ee" />
      <path d="M103 406h26" stroke="#cbbd9f" strokeWidth="2.5" />
    </svg>
  );
}

/** The wall above the counter, for the top right corner: a hanging sign, and a shelf that runs into the right edge. */
export function PharmacyWall({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 480 400" preserveAspectRatio="xMaxYMin meet" className={className}>
      <defs>
        <clipPath id="wall-jar"><path d="M352 226h84q16 6 16 24v68q0 12-12 12h-92q-12 0-12-12v-68q0-18 16-24z" /></clipPath>
      </defs>

      {/* Sign */}
      <path d="M262 0v52M350 0v52" stroke="#2b8576" strokeWidth="5" />
      <rect x="240" y="50" width="140" height="124" rx="16" fill="#0a332f" />
      <rect x="232" y="44" width="140" height="124" rx="16" fill="#f7f3e9" />
      <path d="M346 44h10q16 0 16 16v92q0 16-16 16h-10z" fill="#ddd0b5" />
      <path d="M286 64h32v26h26v32h-26v26h-32v-26h-26V90h26z" fill="#1f9d57" />
      <path d="M308 64h10v26h26v32h-26v26h-10z" fill="#14703c" />

      {/* Shelf */}
      <path d="M110 342v26q0 10 10 10h4v-36zM400 342v26q0 10 10 10h4v-36z" fill="#0a332f" />
      <path d="M70 330h410v12H70z" fill="#1d6a60" />
      <path d="M70 342h410v8H70z" fill="#0a332f" />

      {/* Plant */}
      <g fill="none" stroke="#1f9d57" strokeWidth="4" strokeLinecap="round">
        <path d="M128 282q-4-34-26-48M130 282q2-42 14-62M134 282q8-26 32-34M112 286q-30 6-30 46v24" />
      </g>
      <g fill="#2fb36b">
        <ellipse cx="98" cy="230" rx="19" ry="10" transform="rotate(38 98 230)" />
        <ellipse cx="146" cy="212" rx="20" ry="10" transform="rotate(-66 146 212)" />
        <ellipse cx="172" cy="244" rx="19" ry="10" transform="rotate(-18 172 244)" />
        <ellipse cx="122" cy="246" rx="16" ry="8" transform="rotate(62 122 246)" />
      </g>
      <g fill="#1f9d57">
        <ellipse cx="152" cy="262" rx="16" ry="8" transform="rotate(-38 152 262)" />
        <ellipse cx="90" cy="300" rx="14" ry="8" transform="rotate(-50 90 300)" />
        <ellipse cx="74" cy="328" rx="14" ry="8" transform="rotate(40 74 328)" />
        <ellipse cx="84" cy="362" rx="15" ry="8" transform="rotate(76 84 362)" />
      </g>
      <path d="M102 280h60l-8 50h-44z" fill="#e8ddc8" />
      <path d="M142 280h20l-8 50h-16z" fill="#cbbd9f" />
      <rect x="97" y="274" width="70" height="13" rx="5" fill="#fbf7ee" />

      {/* Books */}
      <g>
        <rect x="196" y="232" width="28" height="98" rx="3" fill="#d9a441" />
        <path d="M202 250h16M202 258h16" stroke="#fbf7ee" strokeWidth="3" />
        <rect x="226" y="218" width="32" height="112" rx="3" fill="#2b8576" />
        <path d="M242 236v36" stroke="#f7f3e9" strokeWidth="5" strokeLinecap="round" />
        <rect x="260" y="240" width="24" height="90" rx="3" fill="#f7f3e9" />
        <path d="M265 300h14M265 308h14" stroke="#c9822b" strokeWidth="3" />
        <g transform="rotate(-13 314 330)"><rect x="290" y="226" width="26" height="104" rx="3" fill="#b9682a" /><path d="M296 246h14" stroke="#f0b765" strokeWidth="3" /></g>
      </g>

      {/* Jar of tablets */}
      <g clipPath="url(#wall-jar)">
        <path d="M330 220h128v114H330z" fill="#8cc9bd" opacity="0.55" />
        {[[350, 320], [376, 322], [402, 320], [428, 322], [362, 304], [390, 305], [418, 304], [444, 306], [348, 290], [376, 289], [404, 290], [432, 289]].map(([x, y], index) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="14" ry="8.5" fill={["#f7f3e9", "#d9a441", "#e8ddc8"][index % 3]} />
        ))}
        <path d="M428 220h30v114h-30z" fill="#0a332f" opacity="0.25" />
        <path d="M348 250v58" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
      </g>
      <rect x="344" y="208" width="100" height="22" rx="7" fill="#d9a441" />
      <path d="M418 208h19q7 0 7 7v8q0 7-7 7h-19z" fill="#a8792a" />
    </svg>
  );
}
