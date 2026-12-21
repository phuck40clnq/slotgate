import { forwardToSchoolServer } from '../../src/edge/forward-api.ts';

// Cloudflare Pages runs this for every request under /api, because of the folder and the [[path]] in the name.
export const onRequest = ({
  request,
  env,
}: {
  readonly request: Request;
  readonly env: { SCHOOL_SERVER_URL: string };
}) => forwardToSchoolServer(request, env.SCHOOL_SERVER_URL);
