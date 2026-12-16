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

// The About reel. Every line is a fact the owner chose to show (2026-12-16): vibe coder, and minirang as "my man".
export const ABOUT = {
  lead: 'I build software by talking to AI. I describe what I want in Korean, run what comes back, and keep going until it feels right.',
  marquee: [
    ['Describe', 'Generate', 'Run it', 'Break it', 'Fix it', 'Ship it'],
    ['Korean in', 'Rust and JavaScript out', 'Windows', 'Web', 'Made with AI'],
  ],
  loop: [
    ['Describe', 'Say what the tool should do, in plain Korean.'],
    ['Generate', 'AI writes the code. I never type it.'],
    ['Try it', 'Use it like anyone would, and catch what feels off.'],
    ['Fix or ship', 'Send it back with notes, or put it out.'],
  ],
  stats: [[5, 'tools made'], [2, 'public on GitHub'], [33, 'widgets in Wedget'], [0, 'lines typed by hand']],
  principles: [
    ['Small', 'One focused tool, finished properly before the next.'],
    ['Accessible', 'Keyboard shortcuts, visible focus, screen-reader text, reduced motion.'],
    ['Private', 'No accounts, no tracking, nothing leaves the device.'],
    ['Documented', 'A clear README and versioned releases for every project.'],
  ],
  myMan: {
    login: 'minirang',
    avatar: 'https://avatars.githubusercontent.com/u/220184520?v=4&s=320',
    lines: ['A Korean student who makes programming languages for fun.', 'Made JeomLang, a language written in nothing but dots.', 'We share the minirang-org team on GitHub.'],
    href: 'https://github.com/minirang',
  },
  links: [['GitHub', 'https://github.com/Moeyo777']],
};
