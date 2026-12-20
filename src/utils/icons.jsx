import React from "react";
const files = __ICONS__;
export function Icon({ name }) {
  return (
    <span
      className={"svg " + name}
      dangerouslySetInnerHTML={{ __html: files[name + ".svg"] }}
    />
  );
}
export function Logo() {
  return (
    <svg width="41" height="41" viewBox="0 0 42 42" fill="none">
      <defs>
        <linearGradient id="shine" x2=".9" y2="1">
          <stop stopColor="#99f6ff" />
          <stop offset="1" stopColor="#aa87ff" />
        </linearGradient>
      </defs>
      <g stroke="url(#shine)" strokeWidth="1.7">
        <circle cx="21" cy="21" r="14" />
        <ellipse cx="21" cy="21" rx="22" ry="6" transform="rotate(-36 21 21)" />
      </g>
      <path
        fill="#e2eeff"
        d="M21 9Q22 19 31 20Q22 21 21 31Q20 21 11 20Q20 19 21 9M34 1Q34 6 39 6Q34 7 34 12Q33 7 29 6Q33 6 34 1"
      />
    </svg>
  );
}
