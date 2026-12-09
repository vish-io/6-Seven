const fonts = [
  { id: 'inter', name: 'Inter', category: 'sans', regularFamily: 'InterRegular', boldFamily: 'InterBold', regular: require('../assets/fonts/inter-regular.ttf'), bold: require('../assets/fonts/inter-bold.ttf') },
  { id: 'atkinson-hyperlegible', name: 'Atkinson Hyperlegible', category: 'sans', regularFamily: 'AtkinsonHyperlegibleRegular', boldFamily: 'AtkinsonHyperlegibleBold', regular: require('../assets/fonts/atkinson-hyperlegible-regular.ttf'), bold: require('../assets/fonts/atkinson-hyperlegible-bold.ttf') },
  { id: 'roboto', name: 'Roboto', category: 'sans', regularFamily: 'RobotoRegular', boldFamily: 'RobotoBold', regular: require('../assets/fonts/roboto-regular.ttf'), bold: require('../assets/fonts/roboto-bold.ttf') },
  { id: 'open-sans', name: 'Open Sans', category: 'sans', regularFamily: 'OpenSansRegular', boldFamily: 'OpenSansBold', regular: require('../assets/fonts/open-sans-regular.ttf'), bold: require('../assets/fonts/open-sans-bold.ttf') },
  { id: 'lato', name: 'Lato', category: 'sans', regularFamily: 'LatoRegular', boldFamily: 'LatoBold', regular: require('../assets/fonts/lato-regular.ttf'), bold: require('../assets/fonts/lato-bold.ttf') },
  { id: 'nunito-sans', name: 'Nunito Sans', category: 'sans', regularFamily: 'NunitoSansRegular', boldFamily: 'NunitoSansBold', regular: require('../assets/fonts/nunito-sans-regular.ttf'), bold: require('../assets/fonts/nunito-sans-bold.ttf') },
  { id: 'source-sans-3', name: 'Source Sans 3', category: 'sans', regularFamily: 'SourceSans3Regular', boldFamily: 'SourceSans3Bold', regular: require('../assets/fonts/source-sans-3-regular.ttf'), bold: require('../assets/fonts/source-sans-3-bold.ttf') },
  { id: 'ibm-plex-sans', name: 'IBM Plex Sans', category: 'sans', regularFamily: 'IBMPlexSansRegular', boldFamily: 'IBMPlexSansBold', regular: require('../assets/fonts/ibm-plex-sans-regular.ttf'), bold: require('../assets/fonts/ibm-plex-sans-bold.ttf') },
  { id: 'dm-sans', name: 'DM Sans', category: 'sans', regularFamily: 'DMSansRegular', boldFamily: 'DMSansBold', regular: require('../assets/fonts/dm-sans-regular.ttf'), bold: require('../assets/fonts/dm-sans-bold.ttf') },
  { id: 'work-sans', name: 'Work Sans', category: 'sans', regularFamily: 'WorkSansRegular', boldFamily: 'WorkSansBold', regular: require('../assets/fonts/work-sans-regular.ttf'), bold: require('../assets/fonts/work-sans-bold.ttf') },
  { id: 'plus-jakarta-sans', name: 'Plus Jakarta Sans', category: 'sans', regularFamily: 'PlusJakartaSansRegular', boldFamily: 'PlusJakartaSansBold', regular: require('../assets/fonts/plus-jakarta-sans-regular.ttf'), bold: require('../assets/fonts/plus-jakarta-sans-bold.ttf') },
  { id: 'fira-sans', name: 'Fira Sans', category: 'sans', regularFamily: 'FiraSansRegular', boldFamily: 'FiraSansBold', regular: require('../assets/fonts/fira-sans-regular.ttf'), bold: require('../assets/fonts/fira-sans-bold.ttf') },
  { id: 'georgia', name: 'Georgia', category: 'serif', regularFamily: 'Georgia', boldFamily: 'Georgia', regular: null, bold: null, system: true },
  { id: 'lora', name: 'Lora', category: 'serif', regularFamily: 'LoraRegular', boldFamily: 'LoraBold', regular: require('../assets/fonts/lora-regular.ttf'), bold: require('../assets/fonts/lora-bold.ttf') },
  { id: 'merriweather', name: 'Merriweather', category: 'serif', regularFamily: 'MerriweatherRegular', boldFamily: 'MerriweatherBold', regular: require('../assets/fonts/merriweather-regular.ttf'), bold: require('../assets/fonts/merriweather-bold.ttf') },
  { id: 'source-serif-4', name: 'Source Serif 4', category: 'serif', regularFamily: 'SourceSerif4Regular', boldFamily: 'SourceSerif4Bold', regular: require('../assets/fonts/source-serif-4-regular.ttf'), bold: require('../assets/fonts/source-serif-4-bold.ttf') },
  { id: 'libre-baskerville', name: 'Libre Baskerville', category: 'serif', regularFamily: 'LibreBaskervilleRegular', boldFamily: 'LibreBaskervilleBold', regular: require('../assets/fonts/libre-baskerville-regular.ttf'), bold: require('../assets/fonts/libre-baskerville-bold.ttf') },
  { id: 'playfair-display', name: 'Playfair Display', category: 'serif', regularFamily: 'PlayfairDisplayRegular', boldFamily: 'PlayfairDisplayBold', regular: require('../assets/fonts/playfair-display-regular.ttf'), bold: require('../assets/fonts/playfair-display-bold.ttf') },
  { id: 'pt-serif', name: 'PT Serif', category: 'serif', regularFamily: 'PTSerifRegular', boldFamily: 'PTSerifBold', regular: require('../assets/fonts/pt-serif-regular.ttf'), bold: require('../assets/fonts/pt-serif-bold.ttf') },
  { id: 'noto-serif', name: 'Noto Serif', category: 'serif', regularFamily: 'NotoSerifRegular', boldFamily: 'NotoSerifBold', regular: require('../assets/fonts/noto-serif-regular.ttf'), bold: require('../assets/fonts/noto-serif-bold.ttf') },
  { id: 'bitter', name: 'Bitter', category: 'serif', regularFamily: 'BitterRegular', boldFamily: 'BitterBold', regular: require('../assets/fonts/bitter-regular.ttf'), bold: require('../assets/fonts/bitter-bold.ttf') },
  { id: 'fira-mono', name: 'Fira Mono', category: 'mono', regularFamily: 'FiraMonoRegular', boldFamily: 'FiraMonoBold', regular: require('../assets/fonts/fira-mono-regular.ttf'), bold: require('../assets/fonts/fira-mono-bold.ttf') },
  { id: 'jetbrains-mono', name: 'JetBrains Mono', category: 'mono', regularFamily: 'JetBrainsMonoRegular', boldFamily: 'JetBrainsMonoBold', regular: require('../assets/fonts/jetbrains-mono-regular.ttf'), bold: require('../assets/fonts/jetbrains-mono-bold.ttf') },
];

export const READER_FONTS = fonts;
export const READER_FONT_BY_ID = Object.fromEntries(fonts.map((font) => [font.id, font]));
export const DEFAULT_READER_FONT_ID = 'georgia';

export function getReaderFontAssets(fontId) {
  const font = READER_FONT_BY_ID[fontId] || READER_FONT_BY_ID[DEFAULT_READER_FONT_ID];
  if (font.system) return {};
  return {
    [font.regularFamily]: font.regular,
    [font.boldFamily]: font.bold,
  };
}

export const DEFAULT_READER_FONT_ASSETS = getReaderFontAssets(DEFAULT_READER_FONT_ID);
