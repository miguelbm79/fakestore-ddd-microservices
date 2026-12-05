/**
 * "http://host/api///" -> "http://host/api". Written as a loop on purpose: the regex
 * equivalent (/\/+$/) backtracks on long inputs (ReDoS, Sonar rule S5852).
 */
export function stripTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') {
    end--;
  }
  return url.slice(0, end);
}
