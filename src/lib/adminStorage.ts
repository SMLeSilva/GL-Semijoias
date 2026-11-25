import { ItemVenda, ResumoFinanceiro, RegistroVenda } from '@/types/admin';
import { getCategoryBySlug } from '@/data/categories';
import { supabase, isSupabaseConfigured, mapRowToItemVenda, mapItemVendaToRow, ProdutoRow } from './supabase';

const STORAGE_KEY_AUTH = 'semijoias_admin_auth';

const FIRST_ID = 101;
const MAX_INSERT_ATTEMPTS = 3;

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

/* --- Erros do Supabase --- */

export type SupabaseErrorKind = 'not_configured' | 'connection' | 'missing_table' | 'permission' | 'unknown';

// Erro com mensagem já pronta para exibir ao usuário
export class SupabaseError extends Error {
  constructor(public kind: SupabaseErrorKind, message: string, public code = '') {
    super(message);
    this.name = 'SupabaseError';
  }
}

type PostgrestLikeError = { code?: string; message?: string };

function toSupabaseError(action: string, error: PostgrestLikeError | unknown): SupabaseError {
  const err = (error ?? {}) as PostgrestLikeError;
  const code = err.code ?? '';
  const message = err.message ?? String(error);

  if (/fetch failed|failed to fetch|network|ENOTFOUND|ECONNREFUSED|timeout/i.test(message)) {
    return new SupabaseError(
      'connection',
      `Sem conexão com o banco de dados ao ${action}. Verifique sua internet e se o projeto Supabase está ativo.`
    );
  }
  if (code === '42P01' || code === 'PGRST205') {
    return new SupabaseError(
      'missing_table',
      `A tabela "produtos" não existe no Supabase. Crie a tabela antes de usar o painel.`
    );
  }
  if (code === '42501' || /row-level security|permission denied/i.test(message)) {
    return new SupabaseError(
      'permission',
      `O Supabase recusou a operação ao ${action} (permissão/RLS). Verifique as políticas da tabela "produtos".`
    );
  }
  return new SupabaseError('unknown', `Erro ao ${action}: ${message}`, code);
}

function requireSupabase() {
  if (!supabase || !isSupabaseConfigured) {
    throw new SupabaseError(
      'not_configured',
      'Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY nas variáveis de ambiente (na Vercel, faça um Redeploy depois).'
    );
  }
  return supabase;
}

// Executa uma consulta e converte qualquer falha (inclusive de rede) em SupabaseError
async function run<T extends { error: PostgrestLikeError | null }>(
  action: string,
  query: () => PromiseLike<T>
): Promise<T> {
  let result: T;
  try {
    result = await query();
  } catch (err) {
    throw toSupabaseError(action, err);
  }
  if (result.error) throw toSupabaseError(action, result.error);
  return result;
}

/* --- Normalização --- */

// Lucro unitário = Valor de venda - Custo de compra (arredondado em centavos)
export function calcLucro(valor: number, custo: number): number {
  return Math.round((valor - custo) * 100) / 100;
}

// Garante lucro calculado a partir do custo e preenche o nome da categoria
function normalizeItem(item: ItemVenda): ItemVenda {
  const category = item.categorySlug ? getCategoryBySlug(item.categorySlug) : undefined;
  const custo = item.custo ?? item.valor - item.lucro;
  return {
    ...item,
    custo,
    lucro: calcLucro(item.valor, custo),
    categoryName: category?.name ?? item.categoryName ?? '',
  };
}

/* --- Operações (Supabase é a única fonte de dados) ---
 * Todas lançam SupabaseError com mensagem amigável quando falham.
 */

export async function fetchAdminItemsAsync(): Promise<ItemVenda[]> {
  const db = requireSupabase();
  const { data } = await run('carregar os produtos', () =>
    db.from('produtos').select('*').order('id', { ascending: false })
  );
  return ((data ?? []) as ProdutoRow[]).map(mapRowToItemVenda);
}

async function getNextId(): Promise<number> {
  const db = requireSupabase();
  const { data } = await run('gerar o código do produto', () =>
    db.from('produtos').select('id').order('id', { ascending: false }).limit(1)
  );
  const rows = (data ?? []) as { id: number }[];
  return rows.length > 0 ? Number(rows[0].id) + 1 : FIRST_ID;
}

export async function addAdminItemAsync(
  newItem: Omit<ItemVenda, 'id' | 'qtdVendida' | 'valorPago'>
): Promise<ItemVenda> {
  const db = requireSupabase();
  const base = {
    ...newItem,
    estoqueAtual: newItem.estoqueAtual ?? 1,
    qtdVendida: 0,
    valorPago: 0,
    historicoVendas: [],
  };

  // O código é calculado a partir do maior código no banco. Se outro
  // aparelho cadastrar ao mesmo tempo e o código colidir, tenta o próximo.
  for (let attempt = 1; ; attempt++) {
    const item = normalizeItem({ ...base, id: await getNextId() });
    try {
      await run('cadastrar o produto', () => db.from('produtos').insert([mapItemVendaToRow(item)]));
      return item;
    } catch (err) {
      const isDuplicateId = err instanceof SupabaseError && err.code === '23505';
      if (!isDuplicateId || attempt >= MAX_INSERT_ATTEMPTS) throw err;
    }
  }
}

export async function updateAdminItemAsync(updatedItem: ItemVenda): Promise<ItemVenda> {
  const db = requireSupabase();
  const item = normalizeItem(updatedItem);
  await run('salvar a alteração', () =>
    db.from('produtos').update(mapItemVendaToRow(item)).eq('id', item.id)
  );
  return item;
}

export async function deleteAdminItemAsync(id: number): Promise<void> {
  const db = requireSupabase();
  await run('excluir o produto', () => db.from('produtos').delete().eq('id', id));
}

// Registrar uma nova venda de X unidades de uma peça
export async function registrarVendaAsync(
  item: ItemVenda,
  qtdAVender: number,
  dataVenda?: string
): Promise<ItemVenda> {
  const totalVenda = qtdAVender * item.valor;
  const dataHoje = dataVenda || new Date().toISOString().split('T')[0];

  const novaTransacao: RegistroVenda = {
    id: `v-${item.id}-${Date.now()}`,
    dataVenda: dataHoje,
    quantidade: qtdAVender,
    valorTotal: totalVenda,
    formaPagamento: 'Venda Direta',
    statusPagamento: 'PAGO',
    valorPago: totalVenda,
  };

  return updateAdminItemAsync({
    ...item,
    qtdVendida: item.qtdVendida + qtdAVender,
    valorPago: (item.valorPago || 0) + totalVenda,
    historicoVendas: [novaTransacao, ...(item.historicoVendas || [])],
  });
}

const roundCents = (v: number) => Math.round(v * 100) / 100;

// Diminui a quantidade vendida de um modelo (para corrigir vendas a mais).
// Desconta das vendas mais recentes para as mais antigas, usando o preço
// de cada venda; vendas que chegam a 0 saem do histórico.
export async function diminuirVendasAsync(item: ItemVenda, qtdARemover: number): Promise<ItemVenda> {
  const total = Math.min(Math.floor(qtdARemover), item.qtdVendida);
  if (total <= 0) return item;

  let restante = total;
  let valorRemovido = 0;
  const novoHistorico: RegistroVenda[] = [];

  // O histórico é gravado com a venda mais recente primeiro
  for (const venda of item.historicoVendas || []) {
    if (restante === 0 || venda.quantidade <= 0) {
      novoHistorico.push(venda);
      continue;
    }
    const tirar = Math.min(restante, venda.quantidade);
    const precoUnitario = venda.valorTotal / venda.quantidade;
    const quantidade = venda.quantidade - tirar;
    restante -= tirar;
    valorRemovido += tirar * precoUnitario;

    if (quantidade > 0) {
      const valorTotal = roundCents(quantidade * precoUnitario);
      novoHistorico.push({ ...venda, quantidade, valorTotal, valorPago: valorTotal });
    }
  }

  // Unidades vendidas sem registro no histórico: usa o preço atual
  valorRemovido += restante * item.valor;

  return updateAdminItemAsync({
    ...item,
    qtdVendida: item.qtdVendida - total,
    valorPago: Math.max(0, roundCents((item.valorPago || 0) - valorRemovido)),
    historicoVendas: novoHistorico,
  });
}

export function calculateResumoFinanceiro(items: ItemVenda[]): ResumoFinanceiro {
  let totalFaturado = 0;
  let totalLucro = 0;
  let totalPago = 0;
  let qtdEstoqueTotal = 0;
  let qtdVendidosTotal = 0;

  items.forEach((item) => {
    const faturadoItem = item.qtdVendida * item.valor;
    const lucroItem = item.qtdVendida * item.lucro;

    totalFaturado += faturadoItem;
    totalLucro += lucroItem;
    totalPago += item.valorPago || faturadoItem;
    qtdEstoqueTotal += item.estoqueAtual || 0;
    qtdVendidosTotal += item.qtdVendida || 0;
  });

  return {
    totalFaturado,
    totalLucro,
    totalPago,
    qtdEstoqueTotal,
    qtdVendidosTotal,
    totalModelos: items.length,
  };
}

/* --- Autenticação & PIN --- */
// Não há PIN padrão: sem NEXT_PUBLIC_ADMIN_PIN definido, ninguém entra.

function getAdminPin(): string {
  return (process.env.NEXT_PUBLIC_ADMIN_PIN || '').trim();
}

export function isAdminPinConfigured(): boolean {
  return getAdminPin().length > 0;
}

// localStorage pode lançar erro (modo privado, armazenamento bloqueado);
// nesses casos o login segue funcionando só com o cookie.
function safeStorage(action: (storage: Storage) => void): void {
  try {
    action(localStorage);
  } catch (err) {
    console.warn('localStorage indisponível:', err);
  }
}

export function isAdminAuthenticated(): boolean {
  if (!isBrowser() || !isAdminPinConfigured()) return false;
  let auth: string | null = null;
  safeStorage((s) => {
    auth = s.getItem(STORAGE_KEY_AUTH);
  });
  if (auth === 'true') return true;
  return document.cookie.includes('semijoias_admin_auth=true');
}

export function loginAdmin(pinInput: string): boolean {
  if (!isAdminPinConfigured()) return false;
  if (pinInput.trim() === getAdminPin()) {
    if (isBrowser()) {
      safeStorage((s) => s.setItem(STORAGE_KEY_AUTH, 'true'));
      document.cookie = 'semijoias_admin_auth=true; path=/; max-age=86400';
    }
    return true;
  }
  return false;
}

export function logoutAdmin(): void {
  if (!isBrowser()) return;
  safeStorage((s) => s.removeItem(STORAGE_KEY_AUTH));
  document.cookie = 'semijoias_admin_auth=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
}
