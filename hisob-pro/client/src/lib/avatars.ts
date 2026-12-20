/** 😀 Смайликҳои корбар (ҳамон рӯйхат дар server/src/lib/avatars.ts) */
export const AVATARS = [
  '😀', '😎', '🤠', '🥳', '😇', '🤓', '🧐', '😺', '🦁', '🐯', '🐻', '🐼', '🐨', '🦊', '🐸', '🐵',
  '🦄', '🐝', '🦋', '🐬', '🦅', '🌟', '🔥', '💎', '🚀', '⚡', '🌈', '🍀', '🌻', '🍉', '🎯', '👑',
];

/** Смайлики корбар: интихоби худаш ё худкор аз id (ҳар клиент — смайлики худаш, ҳамеша ҳамон) */
export function avatarOf(u: { id?: string; avatar?: string | null } | null | undefined) {
  if (u?.avatar) return u.avatar;
  const id = u?.id ?? '';
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATARS[h % AVATARS.length];
}
