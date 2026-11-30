/** O que as telas do Gestor repetem: a moldura com rolagem e o tratamento das recusas do servidor. */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Topo } from '@/components/os/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useEstilos } from '@/contexts/TemaContext';
import { ApiError } from '@/lib/os/api';
import { deixarRecado, textoDoErro } from '@/lib/os/gestao';
import { componentes, corpo, espaco, fontes, type Paleta } from '@/lib/tema';

export function TelaDoGestor({ titulo, children }: { titulo: string; children: ReactNode }) {
  const styles = useEstilos(criarEstilos);
  const margem = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Topo titulo={titulo} />
      <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: margem.bottom + espaco[10] }]} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Ajuda({ children }: { children: ReactNode }) {
  const styles = useEstilos(criarEstilos);
  return <Text style={styles.ajuda}>{children}</Text>;
}

/**
 * Recusas que mudam de tela: 403 confere o cargo (as telas se ajustam sozinhas) e 404 volta à lista
 * com o aviso. Devolve o texto para mostrar, ou null quando a tela já saiu.
 */
export function useRecusa() {
  const router = useRouter();
  const { conferirConta } = useAuth();
  return useCallback((e: unknown, conselho?: string, escrita?: boolean): string | null => {
    if (e instanceof ApiError && e.status === 404) {
      deixarRecado('Essa OS não está mais na lista de hoje: foi excluída ou remarcada.');
      router.dismissTo('/supervisao');
      return null;
    }
    if (e instanceof ApiError && e.status === 403) void conferirConta();
    return textoDoErro(e, conselho, escrita);
  }, [router, conferirConta]);
}

/** Uma ação de cada vez: o segundo toque, antes de a tela redesenhar, não manda de novo. */
export function useUmaPorVez() {
  const trava = useRef(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const rodar = useCallback(async (nome: string, acao: () => Promise<void>) => {
    if (trava.current) return;
    trava.current = true;
    setOcupado(nome);
    try {
      await acao();
    } finally {
      trava.current = false;
      setOcupado(null);
    }
  }, []);
  return { ocupado, rodar };
}

const criarEstilos = (c: Paleta) => StyleSheet.create({
  conteudo: { paddingHorizontal: componentes.tela.margem, gap: espaco[4], width: '100%', maxWidth: componentes.conteudo.larguraMaxima, alignSelf: 'center' },
  ajuda: { ...fontes.texto, fontSize: corpo.pequeno, color: c.textoSuave },
});
