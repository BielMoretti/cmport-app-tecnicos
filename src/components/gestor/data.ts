export interface PropsDoCampoDeData {
  /** `null` = agora; `undefined` = incompleta ou inválida (só no navegador, enquanto digita) */
  valor: Date | null | undefined;
  onChange: (nova: Date | null | undefined) => void;
  /** oferece a opção "Agora" (abertura da OS) */
  permiteAgora?: boolean;
}
