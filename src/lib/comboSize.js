export function comboSize(files) {
  const known = files.filter(({ sizeBytes }) => Number.isSafeInteger(sizeBytes) && sizeBytes >= 0);
  return {
    bytes: known.reduce((sum, file) => sum + file.sizeBytes, 0),
    missing: files.length - known.length,
    count: files.length,
  };
}

export function formatComboSize(size, t) {
  if (!size.count) return '';
  if (size.missing === size.count) return t('Размер файлов неизвестен');
  const value = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(
    size.bytes / 1024 ** 3,
  );
  return `${t('Размер файлов')} ${size.missing ? '≈' : '—'} ${value} ${t('ГиБ')}`;
}
