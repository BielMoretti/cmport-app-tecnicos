/** A OS aberta nas telas do Gestor. */
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { useRecusa } from '@/components/gestor/pecas';
import { obterOSDeGestao, type OSDeGestao } from '@/lib/os/gestao';
import { useAoVivo } from '@/lib/os/atualizar';
import { ApiError } from '@/lib/os/api';
import { manterLinks } from '@/lib/os/supervisao';

/** Mantém os links assinados de fotos (e das ocultas) e áudios enquanto valem, para a tela não piscar. */
function mesmaOS(antes: OSDeGestao | null, nova: OSDeGestao): OSDeGestao {
  if (!antes) return nova;
  const visiveis = manterLinks(antes, nova) as OSDeGestao;
  const ocultas = manterLinks({ ...antes, fotos: antes.fotos_ocultas }, { ...nova, fotos: nova.fotos_ocultas });
  return { ...visiveis, fotos_ocultas: ocultas.fotos };
}

export function useOSDeGestao(id: number, intervaloMs: number | null = null) {
  const recusa = useRecusa();
  const [os, setOs] = useState<OSDeGestao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pedido = useRef(0);

  /** Devolve a OS que passou a valer na tela; null = falhou ou chegou tarde. */
  const carregar = useCallback(async (): Promise<OSDeGestao | null> => {
    const meu = ++pedido.current;
    try {
      const nova = await obterOSDeGestao(id);
      if (meu !== pedido.current) return null;
      setOs(antes => mesmaOS(antes, nova));
      setErro(null);
      return nova;
    } catch (e) {
      if (meu !== pedido.current) return null;
      // sem o cargo, o que estava na tela sai
      if (e instanceof ApiError && e.status === 403) setOs(null);
      setErro(recusa(e, 'Mostrando a última versão recebida, se houver.', false));
      return null;
    }
  }, [id, recusa]);

  useAoVivo(useCallback(() => { void carregar(); }, [carregar]), intervaloMs);
  useFocusEffect(useCallback(() => () => { pedido.current += 1; }, []));

  return { os, erro, carregar };
}
