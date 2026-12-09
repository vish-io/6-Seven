function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function splitReadingSeconds(startTime, totalSeconds) {
  const increments = new Map();
  let cursor = startTime;
  let remainingSeconds = totalSeconds;
  while (remainingSeconds > 0) {
    const segmentDate = new Date(cursor);
    const nextDay = new Date(segmentDate);
    nextDay.setHours(24, 0, 0, 0);
    const secondsUntilNextDay = Math.max(1, Math.ceil((nextDay.getTime() - cursor) / 1000));
    const segmentSeconds = Math.min(remainingSeconds, secondsUntilNextDay);
    const date = localDateKey(segmentDate);
    increments.set(date, (increments.get(date) || 0) + segmentSeconds);
    cursor += segmentSeconds * 1000;
    remainingSeconds -= segmentSeconds;
  }
  return increments;
}

function getActivityWeek(sessions, anchorDate = new Date(), weekOffset = 0) {
  const secondsByDate = new Map();
  for (const session of sessions) {
    secondsByDate.set(session.date, (secondsByDate.get(session.date) || 0) + session.seconds);
  }
  const monday = new Date(anchorDate);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + (weekOffset * 7));
  const dayFormat = new Intl.DateTimeFormat('en', { weekday: 'long' });
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return {
      dateKey: localDateKey(date),
      label: dayFormat.format(date).slice(0, 3),
      fullLabel: dayFormat.format(date),
      seconds: secondsByDate.get(localDateKey(date)) || 0,
    };
  });
}

function formatMinuteCount(seconds) {
  if (seconds > 0 && seconds < 60) return '<1';
  return String(Math.floor(seconds / 60));
}

function formatMinutePhrase(seconds) {
  if (seconds > 0 && seconds < 60) return 'less than a minute';
  const minutes = Math.floor(seconds / 60);
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

module.exports = { localDateKey, splitReadingSeconds, getActivityWeek, formatMinuteCount, formatMinutePhrase };
