import { useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';

import { Ajuda, TelaDoGestor, useRecusa, useUmaPorVez } from '@/components/gestor/pecas';
import { useOSDeGestao } from '@/components/gestor/useOSDeGestao';
import { Alternador, confirmar } from '@/components/formulario';
import { Secao } from '@/components/os/leitura';
import { Aviso, Botao, Campo, Carregando } from '@/components/os/ui';
import { useEstilos } from '@/contexts/TemaContext';
import { urlAbsoluta } from '@/lib/config';
import { reduzirFoto } from '@/lib/os/foto';
import { corrigirRelatorio, fotoNoRelatorio, talvezTenhaIdo, type CorrecaoDoRelatorio } from '@/lib/os/gestao';
import { espaco, raio, type Paleta } from '@/lib/tema';

const MAXIMO_DE_FOTOS = 20;
type Texto = 'titulo' | 'descricao' | 'relato' | 'assinatura_nome';

/**
 * Cargo Gestor: corrigir o relatório de uma OS concluída. A tela guarda só o que foi mexido, então
 * adicionar uma foto (que vai na hora) não apaga o que ainda não foi salvo.
 */
export default function CorrigirRelatorio() {
  const styles = useEstilos(criarEstilos);
  const router = useRouter();
  const recusa = useRecusa();
  const { ocupado, rodar } = useUmaPorVez();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { os, erro: erroDaCarga, carregar } = useOSDeGestao(Number(id));
  const [textos, setTextos] = useState<Partial<Record<Texto, string>>>({});
  const [itens, setItens] = useState<Record<number, { texto?: string; feito?: boolean }>>({});
  const [fotos, setFotos] = useState<Record<number, { legenda?: string; oculta?: boolean }>>({});
  const [legendaNova, setLegendaNova] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!os) {
    return (
      <TelaDoGestor titulo="Relatório">
        {erroDaCarga ? <><Aviso texto={erroDaCarga} /><Botao rotulo="Tentar de novo" onPress={() => { void carregar(); }} /></> : <Carregando />}
      </TelaDoGestor>
    );
  }
  if (os.situacao !== 'concluida') {
    return (
      <TelaDoGestor titulo="Relatório">
        <Aviso tipo="info" texto="Só o relatório de OS concluída pode ser corrigido." />
        <Botao rotulo="Voltar à OS" onPress={() => router.back()} />
      </TelaDoGestor>
    );
  }

  const original: Record<Texto, string> = {
    titulo: os.titulo, descricao: os.descricao, relato: os.relato, assinatura_nome: os.assinatura?.nome ?? '',
  };
  const valor = (campo: Texto) => textos[campo] ?? original[campo];
  const todas = [
    ...os.fotos.map(f => ({ foto: f, oculta: false })), ...os.fotos_ocultas.map(f => ({ foto: f, oculta: true })),
  ].sort((a, b) => a.foto.id - b.foto.id);
  const escondida = (f: (typeof todas)[number]) => fotos[f.foto.id]?.oculta ?? f.oculta;

  const correcao: CorrecaoDoRelatorio = {};
  for (const campo of Object.keys(textos) as Texto[]) {
    const novo = (textos[campo] ?? '').trim();
    if (novo !== original[campo]) correcao[campo] = novo;
  }
  const itensMudados = os.checklist.flatMap(i => {
    const m = itens[i.id];
    const texto = m?.texto !== undefined && m.texto.trim() !== i.texto ? { texto: m.texto.trim() } : {};
    const feito = m?.feito !== undefined && m.feito !== i.feito ? { feito: m.feito } : {};
    return 'texto' in texto || 'feito' in feito ? [{ id: i.id, ...texto, ...feito }] : [];
  });
  const fotosMudadas = todas.flatMap(({ foto, oculta }) => {
    const m = fotos[foto.id];
    const legenda = m?.legenda !== undefined && m.legenda.trim() !== foto.legenda ? { legenda: m.legenda.trim() } : {};
    const some = m?.oculta !== undefined && m.oculta !== oculta ? { oculta: m.oculta } : {};
    return 'legenda' in legenda || 'oculta' in some ? [{ id: foto.id, ...legenda, ...some }] : [];
  });
  if (itensMudados.length) correcao.checklist = itensMudados;
  if (fotosMudadas.length) correcao.fotos = fotosMudadas;
  const mudou = Object.keys(correcao).length > 0;
  const semFoto = os.fotos.length > 0 && todas.every(escondida);
  const itemVazio = itensMudados.some(i => i.texto === '');

  const salvar = () => rodar('salvar', async () => {
    setErro(null);
    try {
      await corrigirRelatorio(os.id, correcao);
      router.back();
    } catch (e) {
      const texto = recusa(e);
      setErro(texto);
      if (texto !== null) await carregar();
    }
  });

  const adicionar = (daCamera: boolean) => rodar(daCamera ? 'camera' : 'galeria', async () => {
    setErro(null);
    setAviso(null);
    if (daCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      setErro('Sem permissão para a câmera. Libere nas configurações do celular.');
      return;
    }
    const opcoes: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, exif: false };
    const r = daCamera ? await ImagePicker.launchCameraAsync(opcoes) : await ImagePicker.launchImageLibraryAsync(opcoes);
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    if (!(await confirmar('Adicionar a foto ao relatório?', 'Ela é enviada agora e aparece no relatório do cliente.', 'Adicionar'))) return;
    const antes = os.fotos.length;
    let falha: unknown = null;
    try {
      await fotoNoRelatorio(os.id, await reduzirFoto(a.uri, a.width), legendaNova.trim());
      setLegendaNova('');
    } catch (e) {
      falha = e;
      const texto = recusa(e, 'Veja se a foto entrou antes de enviar de novo.');
      setErro(texto);
      if (texto === null) return;
    }
    const nova = await carregar();
    // sem confirmação: o servidor ainda não evita a foto repetida
    if (nova && talvezTenhaIdo(falha) && nova.fotos.length > antes) {
      setLegendaNova('');
      setErro(null);
      setAviso('A foto entrou: não envie de novo.');
    }
  });

  async function voltar() {
    if (mudou && !(await confirmar('Sair sem salvar?', 'As correções não foram salvas.', 'Sair sem salvar'))) return;
    router.back();
  }

  const campo = (c: Texto, rotulo: string, maximo: number, longo = false) => (
    <Campo rotulo={rotulo} value={valor(c)} maxLength={maximo} multiline={longo}
      onChangeText={t => setTextos(v => ({ ...v, [c]: t }))} />
  );

  return (
    <TelaDoGestor titulo={`Relatório ${os.numero}`}>
      {campo('titulo', 'Título', 150)}
      {campo('descricao', 'O que fazer', 4000, true)}
      {campo('relato', 'O que foi feito', 4000, true)}
      {os.assinatura && campo('assinatura_nome', 'Nome de quem assinou', 150)}

      {os.checklist.length > 0 && (
        <Secao titulo="Checklist">
          {os.checklist.map((i, n) => (
            <View key={i.id} style={styles.grupo}>
              <Campo rotulo={`Item ${n + 1}`} value={itens[i.id]?.texto ?? i.texto} maxLength={200}
                onChangeText={t => setItens(v => ({ ...v, [i.id]: { ...v[i.id], texto: t } }))} />
              <Alternador rotulo={`Item ${n + 1} feito`} valor={itens[i.id]?.feito ?? i.feito}
                onChange={feito => setItens(v => ({ ...v, [i.id]: { ...v[i.id], feito } }))} />
            </View>
          ))}
        </Secao>
      )}

      <Secao titulo="Fotos" extra={String(os.fotos.length)}>
        {todas.map((f, n) => (
          <View key={f.foto.id} style={styles.grupo}>
            <Image source={{ uri: urlAbsoluta(f.foto.url) }} style={[styles.foto, escondida(f) && { opacity: 0.4 }]}
              resizeMode="contain" accessibilityLabel={f.foto.legenda} />
            <Campo rotulo={`Legenda da foto ${n + 1}`} value={fotos[f.foto.id]?.legenda ?? f.foto.legenda} maxLength={120}
              onChangeText={t => setFotos(v => ({ ...v, [f.foto.id]: { ...v[f.foto.id], legenda: t } }))} />
            <Alternador rotulo={`Ocultar a foto ${n + 1} do relatório`} valor={escondida(f)}
              onChange={oculta => setFotos(v => ({ ...v, [f.foto.id]: { ...v[f.foto.id], oculta } }))} />
          </View>
        ))}
        {os.fotos.length < MAXIMO_DE_FOTOS ? (
          <View style={styles.grupo}>
            <Campo rotulo="Legenda da foto nova" value={legendaNova} onChangeText={setLegendaNova} maxLength={120} />
            {Platform.OS !== 'web' && (
              <Botao tipo="secundario" rotulo="Tirar foto" carregando={ocupado === 'camera'} desativado={!!ocupado}
                onPress={() => { void adicionar(true); }} />
            )}
            <Botao tipo="secundario" rotulo="Adicionar da galeria" carregando={ocupado === 'galeria'} desativado={!!ocupado}
              onPress={() => { void adicionar(false); }} />
          </View>
        ) : <Ajuda>A OS já tem {MAXIMO_DE_FOTOS} fotos, o máximo.</Ajuda>}
      </Secao>

      {aviso && <Aviso tipo="info" texto={aviso} />}
      {semFoto && <Aviso texto="O relatório precisa ficar com pelo menos 1 foto." />}
      {erro && <Aviso texto={erro} />}
      <Botao rotulo="Salvar correções" carregando={ocupado === 'salvar'} desativado={!mudou || semFoto || itemVazio || !!ocupado}
        onPress={() => { void salvar(); }} />
      <Botao tipo="secundario" rotulo="Voltar sem salvar" onPress={() => { void voltar(); }} />
    </TelaDoGestor>
  );
}

const criarEstilos = (c: Paleta) => StyleSheet.create({
  grupo: { gap: espaco[2] },
  foto: { width: '100%', aspectRatio: 4 / 3, borderRadius: raio.medio, backgroundColor: c.superficieForte },
});
