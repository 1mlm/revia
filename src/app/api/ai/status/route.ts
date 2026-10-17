import { route, json } from '@/lib/http';
import { aiStatus } from '@/lib/ai';
export const GET = route(async () => json(aiStatus()));
