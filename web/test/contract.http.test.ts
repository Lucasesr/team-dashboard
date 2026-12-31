import { describe, it } from 'vitest';
import { HttpRepo } from '../lib/data';
import { contractSuite } from './contract';

// Roda contra o backend real em API_URL (ex.: http://127.0.0.1:4730/api). Sem a variável, a suíte é pulada.
const API_URL = process.env.API_URL;
if (API_URL) {
  contractSuite('http', () => new HttpRepo(API_URL), '2026-12-21');
} else {
  describe.skip('contrato: http (defina API_URL)', () => { it('pulado', () => undefined); });
}
