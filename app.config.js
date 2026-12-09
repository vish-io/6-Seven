function normalizeBaseUrl(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === '/') return '';
  if (!raw.startsWith('/') || /[?#"'<>\\]/.test(raw) || raw.split('/').includes('..')) {
    throw new Error('PACE_BASE_URL must be a URL path such as /6-Seven, without a trailing slash.');
  }
  return raw.replace(/\/+$/, '');
}

module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    baseUrl: normalizeBaseUrl(process.env.PACE_BASE_URL ?? config.experiments?.baseUrl),
  },
});
