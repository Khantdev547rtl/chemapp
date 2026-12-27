import { QuestionType } from '@/types/quiz';

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"'’“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export function gradeAnswerSmart(
  type: QuestionType,
  expectedRaw: string,
  givenRaw: string
): { isMatch: boolean; nearTypo: boolean } {
  const givenNorm = normalizeText(givenRaw);
  if (!givenNorm) return { isMatch: false, nearTypo: false };

  const candidates = expectedRaw
    .split('/')
    .map((part) => normalizeText(part))
    .filter(Boolean);

  if (type === 'MULTIPLE_CHOICE' || type === 'TRUE_OR_FALSE') {
    const exact = candidates.some((c) => givenNorm === c || c.startsWith(`${givenNorm} `));
    return { isMatch: exact, nearTypo: false };
  }

  for (const exp of candidates) {
    if (givenNorm === exp) {
      return { isMatch: true, nearTypo: false };
    }
    const maxLen = Math.max(givenNorm.length, exp.length);
    const allowedTypos = maxLen >= 8 ? 2 : maxLen >= 5 ? 1 : 0;
    if (allowedTypos > 0) {
      const dist = levenshteinDistance(givenNorm, exp);
      if (dist <= allowedTypos) {
        return { isMatch: true, nearTypo: true };
      }
    }
  }

  return { isMatch: false, nearTypo: false };
}
