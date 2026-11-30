/** Peças de leitura de uma OS, usadas no detalhe do técnico e no do Gestor. */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Cartao } from '@/components/os/ui';
import { useEstilos } from '@/contexts/TemaContext';
import { corpo, fontes, espaco, type Paleta } from '@/lib/tema';

export function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  const styles = useEstilos(criarEstilos);
  return (
    <View style={styles.linha}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <Text style={styles.valor}>{valor}</Text>
    </View>
  );
}

export function Secao({ titulo, children, extra }: { titulo: string; children: ReactNode; extra?: string }) {
  const styles = useEstilos(criarEstilos);
  return (
    <Cartao>
      <View style={styles.secaoTopo}>
        <Text style={styles.rotulo}>{titulo}</Text>
        {extra && <Text style={styles.extra}>{extra}</Text>}
      </View>
      {children}
    </Cartao>
  );
}

const criarEstilos = (c: Paleta) => StyleSheet.create({
  linha: { gap: espaco[0.5] },
  rotulo: { ...fontes.textoForte, fontSize: corpo.micro, color: c.textoSuave, textTransform: 'uppercase', letterSpacing: 0.6 },
  valor: { ...fontes.texto, fontSize: corpo.base, color: c.texto },
  secaoTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  extra: { ...fontes.textoForte, fontSize: corpo.pequeno, color: c.textoSuave },
});
