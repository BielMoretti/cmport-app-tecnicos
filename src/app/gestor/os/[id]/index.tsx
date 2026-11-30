import { useCallback, useState } from 'react';
import { Image, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';

import { Ajuda, TelaDoGestor, useRecusa, useUmaPorVez } from '@/components/gestor/pecas';
import { useOSDeGestao } from '@/components/gestor/useOSDeGestao';
import { confirmar } from '@/components/formulario';
import { VerAssinatura } from '@/components/os/Assinatura';
import { TocarAudio } from '@/components/os/AudioDaOS';
import FotoDaOS from '@/components/os/FotoDaOS';
import { Linha, Secao } from '@/components/os/leitura';
import { Aviso, Botao, Campo, Carregando, Cartao, SeloSituacao } from '@/components/os/ui';
import { useEstilos } from '@/contexts/TemaContext';
import { urlAbsoluta } from '@/lib/config';
import { ApiError } from '@/lib/os/api';
import {
  cancelarOS, deixarRecado, desfazerLiberacao, desligarLink, excluirOS, liberarLonge, ligarLink, mandarMensagemDoEscritorio, novoItem,
  talvezTenhaIdo, type FotoDeGestao, type OSDeGestao,
} from '@/lib/os/gestao';
import { descreverMarcacao } from '@/lib/os/local';
import { estaACaminho, passouDoPrazo, quando } from '@/lib/os/ordens';
import { abrirPdf } from '@/lib/os/pdf';
import { ROTULO_PRIORIDADE } from '@/lib/os/types';
import { componentes, corpo, espaco, fontes, raio, type Paleta } from '@/lib/tema';

const INTERVALO_MS = 30_000;

const metros = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m} m`);
const nomeDoEvento = (tipo: string) => tipo.replace(/_/g, ' ');

/** Cargo Gestor: a OS de hoje, para administrar. Nada de atendimento aqui. */
export default function OSDoGestor() {
  const styles = useEstilos(criarEstilos);
  const router = useRouter();
  const recusa = useRecusa();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { os, erro: erroDaCarga, carregar } = useOSDeGestao(Number(id), INTERVALO_MS);
  const { ocupado, rodar } = useUmaPorVez();
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState('');
  const [item, setItem] = useState('');
  // cancelar e excluir pedem o motivo antes de confirmar
  const [comMotivo, setComMotivo] = useState<'cancelar' | 'excluir' | null>(null);
  const [motivo, setMotivo] = useState('');
  const [vendo, setVendo] = useState<number | null>(null);
  // voltando de editar ou enviar, a recusa antiga não fica na tela
  useFocusEffect(useCallback(() => { setErro(null); setAviso(null); }, []));

  /**
   * Faz a ação e busca a OS de novo; na recusa (409) a tela passa a mostrar como ela está agora. Sem
   * confirmação, `conferir` procura na OS o que ia ser criado: o servidor ainda não evita o repetido.
   */
  const agir = (nome: string, acao: () => Promise<unknown>,
    conferir?: { chegou: (nova: OSDeGestao) => boolean; limpar: () => void }) => rodar(nome, async () => {
    setErro(null);
    setAviso(null);
    let falha: unknown = null;
    try {
      await acao();
    } catch (e) {
      falha = e;
      setErro(recusa(e));
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return;
    }
    const nova = await carregar();
    if (nova && conferir && talvezTenhaIdo(falha) && conferir.chegou(nova)) {
      conferir.limpar();
      setErro(null);
      setAviso('Chegou: não precisa repetir.');
    }
  });

  if (!os) {
    return (
      <TelaDoGestor titulo="OS">
        {erroDaCarga ? <><Aviso texto={erroDaCarga} /><Botao rotulo="Tentar de novo" onPress={() => { void carregar(); }} /></> : <Carregando />}
      </TelaDoGestor>
    );
  }

  const aberta = os.situacao !== 'concluida' && os.situacao !== 'cancelada';
  const foraDoPrazo = aberta && passouDoPrazo(os);
  const indo = estaACaminho(os);
  const mensagens = os.mensagens ?? [];
  const audios = os.audios ?? [];
  const todasAsFotos: FotoDeGestao[] = [...os.fotos, ...os.fotos_ocultas];
  const fotoAberta = todasAsFotos.find(f => f.id === vendo);
  const motivoValido = motivo.trim().length >= 3;

  const adicionarItem = () => {
    const texto = item.trim();
    const quantos = (o: OSDeGestao) => o.checklist.filter(i => i.texto === texto).length;
    const antes = os ? quantos(os) : 0;
    return agir('item', async () => { await novoItem(Number(id), texto); setItem(''); },
      { chegou: nova => quantos(nova) > antes, limpar: () => setItem('') });
  };

  const enviarMensagem = () => {
    const texto = mensagem.trim();
    const quantas = (o: OSDeGestao) => (o.mensagens ?? []).filter(m => m.autor === 'equipe' && m.texto === texto).length;
    const antes = os ? quantas(os) : 0;
    return agir('mensagem', async () => { await mandarMensagemDoEscritorio(Number(id), texto); setMensagem(''); },
      { chegou: nova => quantas(nova) > antes, limpar: () => setMensagem('') });
  };

  const liberar = () => agir('liberar', () => (os.liberada_longe ? desfazerLiberacao(os.id) : liberarLonge(os.id)));

  async function confirmarMotivo() {
    if (!os || !comMotivo) return;
    const excluir = comMotivo === 'excluir';
    if (!(await confirmar(excluir ? `Excluir a ${os.numero}?` : `Cancelar a ${os.numero}?`,
      excluir ? 'A OS some da dash, do app e do link do síndico.' : 'A OS fica como cancelada, com o motivo.',
      excluir ? 'Excluir' : 'Cancelar a OS'))) return;
    if (!excluir) {
      await agir('cancelar', async () => {
        await cancelarOS(os.id, motivo.trim());
        setComMotivo(null);
        setMotivo('');
      });
      return;
    }
    // excluída, a OS não existe mais: não busca de novo
    await rodar('excluir', async () => {
      setErro(null);
      try {
        await excluirOS(os.id, motivo.trim());
        deixarRecado(`${os.numero} excluída.`);
        router.dismissTo('/supervisao');
      } catch (e) {
        setErro(recusa(e));
        await carregar();
      }
    });
  }

  const pdf = () => rodar('pdf', async () => {
    setErro(null);
    try { await abrirPdf(os.id, os.numero); } catch (e) { setErro(recusa(e, 'Tente de novo.', false)); }
  });

  async function compartilharLink(url: string) {
    if (Platform.OS === 'web') { await Clipboard.setStringAsync(url); setAviso('Link copiado.'); return; }
    await Share.share({ message: url }).catch(() => {});
  }

  async function desligar() {
    if (!os) return;
    if (await confirmar('Desligar o link?', 'Quem tem o link antigo deixa de ver a OS.', 'Desligar')) {
      await agir('link', () => desligarLink(os.id));
    }
  }

  const rota = (destino: 'editar' | 'enviar' | 'relatorio') =>
    router.push({ pathname: `/gestor/os/[id]/${destino}`, params: { id: String(os.id) } });

  const foto = (f: FotoDeGestao, oculta: boolean) => (
    <Pressable key={f.id} style={{ gap: espaco[1] }} onPress={() => setVendo(f.id)} accessibilityRole="button"
      accessibilityLabel={`Abrir a foto ${f.legenda}`}>
      <Image source={{ uri: urlAbsoluta(f.url) }} style={[styles.foto, oculta && { opacity: 0.5 }]} />
      <Text style={styles.legenda} numberOfLines={1}>{f.legenda}</Text>
      {oculta && <Text style={styles.legenda} numberOfLines={2}>oculta{f.oculta_por ? ` por ${f.oculta_por}` : ''}</Text>}
    </Pressable>
  );

  return (
    <TelaDoGestor titulo={os.numero}>
      {fotoAberta && (
        <FotoDaOS key={fotoAberta.id} foto={fotoAberta} podeComentar={false} podeRemover={false}
          aoComentar={() => {}} aoRemover={() => {}} aoFechar={() => setVendo(null)} />
      )}
      <View style={{ gap: espaco[2] }}>
        <SeloSituacao situacao={os.situacao} aCaminho={indo} />
        <Text style={styles.titulo} accessibilityRole="header">{os.titulo}</Text>
      </View>
      {erro && <Aviso texto={erro} />}
      {erroDaCarga && <Aviso tipo="info" texto={`Não deu para atualizar: ${erroDaCarga}`} />}
      {aviso && <Aviso tipo="info" texto={aviso} />}

      <Cartao>
        <Linha rotulo="Cliente" valor={os.cliente.nome} />
        <Linha rotulo="Técnico" valor={os.tecnico?.nome ?? 'Sem técnico'} />
        <Linha rotulo="Endereço" valor={os.endereco} />
        <Linha rotulo="Agendada" valor={quando(os.agendada_para)} />
        {indo && <Linha rotulo="A caminho desde" valor={quando(os.a_caminho_em ?? null)} />}
        {aberta && !!os.prazo_em && (
          <Linha rotulo="Prazo para concluir" valor={`${quando(os.prazo_em)}${foraDoPrazo ? ' · já passou' : ''}`} />
        )}
        <Linha rotulo="Tipo" valor={`${os.tipo} · prioridade ${ROTULO_PRIORIDADE[os.prioridade]?.toLowerCase() ?? os.prioridade}`} />
        {!!os.criada_por && <Linha rotulo="Aberta por" valor={os.criada_por} />}
        {!!os.cancelada_em && (
          <Linha rotulo="Cancelada" valor={`${quando(os.cancelada_em)}${os.cancelada_por ? ` · ${os.cancelada_por}` : ''}`} />
        )}
        {!!os.motivo_cancelamento && <Linha rotulo="Motivo do cancelamento" valor={os.motivo_cancelamento} />}
        {os.checkin && <Linha rotulo="Check-in" valor={descreverMarcacao(os.checkin)} />}
        {os.conclusao && <Linha rotulo="Concluída" valor={descreverMarcacao(os.conclusao)} />}
        {os.conclusao_distancia_m != null && <Linha rotulo="Distância na conclusão" valor={metros(os.conclusao_distancia_m)} />}
        {os.liberada_longe && (
          <Linha rotulo="Conclusão longe liberada"
            valor={[os.liberada_por, os.liberada_em ? quando(os.liberada_em) : ''].filter(Boolean).join(' · ') || 'Sim'} />
        )}
        {!!os.relatorio_corrigido_em && (
          <Linha rotulo="Relatório corrigido"
            valor={`${quando(os.relatorio_corrigido_em)}${os.relatorio_corrigido_por ? ` · ${os.relatorio_corrigido_por}` : ''}`} />
        )}
      </Cartao>

      <Secao titulo="Administrar">
        <View style={{ gap: espaco[2] }}>
          {aberta && <Botao rotulo="Editar e reagendar" desativado={!!ocupado} onPress={() => rota('editar')} />}
          {aberta && (
            <Botao tipo="secundario" rotulo={os.liberada_longe ? 'Desfazer a liberação' : 'Liberar conclusão longe do local'}
              carregando={ocupado === 'liberar'} desativado={!!ocupado} onPress={() => { void liberar(); }} />
          )}
          {os.situacao === 'concluida' && (
            <Botao rotulo="Corrigir relatório" desativado={!!ocupado} onPress={() => rota('relatorio')} />
          )}
          <Botao tipo="secundario" rotulo="Ver PDF" carregando={ocupado === 'pdf'} desativado={!!ocupado} onPress={() => { void pdf(); }} />
          <Botao tipo="secundario" rotulo="Enviar ao condomínio" desativado={!!ocupado} onPress={() => rota('enviar')} />
          {os.link_url ? (
            <>
              <Ajuda>Link do síndico ligado:</Ajuda>
              <Text style={styles.descricao} selectable>{os.link_url}</Text>
              <Botao tipo="secundario" rotulo={Platform.OS === 'web' ? 'Copiar link' : 'Compartilhar link'}
                desativado={!!ocupado} onPress={() => { void compartilharLink(os.link_url!); }} />
              <Botao tipo="secundario" rotulo="Desligar link do síndico" carregando={ocupado === 'link'} desativado={!!ocupado}
                onPress={() => { void desligar(); }} />
            </>
          ) : (
            <Botao tipo="secundario" rotulo="Ligar link do síndico" carregando={ocupado === 'link'} desativado={!!ocupado}
              onPress={() => { void agir('link', () => ligarLink(os.id)); }} />
          )}
          {os.cliente.id > 0 && (
            <Botao tipo="secundario" rotulo="Histórico deste local"
              onPress={() => router.push({ pathname: '/local/[id]', params: { id: String(os.cliente.id) } })} />
          )}
          {comMotivo ? (
            <>
              <Campo rotulo={comMotivo === 'excluir' ? 'Motivo da exclusão' : 'Motivo do cancelamento'} value={motivo}
                onChangeText={setMotivo} maxLength={255} multiline />
              <Botao rotulo={comMotivo === 'excluir' ? 'Confirmar exclusão' : 'Confirmar cancelamento'}
                carregando={ocupado === comMotivo} desativado={!motivoValido || !!ocupado} onPress={() => { void confirmarMotivo(); }} />
              <Botao tipo="secundario" rotulo="Voltar" onPress={() => { setComMotivo(null); setMotivo(''); }} />
            </>
          ) : (
            <>
              {aberta && <Botao tipo="secundario" rotulo="Cancelar OS" desativado={!!ocupado} onPress={() => setComMotivo('cancelar')} />}
              <Botao tipo="secundario" rotulo="Excluir OS" desativado={!!ocupado} onPress={() => setComMotivo('excluir')} />
            </>
          )}
        </View>
      </Secao>

      <Secao titulo="O que fazer">
        <Text style={styles.descricao}>{os.descricao}</Text>
      </Secao>

      {(os.checklist.length > 0 || aberta) && (
        <Secao titulo="Checklist" extra={os.checklist.length ? `${os.checklist.filter(i => i.feito).length} de ${os.checklist.length}` : undefined}>
          {os.checklist.map(i => <Text key={i.id} style={styles.descricao}>{i.feito ? '✓' : '○'} {i.texto}</Text>)}
          {aberta && (
            <View style={{ gap: espaco[2] }}>
              <Campo rotulo="Item novo" value={item} onChangeText={setItem} maxLength={200} />
              <Botao tipo="secundario" rotulo="Adicionar item" carregando={ocupado === 'item'} desativado={!item.trim() || !!ocupado}
                onPress={() => { void adicionarItem(); }} />
            </View>
          )}
        </Secao>
      )}

      {todasAsFotos.length > 0 && (
        <Secao titulo="Fotos" extra={String(os.fotos.length)}>
          <View style={styles.fotos}>
            {os.fotos.map(f => foto(f, false))}
            {os.fotos_ocultas.map(f => foto(f, true))}
          </View>
        </Secao>
      )}

      {audios.length > 0 && (
        <Secao titulo="Áudios" extra={String(audios.length)}>
          {audios.map(a => <TocarAudio key={a.id} audio={a} />)}
        </Secao>
      )}

      {!!os.relato && <Secao titulo="Relato do técnico"><Text style={styles.descricao}>{os.relato}</Text></Secao>}
      {os.assinatura && (
        <Secao titulo="Assinatura do cliente" extra={os.assinatura.nome}>
          <VerAssinatura traco={os.assinatura.traco} />
          {os.assinatura_distancia_m != null && <Ajuda>Assinada a {metros(os.assinatura_distancia_m)} do condomínio.</Ajuda>}
        </Secao>
      )}

      {(os.situacao !== 'cancelada' || mensagens.length > 0) && (
        <Secao titulo="Conversa da OS" extra={mensagens.length ? String(mensagens.length) : undefined}>
          {mensagens.map(m => (
            <View key={m.id} style={[styles.balao, m.autor === 'equipe' ? styles.balaoMeu : styles.balaoDeles]}>
              <Text style={styles.legendaBalao}>{m.nome} · {quando(m.em)}</Text>
              <Text style={styles.descricao}>{m.texto}</Text>
            </View>
          ))}
          {os.situacao !== 'cancelada' && (
            <View style={{ gap: espaco[2] }}>
              <Campo rotulo="Mensagem do escritório" value={mensagem} onChangeText={setMensagem} multiline maxLength={2000} />
              <Botao tipo="secundario" rotulo="Enviar mensagem" carregando={ocupado === 'mensagem'} desativado={!mensagem.trim() || !!ocupado}
                onPress={() => { void enviarMensagem(); }} />
            </View>
          )}
        </Secao>
      )}

      {os.eventos.length > 0 && (
        <Secao titulo="O que aconteceu">
          {os.eventos.map((e, n) => (
            <View key={n}>
              <Text style={styles.descricao}>{nomeDoEvento(e.tipo)}{e.detalhe ? `: ${e.detalhe}` : ''}</Text>
              <Ajuda>{quando(e.em)} · {e.quem}</Ajuda>
            </View>
          ))}
        </Secao>
      )}
    </TelaDoGestor>
  );
}

const criarEstilos = (c: Paleta) => StyleSheet.create({
  titulo: { ...fontes.nome, fontSize: corpo.titulo, color: c.texto },
  descricao: { ...fontes.texto, fontSize: corpo.base, color: c.texto, lineHeight: 22 },
  fotos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco[2] },
  foto: { width: componentes.alvoDeToque * 2, height: componentes.alvoDeToque * 2, borderRadius: raio.pequeno, backgroundColor: c.superficieForte },
  legenda: { width: componentes.alvoDeToque * 2, ...fontes.texto, fontSize: corpo.micro, color: c.textoSuave },
  balao: { borderRadius: raio.pequeno, paddingHorizontal: espaco[3], paddingVertical: espaco[2], gap: espaco[0.5], maxWidth: '88%' },
  balaoMeu: { alignSelf: 'flex-end', backgroundColor: c.azulSuave },
  balaoDeles: { alignSelf: 'flex-start', backgroundColor: c.superficieForte },
  legendaBalao: { ...fontes.textoForte, fontSize: corpo.micro, color: c.textoSuave },
});
