import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Ajuda, TelaDoGestor, useRecusa, useUmaPorVez } from '@/components/gestor/pecas';
import { Alternador, confirmar } from '@/components/formulario';
import { Aviso, Botao, Campo, Carregando, Cartao } from '@/components/os/ui';
import { useEstilos, useTema } from '@/contexts/TemaContext';
import { enviarAoCliente, listarContatos, obterOSDeGestao, talvezTenhaIdo, type Contato } from '@/lib/os/gestao';
import { componentes, corpo, espaco, fontes, raio, vidro, type Paleta } from '@/lib/tema';

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const MAXIMO = 10;

/** Cargo Gestor: mandar a OS (PDF e, se quiser, o link) por e-mail ao condomínio. */
export default function EnviarOS() {
  const styles = useEstilos(criarEstilos);
  const { cores } = useTema();
  const router = useRouter();
  const recusa = useRecusa();
  const { ocupado, rodar } = useUmaPorVez();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [contatos, setContatos] = useState<Contato[] | null>(null);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [outros, setOutros] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [comLink, setComLink] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<string | null>(null);
  // envio sem confirmação: quantos "enviada" a OS tinha antes, e se a pessoa já mandou conferir
  const [duvida, setDuvida] = useState<{ antes: number; conferido: boolean } | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const todos = await listarContatos(Number(id));
      setContatos(todos.filter((c, n) => todos.findIndex(x => x.email === c.email) === n));
    } catch (e) { setErro(recusa(e, 'Enviar precisa de internet.', false)); }
  }, [id, recusa]);
  useEffect(() => { void carregar(); }, [carregar]);

  const digitados = outros.split(/[\s,;]+/).filter(Boolean);
  const invalidos = digitados.filter(e => !EMAIL.test(e));
  const para = [...new Set([...escolhidos, ...digitados].map(e => e.trim().toLowerCase()))];
  const pronto = para.length > 0 && para.length <= MAXIMO && invalidos.length === 0;

  /** Quantas vezes a OS já foi enviada (o servidor só grava "enviada" quando o e-mail sai). */
  const enviadas = async () => (await obterOSDeGestao(Number(id))).eventos.filter(x => x.tipo === 'enviada').length;
  const SAIU_ANTES = 'O envio anterior saiu: não precisa repetir.';

  const enviar = () => rodar('enviar', async () => {
    if (!(await confirmar(duvida ? 'Enviar de novo?' : 'Enviar ao condomínio?',
      duvida ? `O envio anterior não consta na OS, mas ainda pode sair: o condomínio pode receber em dobro. Vai para: ${para.join(', ')}`
        : `O e-mail vai para: ${para.join(', ')}`, duvida ? 'Enviar de novo' : 'Enviar'))) return;
    setErro(null);
    let antes: number;
    try {
      antes = await enviadas();
    } catch (e) {
      setErro(recusa(e, 'Enviar precisa de internet.', false));
      return;
    }
    if (duvida && antes > duvida.antes) { setEnviado(SAIU_ANTES); return; }
    try {
      const r = await enviarAoCliente(Number(id), { para, mensagem: mensagem.trim() || undefined, com_link: comLink });
      setEnviado(`Enviado para ${(Array.isArray(r?.para) ? r.para : para).join(', ')}.`);
    } catch (e) {
      if (!talvezTenhaIdo(e)) { setErro(recusa(e)); return; }
      // não reenviar sozinho: primeiro o histórico da OS
      try {
        if (await enviadas() > antes) { setEnviado(`Enviado para ${para.join(', ')}.`); return; }
      } catch { /* sem como conferir agora: a pessoa confere pelo botão */ }
      setDuvida({ antes, conferido: false });
      setErro(recusa(e, 'O e-mail pode ter sido enviado. Confira antes de enviar de novo.'));
    }
  });

  const conferir = () => rodar('conferir', async () => {
    if (!duvida) return;
    try {
      if (await enviadas() > duvida.antes) { setEnviado(SAIU_ANTES); return; }
      setDuvida({ ...duvida, conferido: true });
      setErro('Ainda não consta como enviado. Pode ter sido enviado: o servidor pode terminar depois.');
    } catch (e) {
      setErro(recusa(e, 'Conferir precisa de internet.', false));
    }
  });

  if (enviado) {
    return (
      <TelaDoGestor titulo="Enviar">
        <Aviso tipo="info" texto={enviado} />
        <Botao rotulo="Voltar à OS" onPress={() => router.back()} />
      </TelaDoGestor>
    );
  }
  if (!contatos) {
    return (
      <TelaDoGestor titulo="Enviar">
        {erro ? <><Aviso texto={erro} /><Botao rotulo="Tentar de novo" onPress={() => { void carregar(); }} /></> : <Carregando />}
      </TelaDoGestor>
    );
  }

  return (
    <TelaDoGestor titulo="Enviar ao condomínio">
      <Cartao>
        <Ajuda>{contatos.length ? 'Toque em quem vai receber.' : 'O condomínio não tem contato com e-mail: digite abaixo.'}</Ajuda>
        {contatos.map(c => {
          const marcado = escolhidos.includes(c.email);
          return (
            <Pressable key={c.email} accessibilityRole="checkbox" accessibilityState={{ checked: marcado }}
              onPress={() => setEscolhidos(v => (marcado ? v.filter(e => e !== c.email) : [...v, c.email]))}
              style={[styles.contato, vidro(cores), marcado && { borderColor: cores.azul, backgroundColor: cores.azulSuave }]}>
              <Text style={styles.nome}>{marcado ? '✓ ' : ''}{c.nome}{c.funcao ? ` · ${c.funcao}` : ''}</Text>
              <Text style={styles.email}>{c.email}</Text>
            </Pressable>
          );
        })}
      </Cartao>
      <Campo rotulo="Outros e-mails" value={outros} onChangeText={setOutros} autoCapitalize="none" autoCorrect={false}
        keyboardType="email-address" placeholder="separe com vírgula" />
      <Campo rotulo="Mensagem (opcional)" value={mensagem} onChangeText={setMensagem} multiline maxLength={1000} />
      <Alternador rotulo="Incluir o link de acompanhamento" valor={comLink} onChange={setComLink} />
      {invalidos.length > 0 && <Aviso texto={`E-mail incompleto: ${invalidos.join(', ')}`} />}
      {para.length > MAXIMO && <Aviso texto={`No máximo ${MAXIMO} e-mails.`} />}
      {erro && <Aviso texto={erro} />}
      {duvida && (
        <Botao rotulo="Conferir se saiu" carregando={ocupado === 'conferir'} desativado={!!ocupado} onPress={() => { void conferir(); }} />
      )}
      <Botao tipo={duvida ? 'secundario' : 'principal'} rotulo={duvida ? 'Enviar de novo' : 'Enviar'} carregando={ocupado === 'enviar'}
        desativado={!pronto || !!ocupado || (!!duvida && !duvida.conferido)} onPress={() => { void enviar(); }} />
    </TelaDoGestor>
  );
}

const criarEstilos = (c: Paleta) => StyleSheet.create({
  contato: { borderRadius: raio.medio, borderWidth: 1, padding: espaco[3], minHeight: componentes.alvoDeToque },
  nome: { ...fontes.textoForte, fontSize: corpo.base, color: c.texto },
  email: { ...fontes.texto, fontSize: corpo.pequeno, color: c.textoSuave },
});
