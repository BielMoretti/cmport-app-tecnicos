/**
 * Cargo Gestor: administrar as OS de hoje. Nada aqui entra na fila nem fica guardado no celular: as
 * ações exigem conexão. A lista é a mesma do Supervisor (supervisao.ts). O servidor autoriza cada rota.
 *
 *   GET  /gestor/os/{id}                       a OS completa (404 fora de hoje ou solicitada)
 *   GET  /gestao/condominios | tipos | tecnicos
 *   POST /gestao/os                            abrir (`id_cliente`: repetir o pedido não duplica)
 *   PATCH|POST /gestao/os/{id}…                as ações
 */
import { api, ApiError, enviarArquivo } from './api';
import type { Foto, Marcacao, OrdemServico, Prioridade, Referencia } from './types';

export interface FotoDeGestao extends Foto {
  adicionada_por?: string | null;
  oculta_por?: string | null;
}

export interface EventoDaOS {
  em: string;
  tipo: string;
  quem: string;
  detalhe?: string | null;
}

export interface OSDeGestao extends Omit<OrdemServico, 'fotos'> {
  fotos: FotoDeGestao[];
  fotos_ocultas: FotoDeGestao[];
  eventos: EventoDaOS[];
  criada_por?: string | null;
  cancelada_em?: string | null;
  cancelada_por?: string | null;
  /** código e endereço do link do síndico; nulos = link desligado */
  link_codigo?: string | null;
  link_url?: string | null;
  liberada_por?: string | null;
  liberada_em?: string | null;
  conclusao_distancia_m?: number | null;
  assinatura_local?: Marcacao | null;
  assinatura_distancia_m?: number | null;
  relatorio_corrigido_em?: string | null;
  relatorio_corrigido_por?: string | null;
  recorrencia_id?: number | null;
}

export interface CondominioDaGestao { id: number; nome: string; endereco: string }
export interface TipoDeOS { id: number; nome: string; itens: string[]; ativo: boolean }
export interface TecnicoDaGestao { id: number; nome: string; ativo: boolean; cargo?: string }

export interface NovaOS {
  condominio_id: number;
  tipo_id: number;
  descricao: string;
  tecnico_id: number;
  /** ausente = agora */
  agendada_para?: string;
  id_cliente: string;
}

export interface MudancasDaOS {
  titulo?: string;
  descricao?: string;
  prioridade?: Prioridade;
  tecnico_id?: number;
  agendada_para?: string;
}

export interface CorrecaoDoRelatorio {
  titulo?: string;
  descricao?: string;
  relato?: string;
  assinatura_nome?: string;
  checklist?: { id: number; texto?: string; feito?: boolean }[];
  fotos?: { id: number; legenda?: string; oculta?: boolean }[];
}

export interface Contato { nome: string; email: string; funcao?: string | null }

const FORMATO = 'O servidor mandou uma resposta num formato que o app não conhece.';
// o e-mail leva o PDF junto: demora mais que um pedido comum
const PRAZO_DO_EMAIL_MS = 120_000;

/** Resposta diferente vira mensagem na tela, nunca lista quebrada (no celular isso fecha o app). */
async function lista<T>(path: string): Promise<T[]> {
  const r = await api<T[]>(path);
  if (!Array.isArray(r)) throw new ApiError(502, FORMATO);
  return r;
}

export async function obterOSDeGestao(id: number): Promise<OSDeGestao> {
  const r = await api<Partial<OSDeGestao> | null>(`/gestor/os/${id}`);
  if (!r || typeof r.id !== 'number' || !r.cliente) throw new ApiError(502, FORMATO);
  const emLista = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
  return {
    ...(r as OSDeGestao),
    checklist: emLista(r.checklist), fotos: emLista(r.fotos), fotos_ocultas: emLista(r.fotos_ocultas),
    eventos: emLista(r.eventos), mensagens: emLista(r.mensagens), audios: emLista(r.audios),
  };
}

export const listarCondominios = () => lista<CondominioDaGestao>('/gestao/condominios');
export const listarTipos = () => lista<TipoDeOS>('/gestao/tipos');
export const listarTecnicos = () => lista<TecnicoDaGestao>('/gestao/tecnicos');

/** Quem pode receber OS: ativo e que não seja Gestor. */
export const podeReceberOS = (t: TecnicoDaGestao) => t.ativo && t.cargo !== 'gestor';
export const opcoesDeTecnico = (todos: TecnicoDaGestao[]) => todos.filter(podeReceberOS)
  .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(t => ({ valor: t.id, rotulo: t.nome }));

const post = <T = Referencia>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body });
const daOS = (id: number, resto: string) => `/gestao/os/${id}${resto}`;

export const abrirOS = (dados: NovaOS) => api<{ id: number; numero: string }>('/gestao/os', { method: 'POST', body: dados });
export const editarOS = (id: number, mudancas: MudancasDaOS) => api(daOS(id, ''), { method: 'PATCH', body: mudancas });
export const novoItem = (id: number, texto: string) => post(daOS(id, '/checklist'), { texto });
export const cancelarOS = (id: number, motivo: string) => post(daOS(id, '/cancelar'), { motivo });
export const liberarLonge = (id: number) => post(daOS(id, '/liberar-longe'));
export const desfazerLiberacao = (id: number) => post(daOS(id, '/liberar-longe/desfazer'));
export const mandarMensagemDoEscritorio = (id: number, texto: string) => post(daOS(id, '/mensagens'), { texto });
export const listarContatos = (id: number) => lista<Contato>(daOS(id, '/contatos'));
export const enviarAoCliente = (id: number, dados: { para: string[]; mensagem?: string; com_link: boolean }) =>
  api<{ para?: string[] }>(daOS(id, '/enviar'), { method: 'POST', body: dados, prazoMs: PRAZO_DO_EMAIL_MS });
export const ligarLink = (id: number) => post(daOS(id, '/link'));
export const desligarLink = (id: number) => post(daOS(id, '/link/desligar'));
export const excluirOS = (id: number, motivo: string) => post<null>(daOS(id, '/excluir'), { motivo });
export const corrigirRelatorio = (id: number, dados: CorrecaoDoRelatorio) =>
  api(daOS(id, '/relatorio'), { method: 'PATCH', body: dados });
export const fotoNoRelatorio = (id: number, arquivo: { uri: string; nome: string; tipo: string }, legenda: string) =>
  enviarArquivo(daOS(id, '/relatorio/fotos'), arquivo, { legenda });

/**
 * Sem resposta ou erro do servidor (502, 504, 524 do Cloudflare): a escrita pode ter acontecido. O 503
 * fica de fora: o servidor não conferiu o login e não fez nada.
 */
export const talvezTenhaIdo = (e: unknown) => e instanceof ApiError && (e.status === 0 || (e.status >= 500 && e.status !== 503));

/**
 * O texto do erro. Numa escrita sem confirmação, não afirma que nada foi enviado nem manda tentar de
 * novo: diz o que conferir. `escrita` = false para leituras (o conselho só vale sem resposta).
 */
export function textoDoErro(e: unknown, conselho = 'Confira a OS antes de repetir.', escrita = true): string {
  if (e instanceof ApiError && (escrita ? talvezTenhaIdo(e) : e.status === 0)) {
    return `${e.message.replace(' Tente novamente.', '')} ${conselho}`;
  }
  return e instanceof Error ? e.message : 'Não deu certo. Tente de novo.';
}

/** Brasília (UTC−3, sem horário de verão): o "hoje" do Gestor é o do servidor, não o do aparelho. */
export const diaDeBrasilia = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
/** Data que tira a OS da lista do Gestor; `null` = agora. */
export const foraDeHoje = (d: Date | null, agora = new Date()) => !!d && diaDeBrasilia(d) !== diaDeBrasilia(agora);

// recado de uma tela para a lista (ex.: a OS saiu de hoje); a lista pega uma vez
let recado: string | null = null;
export const deixarRecado = (texto: string) => { recado = texto; };
export function pegarRecado(): string | null {
  const r = recado;
  recado = null;
  return r;
}
