/**
 * A ceiling in time: `perMinute` in any minute, and five times as many in any
 * hour. In memory, because the site runs as one process. The function it gives
 * says whether there is room for one more, and counts it if there is.
 */
export function ceiling(perMinute: number) {
  const taken: number[] = [];
  return (now = Date.now()) => {
    while (taken.length && now - taken[0] >= 3_600_000) taken.shift();
    if (taken.length >= perMinute * 5 || taken.filter((at) => now - at < 60_000).length >= perMinute) return false;
    taken.push(now);
    return true;
  };
}
