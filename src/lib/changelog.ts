import { APP_VERSION } from './version';

export interface ChangelogItem {
  title: string;
  /** One or two sentences, plain language */
  description: string;
  /** Shows "by user request" next to the title (never names anyone) */
  userRequest?: boolean;
}

export interface ChangelogEntry {
  version: string;
  /** YYYY-MM-DD */
  date: string;
  items: ChangelogItem[];
}

/**
 * Release notes shown in What's New, newest first. Add an entry for each
 * release with user-facing changes; releases without one show nothing.
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.3.0',
    date: '2026-11-05',
    items: [
      {
        title: 'Tamanho dos Rótulos',
        description: 'Números de hexágonos, símbolos e emblemas agora escalam com o tamanho do hexágono, ficando legíveis em imagens grandes do mapa. Ajuste em Tamanho do Rótulo nas Configurações.',
        userRequest: true,
      },
      {
        title: 'Marcadores de Hexágono',
        description: 'Ícones móveis para seu grupo, destino ou qualquer um que você deixou para trás. Selecione um hexágono e toque em um marcador no topo do painel para movê-lo até lá. Gerencie-os pelo 📍 na barra de ferramentas.',
        userRequest: true,
      },
      {
        title: 'Trilhas dos Marcadores',
        description: 'Marcadores podem registrar a rota que percorrem, desenhada como uma linha no mapa. O marcador inicial do Grupo registra sua trilha e marca hexágonos como explorados ao passar. Oculte trilhas a qualquer momento; elas continuam registrando.',
        userRequest: true,
      },
      {
        title: 'Indicadores de Explorados',
        description: 'O ponto verde dos hexágonos explorados agora pode ser desativado nas Configurações.',
      },
      {
        title: 'Melhor em tablets',
        description: 'Confirmações e erros usam diálogos internos, e contagens da barra de ferramentas, nomes de terreno e endereços de links não precisam mais de passar o mouse.',
      },
    ],
  },
];

/** Compare "1.10.0" vs "1.9.0" numerically by part: negative, 0 or positive */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Every entry up to the running version (for reopening What's New) */
export function getReleasedEntries(current = APP_VERSION): ChangelogEntry[] {
  return CHANGELOG.filter(e => compareVersions(e.version, current) <= 0);
}

/**
 * Entries a returning user hasn't seen yet. Users from before What's New
 * existed (no lastSeenVersion) get only the current version's entry.
 */
export function getUnseenEntries(lastSeenVersion: string | undefined, current = APP_VERSION): ChangelogEntry[] {
  const released = getReleasedEntries(current);
  if (lastSeenVersion === undefined) {
    return released.filter(e => compareVersions(e.version, current) === 0);
  }
  return released.filter(e => compareVersions(e.version, lastSeenVersion) > 0);
}
