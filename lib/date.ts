/** YYYY-MM-DD in the user's local timezone (toISOString() would use UTC and can shift the day). */
export const localISODate = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
