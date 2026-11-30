import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';

import CampoDeData from '@/components/gestor/CampoDeData';
import { Ajuda, TelaDoGestor, useRecusa, useUmaPorVez } from '@/components/gestor/pecas';
import { useOSDeGestao } from '@/components/gestor/useOSDeGestao';
import { confirmar, Opcoes } from '@/components/formulario';
import { Aviso, Botao, Campo, Carregando } from '@/components/os/ui';
import { editarOS, foraDeHoje, listarTecnicos, opcoesDeTecnico, type MudancasDaOS, type OSDeGestao, type TecnicoDaGestao } from '@/lib/os/gestao';
import { ROTULO_PRIORIDADE, type Prioridade } from '@/lib/os/types';

/** Cargo Gestor: editar e reagendar. Só vai ao servidor o que mudou. */
export default function EditarOS() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { os, erro, carregar } = useOSDeGestao(Number(id));
  const recusa = useRecusa();
  const [tecnicos, setTecnicos] = useState<TecnicoDaGestao[] | null>(null);
  const [erroDosTecnicos, setErroDosTecnicos] = useState<string | null>(null);

  useEffect(() => {
    listarTecnicos().then(setTecnicos).catch(e => setErroDosTecnicos(recusa(e, 'Editar precisa de internet.', false)));
  }, [recusa]);

  const falha = erro ?? erroDosTecnicos;
  if (!os || !tecnicos) {
    return (
      <TelaDoGestor titulo="Editar">
        {falha ? <><Aviso texto={falha} /><Botao rotulo="Tentar de novo" onPress={() => { void carregar(); }} /></> : <Carregando />}
      </TelaDoGestor>
    );
  }
  return <Formulario key={os.id} os={os} tecnicos={tecnicos} />;
}

function Formulario({ os, tecnicos }: { os: OSDeGestao; tecnicos: TecnicoDaGestao[] }) {
  const router = useRouter();
  const recusa = useRecusa();
  const { ocupado, rodar } = useUmaPorVez();
  // o ponto de partida é o que foi aberto: uma atualização no meio não apaga o que se digitou
  const [antes] = useState(os);
  const [titulo, setTitulo] = useState(antes.titulo);
  const [descricao, setDescricao] = useState(antes.descricao);
  const [prioridade, setPrioridade] = useState<Prioridade>(antes.prioridade);
  const [tecnico, setTecnico] = useState<number | null>(antes.tecnico?.id ?? null);
  const [data, setData] = useState<Date | null | undefined>(() => (antes.agendada_para ? new Date(antes.agendada_para) : null));
  const [erro, setErro] = useState<string | null>(null);

  const minuto = (d: Date) => Math.floor(d.getTime() / 60_000);
  const mudouData = !!data && (!antes.agendada_para || minuto(data) !== minuto(new Date(antes.agendada_para)));
  const mudancas: MudancasDaOS = {
    ...(titulo.trim() !== antes.titulo ? { titulo: titulo.trim() } : {}),
    ...(descricao.trim() !== antes.descricao ? { descricao: descricao.trim() } : {}),
    ...(prioridade !== antes.prioridade ? { prioridade } : {}),
    // o app não oferece tirar o técnico nem a data (decisão de 30/11/2026)
    ...(tecnico !== null && tecnico !== (antes.tecnico?.id ?? null) ? { tecnico_id: tecnico } : {}),
    ...(mudouData && data ? { agendada_para: data.toISOString() } : {}),
  };
  const mudou = Object.keys(mudancas).length > 0;
  // undefined = data pela metade ou que não existe
  const valida = titulo.trim().length >= 3 && data !== undefined;

  const salvar = () => rodar('salvar', async () => {
    if (mudancas.agendada_para && foraDeHoje(new Date(mudancas.agendada_para))
      && !(await confirmar('Remarcar para outro dia?', 'A OS sai da sua lista assim que salvar.', 'Remarcar'))) return;
    setErro(null);
    try {
      await editarOS(antes.id, mudancas);
      // fora de hoje, o detalhe responde 404 e volta à lista com o aviso
      router.back();
    } catch (e) {
      setErro(recusa(e));
    }
  });

  return (
    <TelaDoGestor titulo={`Editar ${antes.numero}`}>
      <Campo rotulo="Título" value={titulo} onChangeText={setTitulo} maxLength={150} />
      <Campo rotulo="O que fazer" value={descricao} onChangeText={setDescricao} multiline maxLength={4000} />
      <Opcoes rotulo="Prioridade" valor={prioridade} onChange={setPrioridade}
        opcoes={(Object.keys(ROTULO_PRIORIDADE) as Prioridade[]).map(p => ({ valor: p, rotulo: ROTULO_PRIORIDADE[p] }))} />
      {os.situacao === 'andamento' ? (
        <Ajuda>Técnico: {os.tecnico?.nome ?? 'Sem técnico'}. Com a OS em andamento não dá para trocar.</Ajuda>
      ) : (
        <Opcoes rotulo="Técnico" valor={tecnico} onChange={setTecnico} opcoes={opcoesDeTecnico(tecnicos)} />
      )}
      <CampoDeData valor={data} onChange={setData} />
      {erro && <Aviso texto={erro} />}
      <Botao rotulo="Salvar" carregando={ocupado === 'salvar'} desativado={!mudou || !valida || !!ocupado} onPress={() => { void salvar(); }} />
    </TelaDoGestor>
  );
}
