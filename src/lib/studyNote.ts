'use client';

export function formatBoldReason(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '**Reason:** Review the core concept and formula for this question.';
  if (trimmed.startsWith('**')) return trimmed;
  return `**Reason:** ${trimmed}`;
}

export function buildInstantNote(params: {
  subject: 'Chemistry' | 'Physics';
  question: string;
  correctAnswer: string;
  userAnswer?: string;
  isCorrect: boolean;
  existingNote?: string;
}): string {
  const { subject, question, correctAnswer, userAnswer, isCorrect, existingNote } = params;

  if (existingNote && existingNote.trim().length > 0) {
    return formatBoldReason(existingNote);
  }

  if (isCorrect) {
    return `**Verified (${subject}):** Your selection matches **${correctAnswer}**. Keep this rule consistent for exam recall.`;
  }

  const chosenPart = userAnswer ? `You selected **${userAnswer}**, ` : '';
  const shortQ = question.length > 110 ? `${question.slice(0, 110).trim()}...` : question;
  return `**Reason:** ${chosenPart}but the required answer for "${shortQ}" is **${correctAnswer}**. Double-check the definition, unit, or condition before moving on.`;
}
