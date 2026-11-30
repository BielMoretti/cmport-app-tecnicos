/** No navegador, o PDF da OS vira um download comum. */
import { baixar } from './api';

export function apagarPdfs(): void { /* nada fica guardado */ }

export async function abrirPdf(id: number, numero: string): Promise<void> {
  const bytes = await baixar(`/gestao/os/${id}/pdf`);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${numero.replace(/[^\w-]+/g, '-')}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
