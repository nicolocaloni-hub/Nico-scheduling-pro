import { LEGACY_AI_DISABLED } from '../../../../lib/ai/disabled.ts';

const disabled = () => Response.json(LEGACY_AI_DISABLED, { status: 410, headers: { 'Cache-Control': 'no-store' } });
export const GET = disabled;
export const POST = disabled;
