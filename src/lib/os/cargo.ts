/**
 * Os cargos do app, um por pessoa, escolhidos na dash. Quem decide e autoriza é o servidor (/auth/me).
 * Gestor: administra as OS de hoje e não atende. Não confundir com o "gestor de câmeras" de lib/acesso.ts.
 */
export type Cargo = 'tecnico' | 'supervisor' | 'gestor';

/** Servidor sem o campo `cargo` (ou cargo que este app não conhece): vale o `supervisor`. */
export function cargoDe(me: { cargo?: unknown; supervisor?: unknown }): Cargo {
  if (me.cargo === 'tecnico' || me.cargo === 'supervisor' || me.cargo === 'gestor') return me.cargo;
  return me.supervisor === true ? 'supervisor' : 'tecnico';
}
