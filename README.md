# Pace — read at your rhythm

Pace is a multiplatform RSVP (Rapid Serial Visual Presentation) reading app built with Expo and React Native. It presents one word at a time, marks the optimal recognition point, and lets readers adjust pace while keeping a personal reading list close at hand.

## Run it

```bash
npm install
npm run web       # browser preview
npm run start     # Expo development server for iOS, Android, and web
```

Use Expo Go for local development and supported non-PDF imports. Native PDF text extraction uses PDFKit/PDFBox and requires a native development build (`npm run build:ios` or `npm run build:android`, with Xcode or the Android SDK installed). Web PDF extraction works in the browser. Scanned/image-only PDFs need OCR and are not extracted.

## Install and distribute

Pace can be installed on phones as a Progressive Web App (PWA), with no app-store account or Expo Go required. Build the production web app with:

```bash
npm ci
npm run build:web
npm run check:pwa
```

This creates a ready-to-host `dist/` folder. Serve it from an HTTPS static host. The included GitHub Pages workflow publishes it from `main`: once, enable **Settings → Pages → Build and deployment → GitHub Actions** in the repository. After the workflow succeeds, share the Pages URL. Each later update to `main` automatically publishes a new release. The build supports GitHub Pages project paths as well as root-hosted static sites.

On Android, open the HTTPS URL in Chrome and choose **Install app** (or **Add to Home screen**). On iPhone, open it in Safari, tap **Share → Add to Home Screen**. When a new version is published, Pace checks for it on launch and periodically while open; it shows a **Reload** prompt so readers choose when to switch versions. The app shell and already-loaded static assets are cached for offline reopening. An internet connection is needed to discover updates.

This is an installable web app, not an APK/IPA or Play Store/App Store release. Reading lists, preferences, and activity remain local to each browser/device and are not synced between people or devices. Web PDF extraction is supported; scanned/image-only PDFs still need OCR.

For local development, run `npm install` then `npx expo start --tunnel` and scan the QR code with Expo Go. That is a developer preview, separate from the shareable PWA release.

## Features

- Editorial first-open index with staggered reveals, a slow orbital backdrop, and a rotating, print-framed library wheel; swipe or use the controls, or switch to a searchable list
- Light, Squirt-inspired RSVP reader with a fixed recognition-point letter, play/pause, five-word skip, progress, full-text view, and punctuation pacing
- Reading speed from **100–1,000 WPM** in 25-WPM steps, plus quick presets
- Adjustable RSVP word size from **75%–200%** and saved reading preferences
- Text properties editor: **23 font choices** (22 bundled offline typefaces plus system Georgia), regular/bold weights, separate RSVP/full-text sizing, and transcript line spacing
- Searchable Wheel/List library with clear import labels, Personal filtering, focused empty states, and paste-your-own-text flow
- Document import with a 40 MB limit and archive/text safety limits; successful imports become text readings, appear first on the rotating shelf, and do not retain original page layout
- Progress based only on time while the reader is playing; activity, readings, and preferences stay on the device, with no fabricated streaks or week-over-week claims
- Matching dark editorial Progress and Settings screens with an honest weekly activity chart, adjustable intentions, reading comfort, typography, and reduced-motion controls

## Built-in typefaces

The default reader typeface is **Georgia** (the 1993 system typeface). Georgia uses the device/browser font rather than a redistributed font file; Android uses its system serif fallback where Georgia is not installed. The other 22 families are bundled with the app and work offline, each with regular and bold files. Choose a face from the reader’s **Aa** control or Settings → Text appearance.

- **Sans serif:** Inter, Atkinson Hyperlegible, Roboto, Open Sans, Lato, Nunito Sans, Source Sans 3, IBM Plex Sans, DM Sans, Work Sans, Plus Jakarta Sans, Fira Sans
- **Serif:** Georgia (system default), Lora, Merriweather, Source Serif 4, Libre Baskerville, Playfair Display, PT Serif, Noto Serif, Bitter
- **Monospace:** Fira Mono, JetBrains Mono

Font notices and per-family licenses are included under `assets/fonts/`.

## Import formats

Pace extracts readable text from **19 file extensions**: `.pdf`, `.docx`, `.epub`, `.odt`, `.odp`, `.ods`, `.pptx`, `.xlsx`, `.txt`, `.md`, `.markdown`, `.html`, `.htm`, `.xhtml`, `.rtf`, `.csv`, `.tsv`, `.json`, and `.xml`. Legacy binary Office files (`.doc`, `.xls`, `.ppt`) and proprietary formats are not supported. Scanned/image-only PDFs need OCR and cannot currently be read. Web PDF extraction works in the browser; native PDF extraction requires an iOS/Android development build.

A successful import is converted into a text reading, saved with the rest of your personal library, and shown first on the rotating shelf. It is not a page-by-page PDF viewer: original layout and images are not preserved. All imported text, reading activity, and preferences stay locally on the device (in browser storage on web). Progress records only time while the RSVP reader is playing; it does not count paused time or create streaks/comparative claims.

## Design rationale and accessibility checks

The index, wheel library, Progress, and Settings use a black/charcoal editorial surface with restrained white typography, fine rules, and square-to-soft corners. The RSVP reader and document-entry screens use a pale neutral canvas, dark ink (`#242821`), and forest/sage accents. The reader uses a fixed recognition-point letter, echoing Squirt’s one-word-at-a-time interface. These are aesthetic directions, not clinically validated “eye-strain-free” combinations: people’s preferences, displays, brightness, and ambient light differ. WCAG 2.2 SC 1.4.3 sets a minimum text contrast ratio of **4.5:1** for normal text and **3:1** for large text. Key pairs include paper/ink **13.64:1**, muted text (`#656E64`) on paper **4.82:1**, forest (`#233128`) on white (`#FCFBF8`) **13.17:1**, and reader text (`#151613`) on the reader canvas (`#F5F5F2`) above **16:1**. Repeatable source-level contrast/readability checks run with `npm run check:contrast`; local-date, weekly aggregation, and minute-formatting tests run with `npm run check:activity`.

The cover wheel keeps its selected reading centered while nearby print-like cards travel around a shallow elliptical arc. Manual turns glide over **1.12 seconds**; automatic turns wait **7.6 seconds**, with a visible pause/resume control for the shelf. The background ring completes a slow orbit every **59 seconds**. On the first-open index, navigation and content reveal in staggered **680 ms** fades; the main editorial bands then float and tilt by just a few pixels while a low-contrast orbital mark and halo drift continuously. The cards and controls have their own slower float and spring timings. The system Reduce Motion preference and in-app setting disable automatic rotation, continuous drift, button lift, and turn animation; screen and modal fades are also disabled. The RSVP word itself does not animate between positions. This follows Apple’s Human Interface Guidelines to make motion purposeful, brief, optional, and unobtrusive. WCAG 2.2 SC 2.3.3 addresses interaction-triggered motion animation; an opacity-only fade is not, by itself, evidence of conformance. The wheel interval and transition duration are implementation choices, not clinically established optima.

The RSVP focus word can be enlarged from **75% to 200%**. This is a reader-word control, not a promise that every interface label is independently adjustable. Predefined UI text styles now have an **11-unit minimum**, enforced by the source audit; system text scaling remains available, but full Dynamic Type/browser-zoom behavior has not been validated. The app also does not yet provide a complete system-adaptive increased-contrast theme. Recheck the interface on actual devices and in varied lighting before describing it as fully accessibility-validated. Contrast checks alone do not establish reduced eyestrain or overall WCAG conformance.

### References

- [W3C, WCAG 2.2 Understanding SC 1.4.3: Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- [W3C, WCAG 2.2 Understanding SC 2.3.3: Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)
- [Apple Human Interface Guidelines: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- [Apple Human Interface Guidelines: Motion](https://developer.apple.com/design/human-interface-guidelines/motion)
- [Apple Human Interface Guidelines: Color](https://developer.apple.com/design/human-interface-guidelines/color)
