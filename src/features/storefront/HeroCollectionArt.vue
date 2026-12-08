<template>
  <!-- A row of five drawn bottles on a lit shelf: the collection, seen from the front. -->
  <svg aria-hidden="true" focusable="false" viewBox="0 0 1280 260" preserveAspectRatio="xMidYMax slice">
    <defs>
      <linearGradient id="home-hero-shelf" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--color-hero-circle)" stop-opacity="0" />
        <stop offset="1" stop-color="var(--color-hero-circle)" />
      </linearGradient>
    </defs>
    <rect x="0" y="120" width="1280" height="140" fill="url(#home-hero-shelf)" />
    <line x1="0" y1="232" x2="1280" y2="232" stroke="var(--color-link)" stroke-width="1" opacity="0.5" />
    <g stroke="var(--color-link)" stroke-width="1.5">
      <rect x="250" y="150" width="70" height="82" rx="6" fill="#3b2a12" />
      <rect x="272" y="130" width="26" height="20" fill="#b89a5e" />
      <path d="M420 232V120q0-20 20-20h40q20 0 20 20v112z" fill="var(--color-wine)" />
      <rect x="446" y="80" width="28" height="20" fill="var(--color-link)" />
      <rect x="590" y="90" width="100" height="142" rx="4" fill="#1d2a24" />
      <rect x="620" y="62" width="40" height="28" rx="2" fill="#b89a5e" />
      <circle cx="820" cy="186" r="46" fill="#3a1a10" />
      <rect x="806" y="124" width="28" height="18" fill="var(--color-link)" />
      <path d="M960 232l18-112h64l18 112z" fill="#2b2238" />
      <rect x="996" y="98" width="28" height="22" fill="#b89a5e" />
    </g>
    <g fill="var(--color-light)" opacity="0.14">
      <rect x="258" y="160" width="6" height="64" />
      <rect x="430" y="112" width="6" height="112" />
      <rect x="600" y="100" width="6" height="124" />
      <rect x="976" y="130" width="6" height="94" />
    </g>
  </svg>
</template>
