// One entry per slide. image: a file in public/projects. secret: unreleased, shown as "?" with static, no screenshot.
// font: the title face, from noonnu.cc, declared in styles.css; track: its letter-spacing.
// summary, facts and links come from each project's README.
export const PROJECTS = [
  {
    id: 'wedget', name: 'Wedget', kind: 'Always awake', stack: 'Rust', year: 2026, image: '/projects/wedget.png',
    font: 'Isamanru', track: '-0.01em', // squared letters, like a row of widget tiles
    summary: 'A quiet widget bar on the left edge of the Windows screen. Clocks, weather, music, battery and timers, one glance away',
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
    summary: 'A browser start page modeled on the Korean tear-off daily calendar. Each day, yesterday’s sheet tears away and today’s appears',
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

// The About reel. Every line is a fact the owner chose to show (2026-12-16): vibe coder, and minirang as "my man" (2026-12-16: the small label reads "Shout out to").
export const ABOUT = {
  lead: 'YEH, THAT\'S WHAT I AM',
  marquee: [
    ['Describe', 'Generate', 'Run it', 'Break it', 'Fix it', 'Ship it'],
    ['Korean in', 'Rust and JavaScript out', 'Windows', 'Web', 'Made with AI'],
  ],
  loop: ['Describe', 'Generate', 'Try it', 'Fix or ship'],
  stats: [[5, 'tools made'], [2, 'public on GitHub'], [33, 'widgets in Wedget'], [0, 'lines typed by hand']],
  principles: ['Small', 'Accessible', 'Private', 'Documented'],
  myMan: {
    login: 'minirang',
    avatar: 'https://avatars.githubusercontent.com/u/220184520?v=4&s=320',
    href: 'https://github.com/minirang',
  },
  quotes: [
    "Simplicity is the ultimate sophistication",
    "Done is better than perfect",
    "Stay hungry, stay foolish",
    "Less is more",
    "Make it work, make it right, make it fast",
    "Talk is cheap. Show me the code",
    "First, solve the problem. Then, write the code",
    "Premature optimization is the root of all evil",
    "Real artists ship",
    "Well begun is half done",
    "The best way to predict the future is to invent it",
    "Fortune favors the bold",
    "Practice makes perfect",
    "Fail fast",
    "Keep it simple",
    "Think different",
    "Know thyself",
    "Carpe diem",
    "Less, but better",
    "Form follows function",
    "God is in the details",
    "Good design is as little design as possible",
    "Any sufficiently advanced technology is indistinguishable from magic",
    "Programs must be written for people to read",
    "It works on my machine",
    "Hello, world",
    "Rome wasn't built in a day",
    "Slow and steady wins the race",
    "Where there's a will, there's a way",
    "Actions speak louder than words",
    "Stay curious",
    "Make something people want",
    "If it ain't broke, don't fix it",
    "Measure twice, cut once",
    "Necessity is the mother of invention",
    "The journey is the reward",
    "Perfect is the enemy of good",
    "Imagination is more important than knowledge",
    "Whatever you are, be a good one",
    "Quality is not an act, it is a habit",
    "Nothing will work unless you do",
    "Do one thing and do it well",
    "Readability counts",
    "Errors should never pass silently",
    "Now is better than never",
    "Beautiful is better than ugly",
    "Explicit is better than implicit",
    "Simple is better than complex",
    "Flat is better than nested",
    "Move fast and break things",
    "Ship early, ship often",
    "There is no place like 127.0.0.1",
    "Weeks of coding can save you hours of planning",
    "Every expert was once a beginner",
    "Dream big, start small",
    "Just ship it",
  ],
};
