import { loja, chaves, enviador, site } from '../lib/dados.mjs';
import { ciclo } from '../lib/ciclo.mjs';
export default async () => { const s = loja(), k = await chaves(s); console.log(JSON.stringify(await ciclo({ s, enviar: enviador(k), site: site() }))); };
export const config = { schedule: '*/15 * * * *' };
