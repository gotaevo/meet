'use client';

/** Small fetch helper for the account pages: returns `{ ok, data, error }`. */
export async function api<T = unknown>(
  url: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    }
    return res.ok ? { ok: true, data } : { ok: false, error: data.error ?? 'Algo deu errado.' };
  } catch {
    return { ok: false, error: 'Sem conexão. Tente de novo.' };
  }
}

/**
 * Suggests a strong, easy-to-type password like "k7mq2xwph9ra" (~60 bits).
 * No hyphens or spaces, so a double-click selects the whole thing when copying.
 */
export function suggestPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes (l/1, o/0, i)
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Ready-to-send text with everything a new person needs to log in. */
export function accessMessage(name: string, email: string, password: string) {
  return [
    `Olá, ${name.split(' ')[0]}! Seu acesso ao Taevo Meet:`,
    '',
    `Site: ${window.location.origin}/login`,
    `E-mail: ${email}`,
    `Senha: ${password}`,
    '',
    'Depois de entrar, você pode trocar a senha clicando no seu nome, no topo da página.',
  ].join('\n');
}
