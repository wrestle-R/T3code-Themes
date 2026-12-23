export const pondProviders = ['Claude', 'OpenAI', 'Gemini', 'OpenCode'];
export const russelGithub = 'https://github.com/wrestle-R';

export const minecraftMobs = {
  openai: 'Iron golem',
  claude: 'Copper golem',
  gemini: 'Allay',
  opencode: 'Enderman',
  creeper: 'Creeper',
  fox: 'Fox',
};

export const themes = {
  'koi-pond': {
    name: 'Koi pond',
    description: 'Claude, OpenAI, Gemini, and OpenCode each have their own fish and swimming pattern.',
    studioDescription: 'Pick your water colors, set the pace, and see how the fish swim together.',
    download: '/downloads/koi-pond.json',
    previewProvider: 'Claude',
    defaults: {
      dark: '#101010',
      light: '#e5e5e5',
      'claude-time': 72,
      'openai-time': 27,
      'gemini-time': 43,
      'opencode-time': 54,
    },
  },
  minecraft: {
    name: 'Minecraft',
    description: 'Deepslate surfaces, spruce messages, and one pixel mob on the composer.',
    studioDescription: 'Pick a mob on the prompt bar. Switch preview activity to see how it reacts.',
    download: '/downloads/minecraft.json',
    previewProvider: 'OpenAI',
    motionLabel: 'Keep the buddy still',
    defaults: { mob: 'auto' },
    author: 'Hike-12',
    github: 'https://github.com/Hike-12',
  },
  'nightfall-christmas': {
    name: 'Nightfall',
    description: 'The Nightfall desktop app in T3 Code: snow, fairy lights, Santa past the moon, and a snowman for each subagent.',
    studioDescription: 'Pick your weather and decorations, like the Nightfall app.',
    download: '/downloads/nightfall-christmas.json',
    motionLabel: 'Pause snow and lights',
    defaults: { dark: '#191816', light: '#fff8ec', 'snow-intensity': 45, 'snow-speed': 35, 'light-brightness': 100, accumulation: true, snowmen: true, santa: true, decorations: true },
  },
  'dark-texture': {
    name: 'Dark texture',
    listed: false,
    description: 'A fine charcoal grain in dark mode and the same texture on a light gray background.',
    studioDescription: 'Choose a background for each appearance and set how much grain shows through.',
    download: '/downloads/dark-texture.json',
    defaults: { dark: '#101010', light: '#e5e5e5', 'grain-strength': 72 },
  },
};

const tags = {
  'koi-pond': ['Animated', 'Nature'],
  minecraft: ['Animated', 'Pixel art'],
  'nightfall-christmas': ['Animated', 'Seasonal'],
  'dark-texture': ['Minimal', 'Texture'],
};

const galleryOrder = ['koi-pond', 'nightfall-christmas', 'minecraft', 'dark-texture'];

export const builtInThemes = galleryOrder.map((slug, index) => ({
  slug,
  ...themes[slug],
  author: themes[slug].author || 'Russel',
  github: themes[slug].github || russelGithub,
  tags: tags[slug],
  galleryAppearance: index % 2 === 0 ? 'dark' : 'light',
}));

// Models offered by the preview's composer picker and the studio. A value is
// a provider, or `Provider|Model` for a specific model (`models` names the default).
export const models = { OpenAI: '6.1 Sol High', Claude: 'Opus 5.5 High', Gemini: 'Gemini Pro', OpenCode: 'OpenCode' };
export const modelOptions = [
  { group: 'OpenAI', options: [{ value: 'OpenAI', label: '6.1 Sol High' }, { value: 'OpenAI|6.1 Sol Medium', label: '6.1 Sol Medium' }] },
  { group: 'Claude', options: [{ value: 'Claude', label: 'Opus 5.5 High' }, { value: 'Claude|Sonnet 5.5', label: 'Sonnet 5.5' }, { value: 'Claude|Haiku 5', label: 'Haiku 5' }] },
  { group: 'Gemini', options: [{ value: 'Gemini', label: 'Gemini Pro' }, { value: 'Gemini|Gemini Flash', label: 'Gemini Flash' }] },
  { group: 'OpenCode', options: [{ value: 'OpenCode', label: 'OpenCode' }] },
];
// Minecraft equips its buddy by model tier, so its list is grouped by tier.
export const minecraftModelOptions = [
  { group: 'Fast · Iron pickaxe', options: [{ value: 'Claude|Haiku 4.5', label: 'Claude Haiku 4.5' }, { value: 'Gemini|Flash', label: 'Gemini Flash' }] },
  { group: 'Balanced · Diamond sword', options: [{ value: 'Claude|Sonnet 4.6', label: 'Claude Sonnet 4.6' }, { value: 'OpenAI|GPT-5', label: 'OpenAI GPT-5' }, { value: 'OpenCode', label: 'OpenCode' }] },
  { group: 'Flagship · Netherite sword', options: [{ value: 'Claude', label: 'Claude Opus' }, { value: 'Gemini', label: 'Gemini Pro' }, { value: 'OpenAI', label: 'OpenAI 6.1 Sol' }, { value: 'OpenAI|6.2 Sol Medium', label: 'OpenAI 6.2 Sol Medium' }] },
];
