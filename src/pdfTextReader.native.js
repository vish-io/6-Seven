import { extractText, isAvailable } from 'expo-pdf-text-extract';

export default async function readPdfText(asset) {
  if (!isAvailable()) {
    throw new Error('PDF reading on iOS and Android needs a development build. The other supported formats work in Expo Go.');
  }
  const text = await extractText(asset.uri);
  return { text, title: '' };
}
