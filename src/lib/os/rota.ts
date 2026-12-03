/**
 * "Ir até o local": abre a rota no Google Maps ou no Waze pelo ENDEREÇO escrito (decisão de 03/12/2026):
 * o ponto do cadastro muitas vezes cai perto, não no prédio. Endereço sem número não serve para chegar:
 * aí vale o ponto do condomínio. Os links abrem o app de mapa instalado (ou o site, se não houver) —
 * nada de GPS ligado aqui dentro.
 */
import { Linking } from 'react-native';

import type { OrdemServico } from './types';

export type AppDeMapa = 'google' | 'waze';

type Destino = Pick<OrdemServico, 'local' | 'endereco' | 'cliente'>;

/** "Rua, 10 - Bloco B — Bairro — Cidade/UF" vira "Rua, 10, Bairro, Cidade/UF": o complemento atrapalha a busca. */
function paraBusca(endereco: string): string {
  const partes = endereco.trim().split(' — ');
  // só o formato do sistema (com " — ") tem complemento a tirar; o endereço vindo do Auvo vai inteiro
  if (partes.length > 1) partes[0] = partes[0].split(' - ')[0];
  return partes.join(', ');
}

export function linkDaRota(os: Destino, app: AppDeMapa): string {
  const endereco = paraBusca(os.endereco || '');
  const usarPonto = os.local != null && !/\d/.test(endereco);
  const destino = usarPonto ? `${os.local!.lat},${os.local!.lng}` : endereco || os.cliente.nome;
  if (app === 'waze') {
    return usarPonto
      ? `https://waze.com/ul?ll=${destino}&navigate=yes`
      : `https://waze.com/ul?q=${encodeURIComponent(destino)}&navigate=yes`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}&travelmode=driving`;
}

export async function irAteOLocal(os: Destino, app: AppDeMapa): Promise<void> {
  await Linking.openURL(linkDaRota(os, app));
}
