import { assist, assistInput } from '@/lib/ai/shader-assist';
import { actor } from '@/lib/auth';
import { rate } from '@/lib/auth/limit';
import { api, body, json, sameOrigin } from '@/lib/http';

export const maxDuration = 90;

export const POST = (request: Request) =>
  api(async () => {
    sameOrigin(request);
    const user = await actor();
    const input = assistInput.parse(await body(request));
    await rate('shader-assist:' + user.id, 10, 86_400);
    await rate('shader-assist:site', 60, 3600);
    return json(await assist(input));
  });
