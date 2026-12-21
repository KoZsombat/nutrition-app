export function WidgetSceneToday({ wide = false }: { wide?: boolean }) {
  return (
    <svg
      className="widget-canvas widget-canvas--today"
      viewBox="0 0 390 240"
      preserveAspectRatio={wide ? "xMaxYMax slice" : "xMinYMax slice"}
      aria-hidden="true"
      focusable="false"
    >
      <rect className="cv-ground" width="390" height="240" />
      <circle className="cv-sun" cx="364" cy="32" r="40" />
      <path className="cv-sun-stroke" d="M318 32h-12M324 55l-10 6M341 72l-6 10M364 78v8" />
      <g transform="translate(315 98) rotate(18) scale(.4)">
        <path className="cv-leaf-light" d="M0 0C42-55 108-64 158-30C118 30 58 44 0 0Z" />
        <path className="cv-vein" d="M8-2C50-16 98-25 150-30" />
      </g>
      <path className="cv-berry" d="M354 168C374 190 380 212 374 232" />
      <path
        className="cv-l1"
        d="M0 176C86 150 168 166 248 196C310 220 356 224 390 214V240H0Z"
      />
      <path
        className="cv-l2"
        d="M0 202C96 178 184 194 268 218C322 232 362 234 390 228V240H0Z"
      />
      <path
        className="cv-l3"
        d="M0 224C110 206 210 216 290 232C330 238 366 238 390 236V240H0Z"
      />
    </svg>
  );
}

export default function WidgetScene() {
  return (
    <svg
      className="widget-canvas"
      viewBox="0 0 600 272"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect style={{ fill: "var(--canvas-ground)" }} width="600" height="272" />
      <circle
        style={{ fill: "var(--scene-sun)", opacity: "var(--scene-sun-opacity)" }}
        cx="88"
        cy="82"
        r="48"
      />
      <g transform="translate(505 60) rotate(22) scale(.46)">
        <path
          style={{ fill: "var(--canvas-leaf-light)" }}
          d="M0 0C42-55 108-64 158-30C118 30 58 44 0 0Z"
        />
        <path
          style={{
            fill: "none",
            stroke: "var(--scene-leaf-vein)",
            strokeWidth: 6,
            strokeLinecap: "round",
            opacity: "var(--scene-leaf-vein-opacity)",
          }}
          d="M8-2C50-16 98-25 150-30"
        />
      </g>
      <path
        style={{ fill: "var(--canvas-l2)" }}
        d="M0 184C120 148 240 164 360 194C452 216 536 208 600 184V272H0Z"
      />
      <path
        style={{ fill: "var(--canvas-l3)" }}
        d="M0 228C140 200 270 218 402 242C490 256 552 250 600 240V272H0Z"
      />
      <path
        style={{
          fill: "none",
          stroke: "var(--scene-stroke)",
          strokeWidth: 6,
          strokeLinecap: "round",
        }}
        d="M32 246C78 220 124 216 170 230"
      />
      <g transform="translate(512 250) rotate(-16) scale(.44)">
        <path
          style={{ fill: "var(--canvas-leaf-deep)" }}
          d="M0 0C42-55 108-64 158-30C118 30 58 44 0 0Z"
        />
        <path
          style={{
            fill: "none",
            stroke: "var(--scene-deep-vein)",
            strokeWidth: 6,
            strokeLinecap: "round",
            opacity: "var(--scene-deep-vein-opacity)",
          }}
          d="M8-2C50-16 98-25 150-30"
        />
      </g>
    </svg>
  );
}
