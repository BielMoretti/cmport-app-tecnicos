/**
 * O PDF da OS (cargo Gestor): baixa com o token e abre o compartilhar do celular. O arquivo tem dados
 * do cliente, então fica só na pasta temporária e sai no próximo download e ao sair da conta.
 * (No navegador: pdf.web.ts.)
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { baixar } from './api';

const pasta = () => new Directory(Paths.cache, 'pdfs-os');

export function apagarPdfs(): void {
  try { const p = pasta(); if (p.exists) p.delete(); } catch { /* nada */ }
}

export async function abrirPdf(id: number, numero: string): Promise<void> {
  const bytes = await baixar(`/gestao/os/${id}/pdf`);
  apagarPdfs();
  pasta().create({ intermediates: true });
  const arquivo = new File(pasta(), `${numero.replace(/[^\w-]+/g, '-')}.pdf`);
  arquivo.create({ overwrite: true });
  arquivo.write(bytes);
  await Sharing.shareAsync(arquivo.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: numero });
}
