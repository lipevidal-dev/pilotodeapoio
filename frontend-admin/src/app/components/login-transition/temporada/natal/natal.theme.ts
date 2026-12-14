/** Janela do Natal: 1–26 de dezembro (inclui o dia 25). */
export function isNatalSeason(now: Date = new Date()): boolean {
  return now.getMonth() === 11 && now.getDate() >= 1 && now.getDate() <= 26;
}
