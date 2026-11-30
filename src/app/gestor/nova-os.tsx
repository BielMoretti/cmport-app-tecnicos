import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';

import CampoDeData from '@/components/gestor/CampoDeData';
import { Ajuda, TelaDoGestor, useRecusa, useUmaPorVez } from '@/components/gestor/pecas';
import { Botao as BotaoDoApp, confirmar, Opcoes } from '@/components/formulario';
import { Linha } from '@/components/os/leitura';
import { Aviso, Botao, Campo, Carregando, Cartao } from '@/components/os/ui';
import {
  abrirOS, deixarRecado, foraDeHoje, listarCondominios, listarTecnicos, listarTipos, opcoesDeTecnico,
  type CondominioDaGestao, type TecnicoDaGestao, type TipoDeOS,
} from '@/lib/os/gestao';
import { ApiError } from '@/lib/os/api';
import { novaIdentidade } from '@/lib/os/regras';
import { nomeLegivel } from '@/lib/texto';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MAX_ACHADOS = 8;

/** Cargo Gestor: abrir uma OS. Tela curta; o resto se completa na dash. */
export default function NovaOS() {
  const router = useRouter();
  const recusa = useRecusa();
  const { ocupado, rodar } = useUmaPorVez();
  const [dados, setDados] = useState<{ condominios: CondominioDaGestao[]; tipos: TipoDeOS[]; tecnicos: TecnicoDaGestao[] } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [condominio, setCondominio] = useState<CondominioDaGestao | null>(null);
  const [tipo, setTipo] = useState<number | null>(null);
  const [descricao, setDescricao] = useState('');
  const [tecnico, setTecnico] = useState<number | null>(null);
  const [data, setData] = useState<Date | null | undefined>(null);
  // uma identidade por formulário, repetida no reenvio: o servidor não abre a OS duas vezes
  const [identidade] = useState(() => novaIdentidade('os'));

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const [condominios, tipos, tecnicos] = await Promise.all([listarCondominios(), listarTipos(), listarTecnicos()]);
      setDados({ condominios, tipos, tecnicos });
    } catch (e) {
      setErro(e instanceof ApiError && e.status === 404 ? e.message : recusa(e, 'Abrir OS precisa de internet.', false));
    }
  }, [recusa]);
  useEffect(() => { void carregar(); }, [carregar]);

  const achados = useMemo(() => {
    const q = semAcento(busca.trim());
    if (!q || !dados) return [];
    return dados.condominios.filter(c => semAcento(`${c.nome} ${c.endereco ?? ''}`).includes(q));
  }, [busca, dados]);

  const completa = !!condominio && tipo !== null && tecnico !== null && descricao.trim().length >= 3 && data !== undefined;

  const abrir = () => rodar('abrir', async () => {
    if (!condominio || tipo === null || tecnico === null || data === undefined) return;
    const outroDia = foraDeHoje(data);
    if (outroDia && !(await confirmar('Abrir para outro dia?',
      'Essa OS não é de hoje: depois de aberta, ela não aparece na sua lista.', 'Abrir assim mesmo'))) return;
    setErro(null);
    try {
      const nova = await abrirOS({
        condominio_id: condominio.id, tipo_id: tipo, tecnico_id: tecnico, descricao: descricao.trim(),
        agendada_para: data?.toISOString(), id_cliente: identidade,
      });
      if (outroDia) {
        deixarRecado(`${nova.numero} aberta para outro dia. Ela aparece na sua lista na data marcada.`);
        router.dismissTo('/supervisao');
      } else router.replace({ pathname: '/gestor/os/[id]', params: { id: String(nova.id) } });
    } catch (e) {
      // 404 aqui não é de uma OS: fica no formulário
      if (e instanceof ApiError && e.status === 404) setErro(e.message);
      else setErro(recusa(e, 'Toque em "Abrir OS" de novo: não duplica. Se ela já foi criada, abre como foi enviada da primeira vez; confira.'));
    }
  });

  if (!dados) {
    return (
      <TelaDoGestor titulo="Nova OS">
        {erro ? <><Aviso texto={erro} /><Botao rotulo="Tentar de novo" onPress={() => { void carregar(); }} /></> : <Carregando />}
      </TelaDoGestor>
    );
  }

  return (
    <TelaDoGestor titulo="Nova OS">
      {condominio ? (
        <Cartao>
          <Linha rotulo="Condomínio" valor={nomeLegivel(condominio.nome)} />
          <Botao tipo="secundario" rotulo="Trocar o condomínio" onPress={() => setCondominio(null)} />
        </Cartao>
      ) : (
        <Cartao>
          <Campo rotulo="Condomínio" value={busca} onChangeText={setBusca} placeholder="Busque pelo nome ou endereço" autoCorrect={false} />
          {achados.slice(0, MAX_ACHADOS).map(c => (
            <BotaoDoApp key={c.id} variante="secundario" titulo={nomeLegivel(c.nome)} onPress={() => { setCondominio(c); setBusca(''); }} />
          ))}
          {!!busca.trim() && achados.length === 0 && <Ajuda>Nenhum condomínio com esse nome.</Ajuda>}
          {achados.length > MAX_ACHADOS && <Ajuda>Mais {achados.length - MAX_ACHADOS}: escreva mais um pouco.</Ajuda>}
        </Cartao>
      )}

      <Opcoes rotulo="Tipo" valor={tipo} onChange={setTipo}
        opcoes={dados.tipos.filter(t => t.ativo).map(t => ({ valor: t.id, rotulo: t.nome }))} />
      <Campo rotulo="O que fazer" value={descricao} onChangeText={setDescricao} multiline maxLength={4000}
        placeholder="A primeira linha vira o título da OS" />
      <Opcoes rotulo="Técnico" valor={tecnico} onChange={setTecnico} opcoes={opcoesDeTecnico(dados.tecnicos)} />
      <CampoDeData valor={data} onChange={setData} permiteAgora />

      {erro && <Aviso texto={erro} />}
      <Botao rotulo="Abrir OS" carregando={ocupado === 'abrir'} desativado={!completa || !!ocupado} onPress={() => { void abrir(); }} />
      {!completa && <Ajuda>Escolha condomínio, tipo e técnico, e escreva o que fazer.</Ajuda>}
    </TelaDoGestor>
  );
}
