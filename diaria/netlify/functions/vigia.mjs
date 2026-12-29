import { loja, chaves, enviador, site } from '../lib/dados.mjs';
import { cicloDiario } from '../lib/ciclo.mjs';
export default async () => { const s = loja(), k = await chaves(s); console.log(JSON.stringify(await cicloDiario({ s, enviar: enviador(k), site: site() }))); };
export const config = { schedule: '0,30 * * * *' };
