/**
 * Data e hora de uma OS, com o seletor do sistema. `null` = agora (só quando `permiteAgora`).
 * (No navegador, campos digitados: CampoDeData.web.tsx.)
 */
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { Opcoes } from '@/components/formulario';
import { Botao } from '@/components/os/ui';
import { useEstilos } from '@/contexts/TemaContext';
import { quando } from '@/lib/os/ordens';
import { corpo, espaco, fontes, type Paleta } from '@/lib/tema';
import type { PropsDoCampoDeData } from './data';

export default function CampoDeData({ valor, onChange, permiteAgora }: PropsDoCampoDeData) {
  const styles = useEstilos(criarEstilos);
  // iPhone: o seletor fica na tela; Android: abre a data e depois a hora
  const [aberto, setAberto] = useState(Platform.OS === 'ios' && !!valor);

  function abrirNoAndroid(base: Date) {
    DateTimePickerAndroid.open({
      value: base, mode: 'date',
      onValueChange: (_, dia) => {
        DateTimePickerAndroid.open({
          value: base, mode: 'time', is24Hour: true,
          onValueChange: (__, hora) => {
            const junto = new Date(dia);
            junto.setHours(hora.getHours(), hora.getMinutes(), 0, 0);
            onChange(junto);
          },
        });
      },
    });
  }

  function escolher() {
    const base = valor ?? new Date();
    if (Platform.OS === 'android') { abrirNoAndroid(base); return; }
    setAberto(true);
    if (!valor) onChange(base);
  }

  return (
    <View style={{ gap: espaco[2] }}>
      {permiteAgora ? (
        <Opcoes rotulo="Quando" valor={valor === null ? 'agora' : 'outra'}
          opcoes={[{ valor: 'agora', rotulo: 'Agora' }, { valor: 'outra', rotulo: 'Escolher data e hora' }]}
          onChange={v => { if (v === 'agora') { setAberto(false); onChange(null); } else escolher(); }} />
      ) : <Text style={styles.rotulo}>Quando</Text>}
      {!!valor && <Text style={styles.valor}>{quando(valor.toISOString())}</Text>}
      {Platform.OS === 'ios' && aberto && !!valor && (
        <DateTimePicker value={valor} mode="datetime" display="inline" locale="pt-BR" themeVariant="dark"
          onValueChange={(_, d) => onChange(d)} />
      )}
      {(Platform.OS === 'android' ? !!valor || !permiteAgora : !aberto && !permiteAgora) && (
        <Botao tipo="secundario" rotulo="Mudar data e hora" onPress={escolher} />
      )}
    </View>
  );
}

const criarEstilos = (c: Paleta) => StyleSheet.create({
  rotulo: { ...fontes.textoForte, fontSize: corpo.pequeno, color: c.textoSuave },
  valor: { ...fontes.textoForte, fontSize: corpo.base, color: c.texto },
});
