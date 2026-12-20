/** 😀 Смайликҳои корбар — ҳамин рӯйхат дар client/src/lib/avatars.ts ҳам ҳаст */
export const AVATARS = [
  '😀', '😎', '🤠', '🥳', '😇', '🤓', '🧐', '😺', '🦁', '🐯', '🐻', '🐼', '🐨', '🦊', '🐸', '🐵',
  '🦄', '🐝', '🦋', '🐬', '🦅', '🌟', '🔥', '💎', '🚀', '⚡', '🌈', '🍀', '🌻', '🍉', '🎯', '👑',
] as const;
export const isAvatar = (s: string) => (AVATARS as readonly string[]).includes(s);
