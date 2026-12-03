/** No navegador (prévia), a data e a hora são digitadas. */
import { useState } from 'react';
import { View } from 'react-native';

import { Campo, Opcoes } from '@/components/formulario';
import { espaco } from '@/lib/tema';
import type { PropsDoCampoDeData } from './data';

const dois = (n: number) => String(n).padStart(2, '0');
const textoDoDia = (d: Date) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
const textoDaHora = (d: Date) => `${dois(d.getHours())}:${dois(d.getMinutes())}`;

/** "30/11/2026" + "14:30"; dia que não existe (31/11) é recusado. */
function ler(dia: string, hora: string): Date | undefined {
  const d = dia.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const h = hora.trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!d || !h) return undefined;
  const r = new Date(Number(d[3]), Number(d[2]) - 1, Number(d[1]), Number(h[1]), Number(h[2]));
  return r.getDate() === Number(d[1]) && r.getMonth() === Number(d[2]) - 1 ? r : undefined;
}

export default function CampoDeData({ valor, onChange, permiteAgora }: PropsDoCampoDeData) {
  const [dia, setDia] = useState(valor ? textoDoDia(valor) : '');
  const [hora, setHora] = useState(valor ? textoDaHora(valor) : '');
  const agora = valor === null;

  return (
    <View style={{ gap: espaco[2] }}>
      {permiteAgora && (
        <Opcoes rotulo="Quando" valor={agora ? 'agora' : 'outra'}
          opcoes={[{ valor: 'agora', rotulo: 'Agora' }, { valor: 'outra', rotulo: 'Escolher data e hora' }]}
          onChange={v => onChange(v === 'agora' ? null : ler(dia, hora))} />
      )}
      {!agora && (
        <>
          <Campo rotulo="Data" value={dia} placeholder="dd/mm/aaaa" maxLength={10}
            onChangeText={t => { setDia(t); onChange(ler(t, hora)); }} />
          <Campo rotulo="Hora" value={hora} placeholder="hh:mm" maxLength={5}
            onChangeText={t => { setHora(t); onChange(ler(dia, t)); }} />
        </>
      )}
    </View>
  );
}
