// One entry per slide. image: a file in public/projects. secret: unreleased, shown as "?" with static, no screenshot.
// font: the title face, from noonnu.cc, declared in styles.css; track: its letter-spacing.
// summary, facts and links come from each project's README.
export const PROJECTS = [
  {
    id: 'wedget', name: 'Wedget', kind: 'Always awake', stack: 'Rust', year: 2026, image: '/projects/wedget.png',
    font: 'Isamanru', track: '-0.01em', // squared letters, like a row of widget tiles
    summary: 'A quiet widget bar on the left edge of the Windows screen. Clocks, weather, music, battery and timers, one glance away.',
    facts: [
      ['Widgets', '33 widgets in six groups: clock and date, weather, media, apps and files, system, productivity'],
      ['Out of the way', 'Steps aside for full-screen games and video, and lets clicks reach the window behind it'],
      ['Light', 'Redraws only when something on screen changes'],
      ['Built with', 'Rust, egui and the Win32 API'],
    ],
    links: [
      ['Download', 'https://github.com/Moeyo777/Wedget/releases/latest'],
      ['GitHub', 'https://github.com/Moeyo777/Wedget'],
    ],
  },
  {
    id: 'dayflip', name: 'DayFlip', kind: 'Better than yesterday', stack: 'Web', year: 2026, image: '/projects/dayflip.png', // dark mode, so the white title reads over it
    font: 'Cafe24 Classic Type', track: '-0.03em', // old printed type, like a paper day calendar
    summary: 'A browser start page modeled on the Korean tear-off daily calendar. Each day, yesterday’s sheet tears away and today’s appears.',
    facts: [
      ['Calendar', 'Lunar dates, plus public holidays for Korea or the United States'],
      ['Daily tools', 'Google search, up to 9 favorite sites, and a memo that clears at midnight'],
      ['Private', 'All personal data stays in the browser'],
      ['Built with', 'One HTML file, no build step, a strict Content Security Policy'],
    ],
    links: [
      ['Website', 'https://dayflip.pages.dev'],
      ['GitHub', 'https://github.com/Moeyo777/DayFlip'],
    ],
  },
  { id: 'next', name: '?', kind: 'Writer\'s block', stack: 'Rust', year: 'Soon', image: null, secret: true,
    font: 'Galmuri11', track: '0' }, // pixel type, for something about keyboards
];

export const ABOUT = {
  lead: 'Building small, carefully made tools for the web and the Windows desktop.',
  principles: [
    ['Small and complete', 'Ship one focused tool and finish it properly before starting the next.'],
    ['Accessible by default', 'Keyboard shortcuts, visible focus, screen-reader text and reduced-motion support.'],
    ['Private by default', 'No accounts, no tracking, and no personal data leaving the device.'],
    ['Documented', 'Every project has a clear README and versioned releases.'],
  ],
  links: [['GitHub', 'https://github.com/Moeyo777']],
};
