// Forma comparable de un texto: "Núñez " y "NUNEZ" dan "nunez".
export function toTextKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
