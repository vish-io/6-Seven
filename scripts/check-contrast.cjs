const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
const dataSource = fs.readFileSync(path.join(root, 'src/data.js'), 'utf8');
const threshold = 4.5;

function getBlock(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error(`Could not find ${startMarker}`);
  const end = source.indexOf(endMarker, start);
  if (end < 0) throw new Error(`Could not find ${endMarker}`);
  return source.slice(start, end);
}

function readHexPairs(source) {
  const pairs = [];
  const pattern = /cover:\s*'(#[0-9a-fA-F]{6})',\s*ink:\s*'(#[0-9a-fA-F]{6})'/g;
  for (const match of source.matchAll(pattern)) pairs.push({ background: match[1], foreground: match[2] });
  return pairs;
}

function relativeLuminance(hex) {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const colorBlock = getBlock(appSource, 'const COLORS = {', '\n};');
const tokens = Object.fromEntries(
  [...colorBlock.matchAll(/^\s*(\w+):\s*'(#[0-9a-fA-F]{6})'/gm)].map((match) => [match[1], match[2]]),
);
const styleBlock = getBlock(appSource, 'const styles = {', '\n};');
const textStyles = new Map();
const smallTextStyles = [];
for (const line of styleBlock.split('\n')) {
  const style = line.match(/^\s*(\w+):\s*\{(.*)\},?\s*$/);
  if (!style) continue;
  const color = style[2].match(/\bcolor:\s*['"]?(COLORS\.\w+|#[0-9a-fA-F]{6})/);
  if (color) textStyles.set(style[1], color[1]);
  const fontSize = style[2].match(/\bfontSize:\s*([\d.]+)/);
  if (fontSize && Number(fontSize[1]) < 11) smallTextStyles.push(`${style[1]} (${fontSize[1]}px)`);
}

// Pair each text style with the surfaces used by its current screen. The reference index,
// wheel, Progress, and Settings are dark; the RSVP reader and entry flows are light.
const surfaces = [
  ['#233128', [
    'brandName', 'sidebarSectionLabel', 'sideNavLabel', 'profileName', 'profileCaption',
    'heroBadgeText', 'heroTitle', 'heroDescription', 'heroDescriptionMuted',
    'progressSummaryMicroDark', 'progressSummaryValueDark', 'progressSummaryUnitDark', 'progressSummaryCaptionDark',
    'actionButtonText', 'filterChipTextActive', 'speedOptionTextActive',
    'typographyOptionTextActive', 'typographyCategoryTextActive', 'typographyDoneText',
  ]],
  ['#263B30', ['sideNavLabelActive']],
  ['#22372C', ['sidebarTipEyebrow', 'sidebarTipTitle', 'sidebarTipBody']],
  ['#DCE6D9', ['avatarText']],
  ['#F6F4EF', [
    'eyebrow', 'pageTitle', 'pageSubtitle', 'headerUserName', 'headerUserCaption',
    'sectionTitle', 'textActionLabel', 'libraryCount', 'libraryCountMuted', 'fontLoadingSplashText',
  ]],
  ['#FCFBF8', [
    'bottomNavLabel', 'statFootnote', 'statValue', 'statLabel', 'categoryText',
    'articleTitle', 'articleSubtitle', 'articleMetaText', 'articlePercent',
    'emptyStateTitle', 'emptyStateBody', 'emptyStateActionText', 'searchInput',
    'progressSummaryMicro', 'progressSummaryValue', 'progressSummaryUnit', 'progressSummaryCaption',
    'cardKicker', 'chartTitle', 'barValue', 'barValueCurrent', 'barDay', 'barDayCurrent',
    'chartFooterText', 'chartFooterHighlight', 'achievementTitle', 'achievementBody',
    'achievementProgress', 'settingsSectionTitle', 'settingTitle', 'settingCaption', 'settingValue',
    'modalInput', 'modalTextArea', 'typographyPreviewLabel', 'typographyPreviewSample',
    'typographyPreviewMeta', 'typographyFontName', 'typographyFontCategory',
  ]],
  ['#F1F4EE', ['bottomNavLabelActive']],
  ['#070707', ['bottomNavLabelDark', 'bottomNavLabelActiveDark']],
  ['#E9F0E8', ['statFootnoteGreen', 'statValueGreen', 'statLabelGreen']],
  ['#D2DDD0', ['heroButtonText', 'modalSubmitText']],
  ['#F2F4ED', ['heroArtLabel', 'heroWordBefore', 'heroWordFocus', 'heroWordAfter', 'heroArtBottomText']],
  ['#304536', ['heroArtTagText']],
  ['#EEF2EA', ['addReadingTitle', 'addReadingSubtitle']],
  ['#EBF0E9', ['actionButtonTextSubtle']],
  ['#EEF0EB', ['filterChipText', 'typographyCategoryText']],
  ['#EAF0E8', ['progressLinkText', 'privacyTitle', 'privacyBody', 'typographyLoadingText']],
  ['#E8EEE7', ['typographyEditButtonText']],
  ['#F7F7F4', ['readerTypographyButtonText']],
  ['#F1F3EE', ['chartPillText']],
  ['#F0F3ED', ['speedStepperValue', 'speedStepperUnit']],
  ['#1B291F', ['speedStepperValueDark']],
  ['#2B3B2F', ['speedStepperValueDark']],
  ['#E2E9E0', ['textSizeButtonLabel']],
  ['#F2F4EF', ['speedOptionText', 'goalOptionText', 'typographyOptionText']],
  ['#E8F0E7', ['goalOptionTextActive']],
  ['#F0F4EE', ['typographyFontNameSelected', 'typographyFontCategory']],
  ['#F5F5F2', [
    'readerEyebrow', 'readerArticleTitle', 'transcriptButtonText', 'readerTime',
    'readerFocusLetter', 'readerFocusLetterHidden', 'readerStageHint', 'readerTextSizeLabel',
    'readerProgressCount', 'readerProgressSlash', 'readerProgressPercent', 'speedPickerLabel',
    'speedPickerCurrent', 'punctuationNote', 'readerFooterLabel', 'finishButtonText', 'readerLiveText',
    'readerWordPart',
  ]],
  ['#EAEAE6', ['readerSpeedText']],
  ['#21221F', ['readerSpeedTextActive']],
  ['#FAFBF7', [
    'modalEyebrow', 'modalTitle', 'formatSupportText', 'importNote', 'orDividerText', 'fieldLabel',
    'fieldOptional', 'formError', 'modalHelper', 'transcriptBody', 'transcriptFooter',
    'typographySubtitle', 'typographyError', 'typographySectionTitle', 'typographyPropertyValue',
    'typographySelectedFont', 'typographyNote', 'typographyResetText',
  ]],
  ['#070707', [
    'referenceLogoLetter', 'referenceBrandName', 'referenceBrandCaption', 'referenceNavText',
    'referenceNavTextActive', 'referenceNavCount', 'referenceMobileActionText', 'referenceIntroWatermark',
    'referenceIntroIndex', 'referenceIntroKicker', 'referenceIntroLead', 'referenceIntroEditionNote',
    'referenceIntroEditionWord', 'referenceIntroSup', 'referenceIntroEditionVersion', 'referenceIntroEditionYear',
    'referenceIntroFooterLabel', 'referenceIntroCollectionCount', 'referenceIntroCategory',
    'referenceIntroDescription', 'referenceViewToggleText', 'referenceViewToggleTextActive',
    'referenceLibraryCount', 'referenceFilterChipText', 'referenceWheelIndex', 'referenceWheelMeta', 'referenceWheelAuthor',
    'referenceWheelTitle', 'referenceWheelTitleMobile', 'referenceWheelControlCount', 'referenceWheelAutoButtonText',
    'referenceWheelControlHint', 'referenceWheelEmptyText', 'referenceLibraryFootnoteLabel',
    'referenceLibraryFootnoteBody', 'referenceListHeaderLabel', 'referenceListNumber',
    'referenceListCategory', 'referenceListTitle', 'referenceListSubtitle', 'referenceListProgressText',
    'referenceListEmptyTitle', 'referenceListEmptyBody', 'bottomNavLabelDark', 'bottomNavLabelActiveDark',
  ]],
  ['#F2F2EF', ['referenceEnterButtonLabel']],
  ['#070707', [
    'referenceSecondaryIndex', 'referenceSecondaryKicker', 'referenceSecondaryEdition',
    'referenceSecondaryTitle', 'referenceSecondaryDescription',
    'referenceProgressMetricIndex', 'referenceProgressMetricValue', 'referenceProgressMetricUnit',
    'referenceProgressMetricNote', 'referenceProgressSectionLabel', 'referenceProgressSectionTitle',
    'referenceProgressSectionMeta', 'referenceProgressBarValue', 'referenceProgressBarValueCurrent',
    'referenceProgressBarDay', 'referenceProgressBarDayCurrent', 'referenceProgressChartFootnote',
    'referenceProgressChartDelta', 'referenceProgressGoalValue', 'referenceProgressGoalPercent',
    'referenceProgressGoalCaption', 'referenceProgressGoalBody', 'referenceProgressFootLabel',
    'referenceProgressFootCopy', 'referenceProgressFootMark', 'referenceSettingsSectionIndex',
    'referenceSettingsSectionMeta', 'referenceSettingNumber', 'referenceSettingTitle',
    'referenceSettingCaption', 'referenceSettingsQuickLabel', 'referenceSettingsOptionText',
    'referenceSettingValue', 'referenceSettingStepperSign', 'referenceSettingStepperValue',
    'referenceSettingUnit', 'referenceSettingsPrivacyMark', 'referenceSettingsPrivacyTitle',
    'referenceSettingsPrivacyBody',
  ]],
  ['#F1F1EE', [
    'referenceAddButtonText', 'referenceWheelReadButtonText', 'referenceProgressActionText',
    'referenceSettingsEditText', 'referenceSettingsEditMark',
  ]],
  ['#F1F1EE', ['referenceSettingsOptionTextActive']],
  ['#EFEFEC', ['referenceFilterChipTextActive']],
  ['#101010', ['referenceSearchInput']],
  ['#EFF4EC', ['importFileTitle', 'importFileSubtitle']],
];

const styleSurfaces = new Map();
for (const [background, names] of surfaces) {
  for (const name of names) {
    const existing = styleSurfaces.get(name) || [];
    existing.push(background);
    styleSurfaces.set(name, existing);
  }
}

const failures = [];
const unmapped = [];
const stale = [];
for (const [name, colorReference] of textStyles) {
  const foreground = colorReference.startsWith('COLORS.')
    ? tokens[colorReference.slice('COLORS.'.length)]
    : colorReference;
  const backgrounds = styleSurfaces.get(name);
  if (!backgrounds?.length) {
    unmapped.push(name);
    continue;
  }
  if (!foreground) {
    failures.push(`${name}: unresolved color token ${colorReference}`);
    continue;
  }
  for (const background of backgrounds) {
    const ratio = contrastRatio(foreground, background);
    if (ratio + 1e-9 < threshold) {
      failures.push(`${name}: ${foreground} on ${background} = ${ratio.toFixed(2)}:1 (needs ${threshold}:1)`);
    }
  }
}
for (const name of styleSurfaces.keys()) {
  if (!textStyles.has(name)) stale.push(name);
}

const coverPairs = [
  ...readHexPairs(dataSource),
  ...readHexPairs(appSource),
  { background: '#E2E8DF', foreground: '#48604D' },
];
for (const [index, pair] of coverPairs.entries()) {
  const ratio = contrastRatio(pair.foreground, pair.background);
  if (ratio + 1e-9 < threshold) {
    failures.push(`cover palette ${index + 1}: ${pair.foreground} on ${pair.background} = ${ratio.toFixed(2)}:1 (needs ${threshold}:1)`);
  }
}
const placeholderSurfaces = { referenceSearchInput: '#101010', searchInput: '#FCFBF8', modalInput: '#FCFBF8', modalTextArea: '#FCFBF8' };
const placeholderControls = [...appSource.matchAll(/<TextInput\b[^>]*?placeholderTextColor=\"(#[0-9a-fA-F]{6})\"[^>]*?style={styles\.(\w+)}/gs)];
for (const [index, match] of placeholderControls.entries()) {
  const foreground = match[1];
  const styleName = match[2];
  const background = placeholderSurfaces[styleName] || '#FCFBF8';
  const ratio = contrastRatio(foreground, background);
  if (ratio + 1e-9 < threshold) {
    failures.push(`placeholder ${index + 1} (${styleName}): ${foreground} on ${background} = ${ratio.toFixed(2)}:1 (needs ${threshold}:1)`);
  }
}

if (unmapped.length) failures.push(`Unmapped text styles: ${unmapped.join(', ')}`);
if (stale.length) failures.push(`Stale surface mappings: ${stale.join(', ')}`);
if (smallTextStyles.length) failures.push(`Text styles below the 11px readability floor: ${smallTextStyles.join(', ')}`);

if (failures.length) {
  console.error('Text contrast audit failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Readability and contrast audit passed: ${textStyles.size} styled text entries, no text below 11px, ${coverPairs.length} cover palettes, and ${placeholderControls.length} placeholders meet ${threshold}:1.`);
  for (const [foreground, background, label] of [
    ['#242821', '#F6F4EF', 'paper / ink'],
    ['#656E64', '#F6F4EF', 'paper / muted'],
    ['#233128', '#FCFBF8', 'white / forest'],
    ['#151613', '#F5F5F2', 'reader / word'],
  ]) {
    console.log(`- ${label}: ${contrastRatio(foreground, background).toFixed(2)}:1`);
  }
}
