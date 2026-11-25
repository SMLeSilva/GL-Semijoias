'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ItemVenda,
  ResumoFinanceiro,
} from '@/types/admin';
import {
  fetchAdminItemsAsync,
  addAdminItemAsync,
  updateAdminItemAsync,
  deleteAdminItemAsync,
  registrarVendaAsync,
  calculateResumoFinanceiro,
} from '@/lib/adminStorage';
import { categories } from '@/data/categories';
import {
  DollarSign,
  TrendingUp,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  ShoppingBag,
  X,
  Filter,
  RefreshCw,
  Sparkles,
  Boxes,
  CheckCircle2,
  AlertTriangle,
  Table,
  Calculator,
  Database,
  Cloud,
  WifiOff,
} from 'lucide-react';

type Toast = { message: string; type: 'success' | 'error' };

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Erro inesperado ao salvar.';
}

export default function AdminPage() {
  const [items, setItems] = useState<ItemVenda[]>([]);
  const [search, setSearch] = useState('');
  const [filterEstoque, setFilterEstoque] = useState<'TODOS' | 'DISPONIVEL' | 'ESGOTADO'>('TODOS');
  const [saveToast, setSaveToast] = useState<Toast | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Linhas com edição digitada ainda não gravada (gravação acontece ao sair do campo)
  const dirtyIdsRef = useRef<Set<number>>(new Set());
  // Mensagem de erro quando não foi possível carregar do Supabase
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Modais
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemVenda | null>(null);

  const [isVendaModalOpen, setIsVendaModalOpen] = useState(false);
  const [selectedVendaItem, setSelectedVendaItem] = useState<ItemVenda | null>(null);

  // Form de Produto (Novo / Editar Modal)
  const [formNome, setFormNome] = useState('');
  const [formValor, setFormValor] = useState('');
  const [formLucro, setFormLucro] = useState('');
  const [formEstoqueAtual, setFormEstoqueAtual] = useState('10');
  const [formObservacao, setFormObservacao] = useState('');
  const [formCategorySlug, setFormCategorySlug] = useState('brincos');

  // Form de Registrar Venda
  const [vendaQtd, setVendaQtd] = useState('1');

  // Retorna true se carregou do Supabase com sucesso
  const loadData = async (): Promise<boolean> => {
    setIsLoading(true);
    try {
      setItems(await fetchAdminItemsAsync());
      setLoadError(null);
      return true;
    } catch (err) {
      setItems([]);
      setLoadError(errorMessage(err));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const refreshData = async () => {
    if (await loadData()) showToast('Dados sincronizados!');
  };

  const showToast = (message: string, type: Toast['type'] = 'success') => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setSaveToast({ message, type });
    toastTimeoutRef.current = setTimeout(
      () => setSaveToast(null),
      type === 'error' ? 6000 : 2500
    );
  };

  // Quando uma gravação falha, avisa e recarrega do banco para a tela
  // não mostrar um dado que não foi salvo.
  const handleSaveError = async (err: unknown) => {
    showToast(errorMessage(err), 'error');
    await loadData();
  };

  const resumo: ResumoFinanceiro = useMemo(() => {
    return calculateResumoFinanceiro(items);
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.nome.toLowerCase().includes(search.toLowerCase()) ||
        String(item.id).includes(search) ||
        (item.observacao && item.observacao.toLowerCase().includes(search.toLowerCase()));

      let matchesEstoque = true;
      if (filterEstoque === 'DISPONIVEL') matchesEstoque = item.estoqueAtual > 0;
      if (filterEstoque === 'ESGOTADO') matchesEstoque = item.estoqueAtual === 0;

      return matchesSearch && matchesEstoque;
    });
  }, [items, search, filterEstoque]);

  // --- Handlers de Edição Direta estilo Excel ---
  // Digitar só altera a tela; a gravação acontece ao sair do campo (ou Enter).
  const applyCellChange = (item: ItemVenda, field: keyof ItemVenda, value: any): ItemVenda => {
    const newItem = { ...item, [field]: value };
    // Recalcular custo se valor ou lucro mudar
    if (field === 'valor' || field === 'lucro') {
      newItem.custo = Math.max(0, newItem.valor - newItem.lucro);
    }
    return newItem;
  };

  const handleCellChange = (id: number, field: keyof ItemVenda, value: any) => {
    dirtyIdsRef.current.add(id);
    setItems((prevItems) =>
      prevItems.map((item) => (item.id === id ? applyCellChange(item, field, value) : item))
    );
  };

  const persistItem = async (item: ItemVenda) => {
    try {
      const saved = await updateAdminItemAsync(item);
      setItems((prevItems) => prevItems.map((i) => (i.id === saved.id ? saved : i)));
      showToast('Alteração salva ✓');
    } catch (err) {
      await handleSaveError(err);
    }
  };

  const handleCellBlur = (id: number) => {
    if (!dirtyIdsRef.current.has(id)) return;
    dirtyIdsRef.current.delete(id);
    const item = items.find((i) => i.id === id);
    if (item) persistItem(item);
  };

  // Selects gravam na hora, pois a escolha já é a ação final
  const handleSelectChange = (item: ItemVenda, field: keyof ItemVenda, value: any) => {
    const newItem = applyCellChange(item, field, value);
    setItems((prevItems) => prevItems.map((i) => (i.id === item.id ? newItem : i)));
    persistItem(newItem);
  };

  const handleAddQuickRow = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const newItem = await addAdminItemAsync({
        nome: 'Novo Modelo (Edite aqui)',
        valor: 100.00,
        lucro: 50.00,
        estoqueAtual: 5,
        custo: 50.00,
        observacao: '',
        categorySlug: 'brincos',
      });
      setItems((prevItems) => [newItem, ...prevItems]);
      showToast(`Nova linha #${newItem.id} adicionada!`);
    } catch (err) {
      await handleSaveError(err);
    } finally {
      setIsSaving(false);
    }
  };

  // --- Handlers do Modal Tradicional ---
  const handleOpenNewItem = () => {
    setEditingItem(null);
    setFormNome('');
    setFormValor('');
    setFormLucro('');
    setFormEstoqueAtual('10');
    setFormObservacao('');
    setFormCategorySlug('brincos');
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const val = parseFloat(formValor) || 0;
    const luc = parseFloat(formLucro) || 0;
    const est = parseInt(formEstoqueAtual, 10) || 0;
    const cus = val - luc;

    setIsSaving(true);
    try {
      if (editingItem) {
        const saved = await updateAdminItemAsync({
          ...editingItem,
          nome: formNome,
          valor: val,
          lucro: luc,
          estoqueAtual: est,
          custo: cus,
          observacao: formObservacao,
          categorySlug: formCategorySlug,
        });
        setItems((prevItems) => prevItems.map((i) => (i.id === saved.id ? saved : i)));
        showToast('Modelo atualizado!');
      } else {
        const created = await addAdminItemAsync({
          nome: formNome,
          valor: val,
          lucro: luc,
          estoqueAtual: est,
          custo: cus,
          observacao: formObservacao,
          categorySlug: formCategorySlug,
        });
        setItems((prevItems) => [created, ...prevItems]);
        showToast('Novo modelo cadastrado!');
      }
      setIsItemModalOpen(false);
    } catch (err) {
      // Mantém o modal aberto para o usuário não perder o que digitou
      showToast(errorMessage(err), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm(`Tem certeza que deseja excluir o modelo #${id}?`)) return;
    try {
      await deleteAdminItemAsync(id);
      setItems((prevItems) => prevItems.filter((i) => i.id !== id));
      showToast(`Modelo #${id} excluído.`);
    } catch (err) {
      await handleSaveError(err);
    }
  };

  // --- Handlers de Venda ---
  const handleOpenVendaModal = (item: ItemVenda) => {
    setSelectedVendaItem(item);
    setVendaQtd('1');
    setIsVendaModalOpen(true);
  };

  const handleSaveVenda = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendaItem || isSaving) return;

    // Usa a versão mais recente da linha (pode ter sido editada após abrir o modal)
    const item = items.find((i) => i.id === selectedVendaItem.id) ?? selectedVendaItem;
    const q = parseInt(vendaQtd, 10) || 1;

    if (q > item.estoqueAtual) {
      alert(`Quantidade a vender (${q}) maior do que o estoque disponível (${item.estoqueAtual})!`);
      return;
    }

    setIsSaving(true);
    try {
      const saved = await registrarVendaAsync(item, q);
      setItems((prevItems) => prevItems.map((i) => (i.id === saved.id ? saved : i)));
      setIsVendaModalOpen(false);
      showToast(`Venda de ${q} un gravada no histórico!`);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  // Valores dinâmicos da venda no modal
  const qVenda = parseInt(vendaQtd, 10) || 0;
  const faturamentoVendaCalc = selectedVendaItem ? qVenda * selectedVendaItem.valor : 0;
  const lucroVendaCalc = selectedVendaItem ? qVenda * selectedVendaItem.lucro : 0;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Toast flutuante de confirmação estilo Excel */}
      {saveToast && (
        saveToast.type === 'error' ? (
          <div
            role="alert"
            className="fixed top-20 right-6 z-[60] max-w-sm bg-rose-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-2xl flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{saveToast.message}</span>
          </div>
        ) : (
          <div className="fixed top-20 right-6 z-[60] bg-emerald-500 text-neutral-950 px-4 py-2.5 rounded-xl font-bold text-xs shadow-2xl flex items-center gap-2 animate-bounce">
            <CheckCircle2 className="w-4 h-4" />
            <span>{saveToast.message}</span>
          </div>
        )
      )}

      {/* Cabeçalho Principal */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-wide flex items-center gap-2">
              Painel de Controle de Estoque & Vendas
              <Sparkles className="w-6 h-6 text-[#D4AF37]" />
            </h1>

            {isLoading ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-neutral-800 text-neutral-400 border border-neutral-700">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-pulse" />
                Conectando...
              </span>
            ) : loadError ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                Sem conexão com o banco
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Supabase Conectado
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Gestão simplificada de modelos, edição rápida de valores e saldo de estoque
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Botão Adicionar Modelo */}
          <button
            onClick={handleAddQuickRow}
            disabled={isSaving || isLoading || !!loadError}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-neutral-950 font-bold text-xs transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-wait"
            title="Inserir novo modelo na tabela"
          >
            <Plus className="w-4 h-4" />
            <span>+ Adicionar Modelo</span>
          </button>

          {/* Atualizar / Recarregar */}
          <button
            onClick={refreshData}
            disabled={isLoading}
            className="p-2 rounded-xl border border-neutral-800 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 transition-colors disabled:opacity-50"
            title="Atualizar Dados"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loadError ? (
        /* Falha ao conectar ao Supabase: não mostra dados desatualizados */
        <div
          role="alert"
          className="bg-neutral-900 border border-rose-500/30 rounded-2xl p-8 sm:p-10 text-center space-y-4"
        >
          <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center">
            <WifiOff className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-serif text-xl font-bold text-white">
              Não foi possível carregar o estoque
            </h2>
            <p className="text-sm text-neutral-400 max-w-lg mx-auto">{loadError}</p>
          </div>
          <button
            onClick={() => loadData()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#c49f27] text-neutral-950 font-bold text-xs transition-all disabled:opacity-50 disabled:cursor-wait"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            Tentar novamente
          </button>
        </div>
      ) : isLoading && items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16">
          <div className="w-8 h-8 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-neutral-400">Carregando estoque do Supabase...</span>
        </div>
      ) : (
      <>
      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Faturamento Total */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
              Total Faturado
            </span>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-bold text-white tracking-tight">
              {fmt(resumo.totalFaturado)}
            </div>
            <p className="text-[11px] text-emerald-400 flex items-center gap-1 font-medium">
              <TrendingUp className="w-3.5 h-3.5" />
              {resumo.qtdVendidosTotal} unidade(s) vendida(s)
            </p>
          </div>
        </div>

        {/* Lucro Acumulado */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
              Lucro Total Acumulado
            </span>
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/20 text-[#D4AF37] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-bold text-white tracking-tight">
              {fmt(resumo.totalLucro)}
            </div>
            <p className="text-[11px] text-[#D4AF37] font-medium">
              Lucro líquido gerado pelas vendas
            </p>
          </div>
        </div>

        {/* Peças em Estoque */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
              Saldo em Estoque
            </span>
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center">
              <Boxes className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-bold text-sky-400 tracking-tight">
              {resumo.qtdEstoqueTotal} un
            </div>
            <p className="text-[11px] text-neutral-400 font-medium">
              Em {resumo.totalModelos} modelo(s) cadastrado(s)
            </p>
          </div>
        </div>
      </div>

      {/* Busca e Filtros */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, nome ou notas..."
            className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#D4AF37] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <Filter className="w-3.5 h-3.5 text-neutral-500" />
          <span className="text-xs font-medium text-neutral-400">Estoque:</span>
          <select
            value={filterEstoque}
            onChange={(e) => setFilterEstoque(e.target.value as any)}
            className="bg-neutral-950 border border-neutral-800 text-xs text-white rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#D4AF37]"
          >
            <option value="TODOS">Todos os Produtos ({resumo.totalModelos})</option>
            <option value="DISPONIVEL">Disponíveis no Estoque (&gt; 0)</option>
            <option value="ESGOTADO">Esgotados (0 un)</option>
          </select>
        </div>
      </div>

      {/* TABELA PRINCIPAL DE EDIÇÃO DIRETA ESTILO EXCEL */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-neutral-950 text-neutral-400 uppercase font-semibold text-[11px] border-b border-neutral-800 tracking-wider">
              <tr>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-16 text-center">Código</th>
                <th className="py-3.5 px-4 border-r border-neutral-800/80 min-w-[220px]">Nome do Modelo</th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-32">Categoria</th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-24 text-center">Estoque</th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-24 text-center">Vendas</th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-36 min-w-[140px] text-right">Valor Un. (R$)</th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-36 min-w-[140px] text-right">Lucro Un. (R$)</th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-32 min-w-[125px] text-right text-neutral-500">
                  <span className="flex items-center justify-end gap-1" title="Fórmula Excel: Custo = Valor - Lucro">
                    <Calculator className="w-3 h-3 text-[#D4AF37]" /> Custo (fx)
                  </span>
                </th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-36 min-w-[140px] text-right">Total Faturado</th>
                <th className="py-3.5 px-3 border-r border-neutral-800/80 w-36 min-w-[140px] text-right text-[#D4AF37]">Total Lucro</th>
                <th className="py-3.5 px-4 border-r border-neutral-800/80 min-w-[180px]">Observações / Gaveta</th>
                <th className="py-3.5 px-4 text-center w-28">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/70 font-sans text-[12px]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-neutral-500">
                    Nenhum modelo cadastrado. Clique em <strong>"+ Linha Rápida"</strong> para começar!
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const custoCalc = item.custo ?? Math.max(0, item.valor - item.lucro);
                  const totalFaturadoItem = item.qtdVendida * item.valor;
                  const totalLucroItem = item.qtdVendida * item.lucro;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-neutral-800/30 transition-colors group border-b border-neutral-800/40"
                    >
                      {/* CÓDIGO (Readonly) */}
                      <td className="py-2.5 px-3 border-r border-neutral-800/50 font-mono font-bold text-[#D4AF37] text-center bg-neutral-950/40">
                        #{item.id}
                      </td>

                      {/* NOME DO MODELO (Input Direto) */}
                      <td className="py-1.5 px-2 border-r border-neutral-800/50">
                        <input
                          type="text"
                          value={item.nome}
                          onChange={(e) => handleCellChange(item.id, 'nome', e.target.value)}
                          onBlur={() => handleCellBlur(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          className="w-full bg-transparent hover:bg-neutral-950 focus:bg-neutral-950 border border-transparent hover:border-neutral-800 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] rounded-lg px-2.5 py-1.5 text-xs sm:text-sm text-white font-medium focus:outline-none transition-all"
                          placeholder="Nome do produto..."
                        />
                      </td>

                      {/* CATEGORIA (Select Direto) */}
                      <td className="py-1.5 px-2 border-r border-neutral-800/50">
                        <select
                          value={item.categorySlug || 'brincos'}
                          onChange={(e) => handleSelectChange(item, 'categorySlug', e.target.value)}
                          className="w-full bg-transparent hover:bg-neutral-950 focus:bg-neutral-950 border border-transparent hover:border-neutral-800 focus:border-[#D4AF37] text-neutral-300 rounded-lg px-2 py-1.5 text-xs sm:text-sm focus:outline-none transition-all"
                        >
                          {item.categorySlug && !categories.some((c) => c.slug === item.categorySlug) && (
                            <option value={item.categorySlug} disabled className="bg-neutral-900 text-rose-400">
                              Categoria removida ({item.categorySlug})
                            </option>
                          )}
                          {categories.map((c) => (
                            <option key={c.slug} value={c.slug} className="bg-neutral-900 text-white">
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* ESTOQUE ATUAL (Input Number Direto com badge visual) */}
                      <td className="py-1.5 px-2 border-r border-neutral-800/50 text-center">
                        <div className="flex items-center justify-center">
                          <input
                            type="number"
                            min="0"
                            value={item.estoqueAtual}
                            onChange={(e) => handleCellChange(item.id, 'estoqueAtual', parseInt(e.target.value, 10) || 0)}
                            onBlur={() => handleCellBlur(item.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            className={`w-20 text-center font-bold font-mono rounded-lg px-2 py-1.5 text-xs sm:text-sm focus:outline-none transition-all ${
                              item.estoqueAtual > 0
                                ? 'bg-sky-500/10 border border-sky-500/30 text-sky-400 focus:bg-neutral-950 focus:border-sky-500'
                                : 'bg-rose-500/10 border border-rose-500/30 text-rose-400 focus:bg-neutral-950 focus:border-rose-500'
                            }`}
                          />
                        </div>
                      </td>

                      {/* QTD VENDIDA (Readonly) */}
                      <td className="py-2.5 px-3 border-r border-neutral-800/50 text-center font-mono">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold inline-flex items-center gap-1">
                          <PackageCheck className="w-3.5 h-3.5" />
                          {item.qtdVendida} un
                        </span>
                      </td>

                      {/* VALOR UNITÁRIO (Input Number Direto - Amplo) */}
                      <td className="py-1.5 px-2 border-r border-neutral-800/50">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.valor}
                          onChange={(e) => handleCellChange(item.id, 'valor', parseFloat(e.target.value) || 0)}
                          onBlur={() => handleCellBlur(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          className="w-full text-right bg-neutral-950/40 hover:bg-neutral-950 focus:bg-neutral-950 border border-neutral-800/60 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] rounded-lg px-3 py-1.5 text-xs sm:text-sm text-white font-mono font-bold focus:outline-none transition-all"
                        />
                      </td>

                      {/* LUCRO UNITÁRIO (Input Number Direto - Amplo) */}
                      <td className="py-1.5 px-2 border-r border-neutral-800/50">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.lucro}
                          onChange={(e) => handleCellChange(item.id, 'lucro', parseFloat(e.target.value) || 0)}
                          onBlur={() => handleCellBlur(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          className="w-full text-right bg-neutral-950/40 hover:bg-neutral-950 focus:bg-neutral-950 border border-neutral-800/60 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-emerald-400 font-mono font-bold focus:outline-none transition-all"
                        />
                      </td>

                      {/* CUSTO UNITÁRIO (Fórmula Automática = Valor - Lucro) */}
                      <td className="py-2.5 px-3 border-r border-neutral-800/50 text-right font-mono text-xs sm:text-sm text-neutral-400 bg-neutral-950/20 font-medium">
                        {fmt(custoCalc)}
                      </td>

                      {/* TOTAL FATURADO (Calculado) */}
                      <td className="py-2.5 px-3 border-r border-neutral-800/50 text-right font-mono text-xs sm:text-sm font-bold text-white">
                        {fmt(totalFaturadoItem)}
                      </td>

                      {/* TOTAL LUCRO (Calculado) */}
                      <td className="py-2.5 px-3 border-r border-neutral-800/50 text-right font-mono text-xs sm:text-sm font-bold text-[#D4AF37]">
                        {fmt(totalLucroItem)}
                      </td>

                      {/* OBSERVAÇÕES / GAVETA (Input Direto) */}
                      <td className="py-1.5 px-2 border-r border-neutral-800/50">
                        <input
                          type="text"
                          value={item.observacao || ''}
                          onChange={(e) => handleCellChange(item.id, 'observacao', e.target.value)}
                          onBlur={() => handleCellBlur(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          placeholder="Anotações de localização..."
                          className="w-full bg-transparent hover:bg-neutral-950 focus:bg-neutral-950 border border-transparent hover:border-neutral-800 focus:border-neutral-600 rounded-lg px-2.5 py-1 text-xs text-neutral-300 placeholder:text-neutral-600 focus:outline-none transition-all"
                        />
                      </td>

                      {/* AÇÕES (Vender / Excluir) */}
                      <td className="py-2 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleOpenVendaModal(item)}
                            disabled={item.estoqueAtual === 0}
                            className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                              item.estoqueAtual > 0
                                ? 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-400 hover:text-neutral-950'
                                : 'bg-neutral-800 text-neutral-600 cursor-not-allowed'
                            }`}
                            title={item.estoqueAtual > 0 ? 'Registrar Venda' : 'Estoque Esgotado'}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white transition-colors"
                            title="Excluir Linha"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Rodapé da Tabela: Linha para Inserção Rápida */}
        <div className="p-3 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between">
          <button
            onClick={handleAddQuickRow}
            disabled={isSaving}
            className="flex items-center gap-2 text-xs font-bold text-emerald-400 hover:text-emerald-300 transition-colors px-3 py-1.5 rounded-lg hover:bg-neutral-900 border border-dashed border-emerald-500/30 disabled:opacity-50 disabled:cursor-wait"
          >
            <Plus className="w-4 h-4" />
            <span>+ Adicionar Novo Modelo</span>
          </button>
          <span className="text-[11px] text-neutral-500 font-mono">
            Total de linhas: {filteredItems.length} modelo(s)
          </span>
        </div>
      </div>
      </>
      )}

      {/* --- MODAL NOVO / EDITAR MODELO (OPCIONAL/SUPORTE) --- */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="relative w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
            <button
              onClick={() => setIsItemModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-neutral-400 hover:text-white rounded-full hover:bg-neutral-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="font-serif text-xl font-bold text-white tracking-wide">
                {editingItem ? `Editar Modelo #${editingItem.id}` : 'Cadastrar Novo Modelo no Estoque'}
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Você também pode editar diretamente em qualquer célula da planilha!
              </p>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">
                  Nome do Modelo / Peça
                </label>
                <input
                  type="text"
                  required
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  placeholder="Ex: Argola Tubo Cravejada Zircônias (BR-101)"
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-neutral-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-sky-400 mb-1">
                    Estoque Atual
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formEstoqueAtual}
                    onChange={(e) => setFormEstoqueAtual(e.target.value)}
                    placeholder="10"
                    className="w-full bg-neutral-950 border border-neutral-800 focus:border-sky-500 rounded-xl px-3 py-2.5 text-xs text-sky-300 font-bold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Valor Un. (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formValor}
                    onChange={(e) => setFormValor(e.target.value)}
                    placeholder="189.90"
                    className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-emerald-400 mb-1">
                    Lucro Un. (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formLucro}
                    onChange={(e) => setFormLucro(e.target.value)}
                    placeholder="120.00"
                    className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-xs text-emerald-400 font-bold focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">
                  Categoria
                </label>
                <select
                  value={formCategorySlug}
                  onChange={(e) => setFormCategorySlug(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={formObservacao}
                  onChange={(e) => setFormObservacao(e.target.value)}
                  placeholder="Ex: Localizado na gaveta A2, banho com verniz italiano"
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-neutral-600 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-neutral-800 text-neutral-400 hover:text-white text-xs font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#c49f27] text-neutral-950 font-bold text-xs transition-all shadow-md disabled:opacity-50 disabled:cursor-wait"
                >
                  Salvar Modelo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL REGISTRAR VENDA ULTRA RÁPIDO --- */}
      {isVendaModalOpen && selectedVendaItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="relative w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
            <button
              onClick={() => setIsVendaModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-neutral-400 hover:text-white rounded-full hover:bg-neutral-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-1">
                <ShoppingBag className="w-4 h-4" />
                Registrar Venda
              </div>
              <h3 className="font-serif text-lg font-bold text-white tracking-wide">
                {selectedVendaItem.nome}
              </h3>
              <p className="text-xs text-neutral-400 mt-1 flex items-center gap-2">
                <span>Preço Un: <strong className="text-white">{fmt(selectedVendaItem.valor)}</strong></span>
                <span>•</span>
                <span>Lucro Un: <strong className="text-emerald-400">{fmt(selectedVendaItem.lucro)}</strong></span>
                <span>•</span>
                <span>Estoque: <strong className="text-sky-400">{selectedVendaItem.estoqueAtual} un</strong></span>
              </p>
            </div>

            <form onSubmit={handleSaveVenda} className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-emerald-400 mb-1.5 text-center">
                  Quantidade a Vender
                </label>
                <input
                  type="number"
                  min="1"
                  max={selectedVendaItem.estoqueAtual}
                  required
                  autoFocus
                  value={vendaQtd}
                  onChange={(e) => setVendaQtd(e.target.value)}
                  className="w-full bg-neutral-950 border border-emerald-500/60 focus:border-emerald-500 rounded-2xl px-4 py-3 text-center text-2xl text-emerald-400 font-bold font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {/* Subtotal e Lucro Calculados em Tempo Real */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-neutral-400">Total Faturado Nesta Venda:</span>
                  <span className="text-base font-bold text-[#D4AF37] font-mono">
                    {fmt(faturamentoVendaCalc)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-neutral-800/80 pt-2">
                  <span className="text-xs text-neutral-400">Lucro Gerado Nesta Venda:</span>
                  <span className="text-base font-bold text-emerald-400 font-mono">
                    {fmt(lucroVendaCalc)}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsVendaModalOpen(false)}
                  className="w-1/2 py-3 rounded-xl border border-neutral-800 text-neutral-400 hover:text-white text-xs font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-1/2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-neutral-950 font-bold text-xs transition-all shadow-lg shadow-emerald-500/20 active:scale-95 disabled:opacity-50 disabled:cursor-wait"
                >
                  Confirmar Venda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
