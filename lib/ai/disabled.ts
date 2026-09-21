// Deliberately independent of SDKs/env vars: even configured legacy keys cannot be used.
export const LEGACY_AI_DISABLED = {
  ok: false,
  code: 'PAID_AI_DISABLED',
  message: 'Le vecchie API AI sono disattivate per evitare addebiti. Usa lo spoglio locale o la modalità Cloudflare gratuita nella pagina Importa Sceneggiatura.',
};
export default function disabledAi(_request: unknown, response: any) {
  response.setHeader('Cache-Control', 'no-store');
  return response.status(410).json(LEGACY_AI_DISABLED);
}
